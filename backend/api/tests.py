import importlib
from typing import Any
from unittest.mock import patch

import httpx
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

HANDICAP_SGF = "(;GM[1]FF[4]SZ[19]KM[0.5]HA[2]AB[dp][pd];W[dd];B[pp])"


class GetGameDataTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("get-game-data")

    def test_returns_handicap_setup_stones(self):
        response = self.client.post(
            self.url, {"sgf_file_data": HANDICAP_SGF}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["setup_stones"], [["b", [3, 3]], ["b", [15, 15]]]
        )
        self.assertEqual(response.json()["moves"][0], ["w", [15, 3]])

    def test_no_setup_stones_for_even_game(self):
        response = self.client.post(
            self.url,
            {"sgf_file_data": "(;GM[1]FF[4]SZ[19];B[pd];W[dd])"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["setup_stones"], [])

    def test_keeps_passes_and_drops_only_moveless_nodes(self):
        response = self.client.post(
            self.url,
            {"sgf_file_data": "(;GM[1]SZ[19];B[pd];W[];C[note];B[dd])"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["moves"],
            [["b", [15, 15]], ["w", None], ["b", [15, 3]]],
        )

    def test_parses_9x9_game(self):
        response = self.client.post(
            self.url,
            {"sgf_file_data": "(;GM[1]SZ[9]KM[7];B[ee];W[aa];B[ii])"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["size"], 9)
        self.assertEqual(
            response.json()["moves"],
            [["b", [4, 4]], ["w", [8, 0]], ["b", [0, 8]]],
        )

    def test_komi_is_numeric_or_null(self):
        for sgf_data, expected in [
            ("(;GM[1]SZ[19]KM[0];B[pd])", 0.0),
            ("(;GM[1]SZ[19]KM[7.5];B[pd])", 7.5),
            ("(;GM[1]SZ[19];B[pd])", None),
        ]:
            response = self.client.post(
                self.url, {"sgf_file_data": sgf_data}, format="json"
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["komi"], expected)

    def test_bad_input_returns_400(self):
        for body in [
            {"other": "x"},
            {"sgf_file_data": ""},
            {"sgf_file_data": 5},
            {"sgf_file_data": "(;GM[1]SZ[19]KM[7,5];B[pd])"},
            {"sgf_file_data": "not an sgf"},
            # A move or setup stone outside the board (was a 500).
            {"sgf_file_data": "(;GM[1]SZ[19];B[pd];W[zz])"},
            {"sgf_file_data": "(;GM[1]SZ[19]AB[zz];W[dd])"},
        ]:
            response = self.client.post(self.url, body, format="json")
            self.assertEqual(response.status_code, 400, body)


class LucidTreeProxyTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_non_json_reply_returns_502(self):
        reply = httpx.Response(
            200, text="<html>oops</html>", request=httpx.Request("POST", "http://x")
        )
        for name in ["analyze", "winrate"]:
            with patch("api.views.get_http_client") as get_client:
                get_client.return_value.post.return_value = reply
                response = self.client.post(
                    f"/api/{name}/", {"moves": []}, format="json"
                )
            self.assertEqual(response.status_code, 502, name)


def _reply(status_code, json=None, headers=None, text=None):
    return httpx.Response(
        status_code,
        json=json,
        text=text,
        headers=headers,
        request=httpx.Request("POST", "http://lucidtree.internal/api/analyze/"),
    )


@override_settings(API_ENDPOINT="http://lucidtree.internal")
class LucidTreeErrorRelayTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def post(self, reply=None, side_effect=None, name="analyze"):
        with patch("api.views.get_http_client") as get_client:
            post = get_client.return_value.post
            post.return_value = reply
            post.side_effect = side_effect
            response = self.client.post(f"/api/{name}/", {"moves": []}, format="json")
        return response, post

    def test_lucidtree_validation_error_is_passed_through(self):
        body = {"params": ["depth must be between 1 and 3, got 5."]}
        for name in ["analyze", "winrate"]:
            response, _ = self.post(_reply(400, json=body), name=name)
            self.assertEqual(response.status_code, 400, name)
            self.assertEqual(response.json(), body, name)

    def test_rate_limit_is_passed_through_with_retry_after(self):
        reply = _reply(
            429,
            json={"detail": "Request was throttled."},
            headers={"Retry-After": "17"},
        )
        response, _ = self.post(reply)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "17")
        self.assertEqual(response.json(), {"detail": "Request was throttled."})

    def test_server_error_becomes_generic_502_without_url(self):
        response, _ = self.post(_reply(500, json={"detail": "boom"}))
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("lucidtree.internal", response.content.decode())
        self.assertIn("detail", response.json())

    def test_unrelayed_client_error_becomes_502(self):
        response, _ = self.post(_reply(404, text="not found"))
        self.assertEqual(response.status_code, 502)

    def test_timeout_becomes_504(self):
        response, _ = self.post(side_effect=httpx.ReadTimeout("slow"))
        self.assertEqual(response.status_code, 504)

    def test_connection_error_becomes_502_without_url(self):
        response, _ = self.post(
            side_effect=httpx.ConnectError("failed to reach lucidtree.internal")
        )
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("lucidtree.internal", response.content.decode())

    def test_success_is_returned_unchanged(self):
        body = {"top_moves": [{"move": "D4"}], "algorithm": "nn", "stats": {}}
        response, _ = self.post(_reply(200, json=body))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), body)


@override_settings(API_ENDPOINT="http://lucidtree.internal")
class ModelsProxyTests(TestCase):
    def get(self, reply=None, side_effect=None):
        with patch("api.views.get_http_client") as get_client:
            get = get_client.return_value.get
            get.return_value = reply
            get.side_effect = side_effect
            response = APIClient().get("/api/models/")
        return response, get

    def test_model_list_is_returned_from_lucidtree(self):
        body = {"models": ["v1", "v2"], "default": "v1"}
        response, get = self.get(_reply(200, json=body))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), body)
        self.assertEqual(get.call_args.args[0], "http://lucidtree.internal/api/models/")

    def test_unreachable_lucidtree_becomes_502(self):
        response, _ = self.get(side_effect=httpx.ConnectError("down"))
        self.assertEqual(response.status_code, 502)


class StaleModelSessionMigrationTests(TestCase):
    def test_migration_drops_latest_from_saved_session_configs(self) -> None:
        from django.apps import apps

        from .models import AnalysisSession, Game

        migration = importlib.import_module("api.migrations.0005_remove_stale_nn_model")
        game = Game.objects.create(source="file")
        stale = AnalysisSession.objects.create(
            game=game,
            analysis_config={"general": {"algorithm": "nn"}, "nn": {"model": "latest"}},
        )
        other = AnalysisSession.objects.create(
            game=game, analysis_config={"nn": {"model": "v2"}}
        )

        migration.forwards(apps, None)

        stale.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual(
            stale.analysis_config, {"general": {"algorithm": "nn"}, "nn": {}}
        )
        self.assertEqual(other.analysis_config, {"nn": {"model": "v2"}})


class GamesWithoutLoginTests(TestCase):
    """LucidGo is single-user and local: saved games need no login."""

    def test_create_list_get_and_delete(self) -> None:
        client = APIClient()
        created: Any = client.post(
            "/api/games/",
            {"name": "Game 1", "source": "file", "game_data": {"moves": []}},
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        game_id = created.data["id"]

        listed: Any = client.get("/api/games/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual([g["id"] for g in listed.data], [game_id])

        session: Any = client.post(
            f"/api/games/{game_id}/analyses/",
            {"analysis_config": {"general": {}}, "results": []},
            format="json",
        )
        self.assertEqual(session.status_code, 201)

        self.assertEqual(client.get(f"/api/games/{game_id}/").status_code, 200)
        self.assertEqual(client.delete(f"/api/games/{game_id}/").status_code, 204)
        self.assertEqual(client.get(f"/api/games/{game_id}/").status_code, 404)

    def test_rename(self) -> None:
        client = APIClient()
        created: Any = client.post(
            "/api/games/",
            {"name": "Game 1", "source": "file", "game_data": {"moves": []}},
            format="json",
        )
        game_id = created.data["id"]

        renamed: Any = client.patch(
            f"/api/games/{game_id}/", {"name": "  Meijin final  "}, format="json"
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.data["name"], "Meijin final")
        # Only the name changes.
        self.assertEqual(renamed.data["source"], "file")

        too_long: Any = client.patch(
            f"/api/games/{game_id}/", {"name": "x" * 256}, format="json"
        )
        self.assertEqual(too_long.status_code, 400)

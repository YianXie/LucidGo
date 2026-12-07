from unittest.mock import patch

import httpx
from django.test import TestCase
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

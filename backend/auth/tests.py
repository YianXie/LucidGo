import importlib
from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient  # type: ignore

from .models import UserSettings, get_default_analysis_config


class UserSettingsViewTests(TestCase):
    def setUp(self) -> None:
        self.user = get_user_model().objects.create_user(  # type: ignore
            username="player@example.com",
            email="player@example.com",
            password="correct-horse-battery-staple",
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.user)

    def test_get_returns_serialized_settings(self) -> None:
        response: Any = self.api_client.get("/auth/user/settings/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {
                "general_settings": {"auto_save_games": False},
                "analysis_config": get_default_analysis_config(),
            },
        )

    def test_put_updates_analysis_config_without_full_settings_payload(self) -> None:
        analysis_config = get_default_analysis_config()
        analysis_config["general"]["algorithm"] = "mcts"

        response: Any = self.api_client.put(
            "/auth/user/settings/",
            {"analysis_config": analysis_config},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["analysis_config"], analysis_config)
        settings = UserSettings.objects.get(user=self.user)
        self.assertEqual(settings.analysis_config, analysis_config)
        self.assertEqual(settings.general_settings, {"auto_save_games": False})


class EmailChangeTests(TestCase):
    def test_old_email_can_register_after_email_change(self) -> None:
        user = get_user_model().objects.create_user(  # type: ignore
            username="old@example.com",
            email="old@example.com",
            password="correct-horse-battery-staple",
        )
        client = APIClient()
        client.force_authenticate(user=user)
        response: Any = client.patch(
            "/auth/user/email/", {"email": "new@example.com"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.username, "new@example.com")

        response = APIClient().post(
            "/auth/register/",
            {"email": "old@example.com", "password": "an0ther-Secret-pass"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)

    def test_new_user_default_config_has_prediction_graph_fields(self) -> None:
        config = get_default_analysis_config()
        self.assertTrue(config["output"]["include_prediction_graphs"])
        self.assertEqual(config["output"]["prediction_graph_lengths"], 5)


class StaleModelMigrationTests(TestCase):
    """LucidTree no longer has a "latest" checkpoint and rejects requests for it."""

    def test_default_config_names_no_model(self) -> None:
        self.assertNotIn("model", get_default_analysis_config()["nn"])

    def test_migration_drops_latest_and_keeps_other_fields(self) -> None:
        from django.apps import apps

        migration = importlib.import_module(
            "auth.migrations.0003_remove_stale_nn_model"
        )
        stale = get_user_model().objects.create_user(  # type: ignore
            username="stale@example.com", email="stale@example.com", password="x"
        )
        custom = get_user_model().objects.create_user(  # type: ignore
            username="custom@example.com", email="custom@example.com", password="x"
        )
        stale_config = get_default_analysis_config()
        stale_config["nn"]["model"] = "latest"
        custom_config = get_default_analysis_config()
        custom_config["nn"]["model"] = "v2"
        UserSettings.objects.create(user=stale, analysis_config=stale_config)
        UserSettings.objects.create(user=custom, analysis_config=custom_config)

        migration.forwards(apps, None)

        self.assertEqual(
            UserSettings.objects.get(user=stale).analysis_config,
            get_default_analysis_config(),
        )
        self.assertEqual(
            UserSettings.objects.get(user=custom).analysis_config["nn"]["model"], "v2"
        )

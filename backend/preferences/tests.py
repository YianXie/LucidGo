import importlib
from typing import Any

from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient  # type: ignore

from .models import UserSettings, get_default_analysis_config


class UserSettingsViewTests(TestCase):
    def setUp(self) -> None:
        self.api_client = APIClient()

    def test_get_returns_serialized_settings_without_login(self) -> None:
        response: Any = self.api_client.get("/api/settings/")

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
            "/api/settings/",
            {"analysis_config": analysis_config},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["analysis_config"], analysis_config)
        self.assertEqual(UserSettings.objects.count(), 1)
        settings = UserSettings.load()
        self.assertEqual(settings.analysis_config, analysis_config)
        self.assertEqual(settings.general_settings, {"auto_save_games": False})

    def test_put_rejects_config_missing_sections(self) -> None:
        response: Any = self.api_client.put(
            "/api/settings/", {"analysis_config": {"general": {}}}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_default_config_has_prediction_graph_fields(self) -> None:
        config = get_default_analysis_config()
        self.assertTrue(config["output"]["include_prediction_graphs"])
        self.assertEqual(config["output"]["prediction_graph_lengths"], 5)

    def test_login_endpoints_are_gone(self) -> None:
        for path in ("/auth/token/", "/auth/register/", "/auth/user/settings/"):
            response: Any = self.api_client.post(path, {}, format="json")
            self.assertEqual(response.status_code, 404, path)


class SingleSettingsMigrationTests(TransactionTestCase):
    """0005 keeps the settings of whoever logged in last."""

    def test_keeps_settings_of_last_login(self) -> None:
        from datetime import datetime, timezone

        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor

        executor = MigrationExecutor(connection)
        before = [("lucidgo_auth", "0004_analysis_defaults_cleanup")]
        after = [("lucidgo_auth", "0005_single_user_settings")]
        executor.migrate(before)
        old_apps = executor.loader.project_state(before).apps
        User = old_apps.get_model("auth", "User")
        OldSettings = old_apps.get_model("lucidgo_auth", "UserSettings")
        early = User.objects.create(
            username="a", last_login=datetime(2026, 1, 1, tzinfo=timezone.utc)
        )
        late = User.objects.create(
            username="b", last_login=datetime(2026, 6, 1, tzinfo=timezone.utc)
        )
        never = User.objects.create(username="c", last_login=None)
        OldSettings.objects.create(user=early, general_settings={"who": "early"})
        OldSettings.objects.create(user=late, general_settings={"who": "late"})
        OldSettings.objects.create(user=never, general_settings={"who": "never"})

        executor = MigrationExecutor(connection)
        executor.migrate(after)
        new_apps = executor.loader.project_state(after).apps
        NewSettings = new_apps.get_model("lucidgo_auth", "UserSettings")
        self.assertEqual(
            list(NewSettings.objects.values_list("general_settings", flat=True)),
            [{"who": "late"}],
        )

    def tearDown(self) -> None:
        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor

        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())


class StaleModelMigrationTests(TestCase):
    """LucidTree no longer has a "latest" checkpoint and rejects requests for it."""

    def test_default_config_names_no_model(self) -> None:
        self.assertNotIn("model", get_default_analysis_config()["nn"])

    def test_migration_drops_latest_and_keeps_other_fields(self) -> None:
        from django.apps import apps

        migration = importlib.import_module(
            "preferences.migrations.0003_remove_stale_nn_model"
        )
        stale_config = get_default_analysis_config()
        stale_config["nn"]["model"] = "latest"
        custom_config = get_default_analysis_config()
        custom_config["nn"]["model"] = "v2"
        stale = UserSettings.objects.create(analysis_config=stale_config)
        custom = UserSettings.objects.create(analysis_config=custom_config)

        migration.forwards(apps, None)

        self.assertEqual(
            UserSettings.objects.get(pk=stale.pk).analysis_config,
            get_default_analysis_config(),
        )
        self.assertEqual(
            UserSettings.objects.get(pk=custom.pk).analysis_config["nn"]["model"], "v2"
        )


class AnalysisDefaultsCleanupMigrationTests(TestCase):
    """Old defaults that misled users: an ignored nn temperature, MCTS root noise."""

    def test_default_config_has_no_root_noise_or_nn_temperature(self) -> None:
        config = get_default_analysis_config()
        self.assertEqual(config["nn"], {})
        self.assertEqual(config["mcts"]["dirichlet_alpha"], 0)
        self.assertEqual(config["mcts"]["dirichlet_epsilon"], 0)

    def test_migration_resets_old_defaults_and_keeps_chosen_values(self) -> None:
        from django.apps import apps

        migration = importlib.import_module(
            "preferences.migrations.0004_analysis_defaults_cleanup"
        )
        old = get_default_analysis_config()
        old["nn"]["policy_softmax_temperature"] = 0.2
        old["mcts"]["dirichlet_alpha"] = 0.03
        old["mcts"]["dirichlet_epsilon"] = 0.25
        chosen = get_default_analysis_config()
        chosen["nn"]["policy_softmax_temperature"] = 0.5
        chosen["mcts"]["dirichlet_alpha"] = 0.1
        chosen["mcts"]["dirichlet_epsilon"] = 0.25
        old_row = UserSettings.objects.create(analysis_config=old)
        chosen_row = UserSettings.objects.create(analysis_config=chosen)

        migration.forwards(apps, None)

        self.assertEqual(
            UserSettings.objects.get(pk=old_row.pk).analysis_config,
            get_default_analysis_config(),
        )
        migrated = UserSettings.objects.get(pk=chosen_row.pk).analysis_config
        self.assertNotIn("policy_softmax_temperature", migrated["nn"])
        self.assertEqual(migrated["mcts"]["dirichlet_alpha"], 0.1)
        self.assertEqual(migrated["mcts"]["dirichlet_epsilon"], 0.25)

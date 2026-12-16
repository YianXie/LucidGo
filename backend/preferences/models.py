from copy import deepcopy

from django.db import models

DEFAULT_GENERAL_SETTINGS = {"auto_save_games": False}

DEFAULT_ANALYSIS_CONFIG = {
    "general": {
        "algorithm": "nn",
        "rules": "japanese",
        "komi": 6.5,
        "max_time_ms": 0,
        "temperature": 0,
        "seed": "",
        # LucidTree checkpoint name ("katago" = the KataGo engine);
        # "" means LucidTree's default model.
        "model": "",
    },
    # LucidTree's network reads general.temperature; nn has no settings of its own.
    "nn": {},
    "mcts": {
        "num_simulations": 500,
        "c_puct": 1.5,
        # Root noise off: it makes analysis differ from run to run.
        "dirichlet_alpha": 0,
        "dirichlet_epsilon": 0,
        "value_weight": 1.0,
        "policy_weight": 1.0,
        "select_by": "visit_count",
    },
    "minimax": {
        "depth": 2,
        "use_alpha_beta": True,
    },
    # KataGo's search, used when general.model is "katago".
    "katago": {
        "max_visits": 500,
        "wide_root_noise": 0,
    },
    "output": {
        "include_top_moves": 5,
        "include_policy": True,
        "include_winrate": True,
        "include_visits": True,
        "include_prediction_graphs": True,
        "prediction_graph_lengths": 5,
        # KataGo only: territory estimate.
        "include_ownership": True,
    },
}


def get_default_general_settings() -> dict:
    return deepcopy(DEFAULT_GENERAL_SETTINGS)


def get_default_analysis_config() -> dict:
    return deepcopy(DEFAULT_ANALYSIS_CONFIG)


class UserSettings(models.Model):
    """The settings of the person running LucidGo: there is one row."""

    general_settings = models.JSONField(default=get_default_general_settings)
    analysis_config = models.JSONField(default=get_default_analysis_config)

    class Meta:
        verbose_name = "user settings"
        verbose_name_plural = "user settings"

    def __str__(self) -> str:
        return "User settings"

    @classmethod
    def load(cls) -> "UserSettings":
        """Return the settings row, creating it with the defaults if needed."""
        settings = cls.objects.order_by("pk").first()
        return settings if settings is not None else cls.objects.create()

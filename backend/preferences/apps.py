from django.apps import AppConfig


class PreferencesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "preferences"
    # The app used to be called "auth"; the label keeps its tables and
    # migration history.
    label = "lucidgo_auth"

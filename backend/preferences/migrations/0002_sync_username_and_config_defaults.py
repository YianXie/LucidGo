from django.conf import settings
from django.db import migrations

NEW_OUTPUT_DEFAULTS = {
    "include_prediction_graphs": True,
    "prediction_graph_lengths": 5,
}


def forwards(apps, schema_editor):
    app_label, model_name = settings.AUTH_USER_MODEL.split(".")
    User = apps.get_model(app_label, model_name)
    UserSettings = apps.get_model("lucidgo_auth", "UserSettings")

    # Earlier email changes left username at the old address. Re-sync it
    # unless another account already holds that username.
    for user in User.objects.exclude(email=""):
        email = user.email.lower()
        if user.username == email:
            continue
        if User.objects.filter(username__iexact=email).exclude(pk=user.pk).exists():
            continue
        user.username = email
        user.save(update_fields=["username"])

    # Fill output fields added to the default analysis config after these
    # rows were created; keep any value a user already set.
    for row in UserSettings.objects.all():
        config = row.analysis_config or {}
        output = config.setdefault("output", {})
        missing = {k: v for k, v in NEW_OUTPUT_DEFAULTS.items() if k not in output}
        if missing:
            output.update(missing)
            row.analysis_config = config
            row.save(update_fields=["analysis_config"])


class Migration(migrations.Migration):
    dependencies = [
        ("lucidgo_auth", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]

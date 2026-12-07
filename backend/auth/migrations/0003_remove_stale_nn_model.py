from django.db import migrations

# LucidTree renamed its "latest" checkpoint to "v1" and now rejects requests
# that name "latest". The old default config sent it with every Neural
# Network analysis; without a model name LucidTree uses its default.
STALE_MODEL = "latest"


def forwards(apps, schema_editor):
    UserSettings = apps.get_model("lucidgo_auth", "UserSettings")
    for row in UserSettings.objects.filter(analysis_config__nn__model=STALE_MODEL):
        del row.analysis_config["nn"]["model"]
        row.save(update_fields=["analysis_config"])


class Migration(migrations.Migration):
    dependencies = [
        ("lucidgo_auth", "0002_sync_username_and_config_defaults"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]

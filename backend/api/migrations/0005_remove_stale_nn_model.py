from django.db import migrations

# Saved analysis sessions keep the config they ran with, and Compare reuses
# it for new requests. Drop nn.model "latest" there too (see
# lucidgo_auth.0003_remove_stale_nn_model).
STALE_MODEL = "latest"


def forwards(apps, schema_editor):
    AnalysisSession = apps.get_model("api", "AnalysisSession")
    for session in AnalysisSession.objects.filter(
        analysis_config__nn__model=STALE_MODEL
    ):
        del session.analysis_config["nn"]["model"]
        session.save(update_fields=["analysis_config"])


class Migration(migrations.Migration):
    dependencies = [
        ("api", "0004_alter_game_source"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]

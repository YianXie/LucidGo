from django.db import migrations
from django.db.models import F

# LucidGo no longer has accounts: one person runs it locally, so there is one
# settings row. Keep the settings of whoever logged in last (or the newest
# row) and drop the rest before the user link goes away.


def keep_one_settings_row(apps, schema_editor):
    UserSettings = apps.get_model("lucidgo_auth", "UserSettings")
    rows = UserSettings.objects.order_by(
        F("user__last_login").desc(nulls_last=True), "-pk"
    )
    keep = rows.first()
    if keep is not None:
        UserSettings.objects.exclude(pk=keep.pk).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("lucidgo_auth", "0004_analysis_defaults_cleanup"),
    ]

    operations = [
        migrations.RunPython(keep_one_settings_row, migrations.RunPython.noop),
        migrations.RemoveField(
            model_name="usersettings",
            name="user",
        ),
    ]

from django.db import migrations

# Two old defaults that misled users (API audit 5.1, 5.2):
# - nn.policy_softmax_temperature: LucidTree ignores it (its network reads
#   general.temperature), and the settings form no longer shows it.
# - MCTS Dirichlet root noise (alpha 0.03, epsilon 0.25): it made every MCTS
#   analysis differ from run to run. Only configs that still hold both old
#   default values are reset, so a value the user chose is kept.
OLD_DIRICHLET_ALPHA = 0.03
OLD_DIRICHLET_EPSILON = 0.25


def forwards(apps, schema_editor):
    UserSettings = apps.get_model("lucidgo_auth", "UserSettings")
    for row in UserSettings.objects.all():
        config = row.analysis_config
        if not isinstance(config, dict):
            continue
        changed = False

        nn = config.get("nn")
        if isinstance(nn, dict) and "policy_softmax_temperature" in nn:
            del nn["policy_softmax_temperature"]
            changed = True

        mcts = config.get("mcts")
        if (
            isinstance(mcts, dict)
            and mcts.get("dirichlet_alpha") == OLD_DIRICHLET_ALPHA
            and mcts.get("dirichlet_epsilon") == OLD_DIRICHLET_EPSILON
        ):
            mcts["dirichlet_alpha"] = 0
            mcts["dirichlet_epsilon"] = 0
            changed = True

        if changed:
            row.save(update_fields=["analysis_config"])


class Migration(migrations.Migration):
    dependencies = [
        ("lucidgo_auth", "0003_remove_stale_nn_model"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]

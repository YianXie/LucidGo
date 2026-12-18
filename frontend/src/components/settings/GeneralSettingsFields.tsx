import { ConfigCheckbox } from "@/components/settings/ConfigFields";
import { GeneralSettings } from "@/types/game";

const GeneralSettingsFields = ({
    generalSettings,
    setGeneralSettings,
}: {
    generalSettings: GeneralSettings;
    setGeneralSettings: (settings: GeneralSettings) => void;
}) => {
    return (
        <ConfigCheckbox
            label="Save new games automatically"
            tooltip="When Analyze all moves finishes on a board that isn't saved yet, save the game and its analysis to Saved games."
            checked={generalSettings.auto_save_games}
            onChange={(checked) =>
                setGeneralSettings({
                    ...generalSettings,
                    auto_save_games: checked,
                })
            }
        />
    );
};

export default GeneralSettingsFields;

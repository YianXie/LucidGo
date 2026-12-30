import { BOARD_SIZE, KATAGO_MODEL } from "@/constants";
import useAvailableModels from "@/hooks/useAvailableModels";
import type { AnalysisConfig } from "@/types/game";
import {
    MAX_SEED,
    isKataGo,
    isValidSeedText,
    katagoSettings,
    withKataGo,
} from "@/utils/analysisConfig";
import { modelPlaysSize } from "@/utils/board";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

import {
    ConfigCheckbox,
    ConfigSection,
    ConfigSelect,
    ConfigSlider,
    ConfigTextField,
} from "./ConfigFields";

/**
 * KataGo network names are long (e.g. kata1-b18c384nbt-s9996604416-d4316597426):
 * keep the start, which names the architecture, and the end, which tells
 * releases apart.
 */
const shortNetworkName = (name: string, head = 16, tail = 6): string =>
    name.length <= head + tail + 1
        ? name
        : `${name.slice(0, head)}…${name.slice(-tail)}`;

const AnalysisConfigFields = ({
    analysisConfig,
    setAnalysisConfig,
    hideSection = [],
    hideGeneralFields = [],
    idPrefix = "",
    boardSize = BOARD_SIZE,
}: {
    analysisConfig: AnalysisConfig;
    setAnalysisConfig: (config: AnalysisConfig) => void;
    hideSection?: (keyof AnalysisConfig)[];
    /** General fields set elsewhere (e.g. self-play's shared rules and komi). */
    hideGeneralFields?: ("rules" | "komi")[];
    /** Keeps element ids unique when a page shows more than one form. */
    idPrefix?: string;
    /** The board these settings are for: engines that can't play it are disabled. */
    boardSize?: number;
}) => {
    const availableModels = useAvailableModels();
    const selectedModel = analysisConfig.general.model ?? "";
    const usingKataGo = isKataGo(analysisConfig);
    const katagoStatus = availableModels.katago;
    const canPlay = (model: string) =>
        modelPlaysSize(model, boardSize, availableModels);
    const defaultModel =
        availableModels.defaults[boardSize] ??
        (boardSize === BOARD_SIZE ? availableModels.default : null);
    const sizeNote =
        boardSize === BOARD_SIZE || !availableModels.loaded
            ? null
            : !canPlay("")
              ? `This LucidTree has no network for ${boardSize}x${boardSize} games, so they need KataGo. Run \`make setup\` to update LucidTree and download one.`
              : usingKataGo
                ? null
                : "LucidTree's 9x9 network assumes komi 6.5 and Chinese rules, so its win rates can be off for other games.";
    const modelOptions: { value: string; label: string; disabled?: boolean }[] =
        [
            {
                value: "",
                label: defaultModel ? `Default (${defaultModel})` : "Default",
                disabled: !canPlay(""),
            },
            ...availableModels.models.map((name) => ({
                value: name,
                label: name,
                disabled: !canPlay(name),
            })),
        ];
    if (katagoStatus?.available) {
        modelOptions.push({
            value: KATAGO_MODEL,
            label: katagoStatus.network
                ? `KataGo (${shortNetworkName(katagoStatus.network)})`
                : "KataGo",
        });
    } else if (availableModels.loaded) {
        // Listed but disabled, so it's clear KataGo exists and what it needs.
        // No status at all means LucidTree predates KataGo support. A saved
        // KataGo choice stays selectable.
        modelOptions.push({
            value: KATAGO_MODEL,
            label: katagoStatus
                ? "KataGo (not installed)"
                : "KataGo (update LucidTree)",
            disabled: !usingKataGo,
        });
    }
    // Keep a saved choice visible even if LucidTree no longer lists it.
    if (
        selectedModel &&
        !modelOptions.some((option) => option.value === selectedModel)
    ) {
        modelOptions.push({ value: selectedModel, label: selectedModel });
    }
    const katagoUnavailableReason = !usingKataGo
        ? null
        : katagoStatus && !katagoStatus.available
          ? katagoStatus.reason
          : availableModels.loaded && !katagoStatus
            ? "This LucidTree is too old to run KataGo. Update it (`git pull` in LucidTree, or `make setup`) and restart `make run-all`."
            : null;

    const algorithmOptions = usingKataGo
        ? [
              { value: "mcts", label: "KataGo Search" },
              { value: "nn", label: "KataGo Raw Network" },
          ]
        : [
              { value: "nn", label: "Neural Network" },
              { value: "mcts", label: "Monte Carlo Tree Search" },
              {
                  value: "minimax",
                  label: "MiniMax",
                  disabled: boardSize !== BOARD_SIZE,
              },
          ];

    const selectModel = (model: string) =>
        setAnalysisConfig(
            model === KATAGO_MODEL && !usingKataGo
                ? withKataGo(analysisConfig)
                : // Switching back keeps whatever algorithm was chosen.
                  {
                      ...analysisConfig,
                      general: { ...analysisConfig.general, model },
                  }
        );

    const patch = (
        section: keyof AnalysisConfig,
        fields: Partial<AnalysisConfig[keyof AnalysisConfig]>
    ) => {
        setAnalysisConfig({
            ...analysisConfig,
            [section]: { ...analysisConfig[section], ...fields },
        });
    };

    const katago = katagoSettings(analysisConfig);
    const patchKataGo = (fields: Partial<typeof katago>) =>
        setAnalysisConfig({
            ...analysisConfig,
            katago: { ...katago, ...fields },
        });

    const algorithm = analysisConfig.general.algorithm;
    const algorithmSection: keyof AnalysisConfig = usingKataGo
        ? "katago"
        : (algorithm as keyof AnalysisConfig);
    // A page can hide the algorithm's own fields (none does today).
    const showAlgorithmFields = !hideSection.includes(algorithmSection);
    const usesSearch = algorithm === "mcts";

    /** The one setting that trades speed for strength, per algorithm. */
    const strengthField = !showAlgorithmFields ? null : usingKataGo ? (
        algorithm === "mcts" ? (
            <ConfigSlider
                label="Max visits"
                value={katago.max_visits}
                min={10}
                max={20000}
                step={10}
                tooltip="How many positions KataGo's search visits before answering. More visits give stronger, steadier numbers but take longer. A few hundred is plenty for most reviews; use thousands for close fights. Max time can stop it sooner."
                ariaLabel="katago-max-visits"
                onChange={(v) => patchKataGo({ max_visits: v })}
            />
        ) : null
    ) : algorithm === "mcts" ? (
        <ConfigSlider
            label="Simulations"
            value={analysisConfig.mcts.num_simulations}
            min={100}
            max={20000}
            step={100}
            tooltip="How many MCTS simulations to run. More simulations give stronger analysis but take longer. Default 500."
            ariaLabel="num-simulations"
            onChange={(v) => patch("mcts", { num_simulations: v })}
        />
    ) : algorithm === "minimax" ? (
        <ConfigTextField
            label="Depth"
            type="number"
            value={analysisConfig.minimax.depth}
            inputProps={{ min: 1, max: 3, step: 1 }}
            tooltip="How many half-moves (plies) the minimax search looks ahead, from 1 to 3. Each extra ply multiplies the work. MiniMax is weak on 19x19: treat it as an educational comparison."
            onChange={(v) => patch("minimax", { depth: Number(v) })}
        />
    ) : null;

    /** Search tuning that rarely needs changing, per algorithm. */
    const advancedAlgorithmFields =
        !showAlgorithmFields ? null : usingKataGo ? (
            algorithm === "mcts" ? (
                <ConfigTextField
                    label="Wide root noise"
                    type="number"
                    value={katago.wide_root_noise}
                    inputProps={{ min: 0, max: 5, step: 0.01 }}
                    tooltip="Makes KataGo spread its search over more first moves, so you see more alternatives with meaningful numbers. `0` (default) is normal analysis; around `0.04` is a light widening. Results vary between runs when it's on."
                    onChange={(v) =>
                        patchKataGo({ wide_root_noise: Number(v) })
                    }
                />
            ) : null
        ) : algorithm === "mcts" ? (
            <>
                <ConfigTextField
                    label="C-PUCT"
                    type="number"
                    value={analysisConfig.mcts.c_puct}
                    inputProps={{ min: 0.1, max: 5, step: 0.1 }}
                    tooltip="The exploration constant in the PUCT formula. Higher values make the search explore more broadly instead of deepening its favorite moves. Default 1.5."
                    onChange={(v) => patch("mcts", { c_puct: Number(v) })}
                />
                <ConfigTextField
                    label="Dirichlet alpha"
                    type="number"
                    value={analysisConfig.mcts.dirichlet_alpha}
                    inputProps={{ min: 0, max: 0.5, step: 0.01 }}
                    tooltip="Concentration of the random noise added to the root's priors. Smaller values focus the noise on a few moves. Noise is for training: leave it at `0` for analysis."
                    onChange={(v) =>
                        patch("mcts", { dirichlet_alpha: Number(v) })
                    }
                />
                <ConfigTextField
                    label="Dirichlet epsilon"
                    type="number"
                    value={analysisConfig.mcts.dirichlet_epsilon}
                    inputProps={{ min: 0, max: 1, step: 0.1 }}
                    tooltip="How much the root noise counts against the network's prior. `0` means no noise; `0.25` is common in training."
                    onChange={(v) =>
                        patch("mcts", { dirichlet_epsilon: Number(v) })
                    }
                />
                <ConfigTextField
                    label="Value weight"
                    type="number"
                    value={analysisConfig.mcts.value_weight}
                    inputProps={{ min: 0, max: 1, step: 0.1 }}
                    tooltip="Scales the network's value estimate in the search. Default `1.0`."
                    onChange={(v) => patch("mcts", { value_weight: Number(v) })}
                />
                <ConfigTextField
                    label="Policy weight"
                    type="number"
                    value={analysisConfig.mcts.policy_weight}
                    inputProps={{ min: 0, max: 1, step: 0.1 }}
                    tooltip="Scales how much the network's policy guides which moves the search explores. Default `1.0`."
                    onChange={(v) =>
                        patch("mcts", { policy_weight: Number(v) })
                    }
                />
                <ConfigSelect
                    label="Select by"
                    value={analysisConfig.mcts.select_by}
                    options={[
                        { value: "visit_count", label: "Visit count" },
                        { value: "value", label: "Value" },
                    ]}
                    tooltip="How the search picks its best move at the end: the most visited move (recommended) or the one with the best average value."
                    onChange={(v) =>
                        patch("mcts", {
                            select_by: v as AnalysisConfig["mcts"]["select_by"],
                        })
                    }
                />
            </>
        ) : algorithm === "minimax" ? (
            <ConfigCheckbox
                label="Use alpha-beta pruning"
                checked={analysisConfig.minimax.use_alpha_beta}
                tooltip="Skips branches that can't change the result. Same answer, much less work: leave it on."
                onChange={(v) => patch("minimax", { use_alpha_beta: v })}
            />
        ) : null;

    return (
        <Box sx={{ display: "flex", flexDirection: "column" }}>
            {!hideSection.includes("general") && (
                <ConfigSection title="General" defaultExpanded>
                    <ConfigSelect
                        label="Engine"
                        value={selectedModel}
                        labelID={`${idPrefix}model-label`}
                        id={`${idPrefix}model-select`}
                        tooltip="Which engine analyzes. v1, v2 and v3 are versions of LucidTree's own neural network, used by every LucidTree algorithm and by the win rate graph (v3-9x9 is the one for 9x9 games); Default follows whatever LucidTree treats as its main model. KataGo is a much stronger open-source engine that LucidTree runs for you when it is installed on this computer; it also reports the score lead and territory."
                        options={modelOptions}
                        onChange={selectModel}
                    />
                    {sizeNote && (
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block", mt: -0.5, mb: 1 }}
                        >
                            {sizeNote}
                        </Typography>
                    )}
                    {katagoUnavailableReason && (
                        <Typography
                            variant="caption"
                            color="error"
                            sx={{ display: "block", mt: -0.5, mb: 1 }}
                        >
                            {katagoUnavailableReason}
                        </Typography>
                    )}
                    <ConfigSelect
                        label="Algorithm"
                        value={algorithm}
                        labelID={`${idPrefix}algorithm-label`}
                        id={`${idPrefix}algorithm-select`}
                        tooltip={
                            usingKataGo
                                ? "KataGo Search runs KataGo's own tree search. KataGo Raw Network ranks moves by KataGo's network alone, with no search: fast, but weaker."
                                : "Neural Network: one pass of the network, instant. Monte Carlo Tree Search: the network guides a search, stronger but slower. MiniMax: a shallow classic search, for comparison."
                        }
                        options={algorithmOptions}
                        onChange={(v) => patch("general", { algorithm: v })}
                    />
                    {strengthField}
                    {!hideGeneralFields.includes("rules") && (
                        <ConfigSelect
                            label="Rules"
                            value={analysisConfig.general.rules}
                            labelID={`${idPrefix}rules-label`}
                            id={`${idPrefix}rules-select`}
                            tooltip="Determines how territory and scoring are calculated. Match this to the ruleset your game was actually played under."
                            options={[
                                { value: "japanese", label: "Japanese" },
                                { value: "chinese", label: "Chinese" },
                            ]}
                            onChange={(v) => patch("general", { rules: v })}
                        />
                    )}
                    {!hideGeneralFields.includes("komi") && (
                        <ConfigTextField
                            label="Komi"
                            type="number"
                            value={analysisConfig.general.komi}
                            inputProps={{ min: 0.5, max: 10.5, step: 1.0 }}
                            tooltip="Points White receives for moving second. 6.5 (Japanese) and 7.5 (Chinese) are the usual values; match the game you are reviewing. LucidTree's own network ignores komi except when scoring finished positions; KataGo uses it fully."
                            onChange={(v) =>
                                patch("general", { komi: Number(v) })
                            }
                        />
                    )}
                    <ConfigSlider
                        label="Max time"
                        tooltip="The longest one position may take, in milliseconds. The search stops early when it runs out. No limit lets it finish its simulations or visits."
                        value={analysisConfig.general.max_time_ms}
                        min={0}
                        max={5000}
                        step={100}
                        ariaLabel="max-time-ms"
                        formatValue={(v) =>
                            v === 0 ? "No limit" : `${v / 1000} s`
                        }
                        onChange={(v) => patch("general", { max_time_ms: v })}
                    />
                </ConfigSection>
            )}
            {!hideSection.includes("output") && (
                <ConfigSection title="Output">
                    <ConfigTextField
                        label="Top moves"
                        type="number"
                        value={analysisConfig.output.include_top_moves}
                        inputProps={{ min: 1, max: 10, step: 1 }}
                        tooltip="How many candidate moves to show, from 1 to 10. Default 5."
                        onChange={(v) =>
                            patch("output", { include_top_moves: Number(v) })
                        }
                    />
                    <ConfigCheckbox
                        label="Win rate"
                        checked={analysisConfig.output.include_winrate}
                        tooltip="Each top move's estimated win rate, shown on the board and in the top-moves table."
                        onChange={(v) =>
                            patch("output", { include_winrate: v })
                        }
                    />
                    <ConfigCheckbox
                        label="Policy"
                        checked={analysisConfig.output.include_policy}
                        tooltip="The network's prior for each top move (the Policy column of the top-moves table): how likely it thought the move was before any search."
                        onChange={(v) => patch("output", { include_policy: v })}
                    />
                    {usesSearch && (
                        <ConfigCheckbox
                            label="Visits"
                            checked={analysisConfig.output.include_visits}
                            tooltip="How many times the search visited each top move (the Visits column of the top-moves table)."
                            onChange={(v) =>
                                patch("output", { include_visits: v })
                            }
                        />
                    )}
                    {usingKataGo && (
                        <ConfigCheckbox
                            label="Territory"
                            checked={
                                analysisConfig.output.include_ownership ?? true
                            }
                            tooltip="KataGo's estimate of who owns each point, shaded on the board. Turn the shading on or off from the board's AI tools menu."
                            onChange={(v) =>
                                patch("output", { include_ownership: v })
                            }
                        />
                    )}
                    <ConfigCheckbox
                        label="Follow-up lines"
                        checked={
                            analysisConfig.output.include_prediction_graphs
                        }
                        tooltip="The expected continuation after each top move, shown when you hover a move on the board or select it in the top-moves table."
                        onChange={(v) =>
                            patch("output", { include_prediction_graphs: v })
                        }
                    />
                    {analysisConfig.output.include_prediction_graphs && (
                        <ConfigSlider
                            label="Line length"
                            tooltip="How many moves each follow-up line shows."
                            value={
                                analysisConfig.output.prediction_graph_lengths
                            }
                            min={1}
                            max={10}
                            step={1}
                            ariaLabel="prediction-graph-lengths"
                            onChange={(v) =>
                                patch("output", { prediction_graph_lengths: v })
                            }
                        />
                    )}
                </ConfigSection>
            )}
            {!hideSection.includes("general") && (
                <ConfigSection
                    title="Advanced"
                    subtitle="Search tuning, temperature, seed"
                >
                    {advancedAlgorithmFields}
                    <ConfigTextField
                        label="Temperature"
                        type="number"
                        value={analysisConfig.general.temperature}
                        inputProps={{ min: 0, max: 1, step: 0.1 }}
                        tooltip="Softmax temperature for the policy numbers LucidTree returns. It never changes which moves are suggested or their order. Lower values concentrate probability on the top moves. `0` and `1` both mean unscaled."
                        onChange={(v) =>
                            patch("general", { temperature: Number(v) })
                        }
                    />
                    {/* KataGo's multithreaded search can't be seeded. */}
                    {!usingKataGo && (
                        <ConfigTextField
                            label="Seed"
                            type="text"
                            value={analysisConfig.general.seed}
                            error={
                                !isValidSeedText(analysisConfig.general.seed)
                            }
                            helperText={
                                isValidSeedText(analysisConfig.general.seed)
                                    ? undefined
                                    : `Use a whole number from 0 to ${MAX_SEED}. Until then the seed is ignored.`
                            }
                            tooltip="Random seed for the analysis. Leave it empty to get a different result each run. Set a fixed integer to make results reproducible."
                            onChange={(v) =>
                                patch("general", { seed: v as string })
                            }
                        />
                    )}
                </ConfigSection>
            )}
        </Box>
    );
};

export default AnalysisConfigFields;

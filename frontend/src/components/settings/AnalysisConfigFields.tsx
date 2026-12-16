import { KATAGO_MODEL } from "@/constants";
import useAvailableModels from "@/hooks/useAvailableModels";
import type { AnalysisConfig } from "@/types/game";
import {
    MAX_SEED,
    isKataGo,
    isValidSeedText,
    katagoSettings,
} from "@/utils/analysisConfig";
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
}: {
    analysisConfig: AnalysisConfig;
    setAnalysisConfig: (config: AnalysisConfig) => void;
    hideSection?: (keyof AnalysisConfig)[];
    /** General fields set elsewhere (e.g. self-play's shared rules and komi). */
    hideGeneralFields?: ("rules" | "komi")[];
    /** Keeps element ids unique when a page shows more than one form. */
    idPrefix?: string;
}) => {
    const availableModels = useAvailableModels();
    const selectedModel = analysisConfig.general.model ?? "";
    const usingKataGo = isKataGo(analysisConfig);
    const katagoStatus = availableModels.katago;
    const modelOptions: { value: string; label: string; disabled?: boolean }[] =
        [
            {
                value: "",
                label: availableModels.default
                    ? `Default (${availableModels.default})`
                    : "Default",
            },
            ...availableModels.models.map((name) => ({
                value: name,
                label: name,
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
              { value: "minimax", label: "MiniMax" },
          ];

    const selectModel = (model: string) => {
        // Switching to KataGo starts on its search, its main mode (and it has
        // no minimax). Switching back keeps whatever algorithm was chosen.
        const algorithm =
            model === KATAGO_MODEL && !usingKataGo
                ? "mcts"
                : analysisConfig.general.algorithm;
        setAnalysisConfig({
            ...analysisConfig,
            general: { ...analysisConfig.general, model, algorithm },
        });
    };

    const patch = (
        section: keyof AnalysisConfig,
        fields: Partial<AnalysisConfig[keyof AnalysisConfig]>
    ) => {
        setAnalysisConfig({
            ...analysisConfig,
            [section]: { ...analysisConfig[section], ...fields },
        });
    };

    const mctsConfigContent = (
        <ConfigSection title="Monte Carlo Tree Search">
            <ConfigSlider
                label="Num Simulations:"
                value={analysisConfig.mcts.num_simulations}
                min={100}
                max={20000}
                step={100}
                tooltip="How many MCTS simulations to run. Each simulation traverses the search tree, expands a node, and backs up the result. More simulations → stronger analysis, but it takes longer. Default is 500; range is 100–20000."
                ariaLabel="num-simulations"
                onChange={(v) => patch("mcts", { num_simulations: v })}
            />
            <ConfigTextField
                label="C-PUCT:"
                type="number"
                value={analysisConfig.mcts.c_puct}
                inputProps={{ min: 0.1, max: 5, step: 0.1 }}
                tooltip="The exploration constant in the PUCT formula. It balances how much MCTS prefers moves with high visit counts (exploitation) vs. moves with promising but underexplored priors (exploration). A higher value pushes the search to explore more broadly. Default is 1.5."
                onChange={(v) => patch("mcts", { c_puct: Number(v) })}
            />
            <ConfigTextField
                label="Dirichlet Alpha:"
                type="number"
                value={analysisConfig.mcts.dirichlet_alpha}
                inputProps={{ min: 0, max: 0.5, step: 0.01 }}
                tooltip="Concentration parameter for the Dirichlet noise added to the root node's prior probabilities. Smaller values (e.g. 0.03) focus the noise on a few moves; larger values spread it across more. Set to `0` to disable root noise entirely. Noise is typically used during training to encourage exploration — during analysis you can leave it at `0`."
                onChange={(v) => patch("mcts", { dirichlet_alpha: Number(v) })}
            />
            <ConfigTextField
                label="Dirichlet Epsilon:"
                type="number"
                value={analysisConfig.mcts.dirichlet_epsilon}
                inputProps={{ min: 0, max: 1, step: 0.1 }}
                tooltip="How much weight the Dirichlet noise contributes relative to the neural network's prior. `0` means no noise; `0.25` is common during training. For pure analysis, keep this at `0` unless you specifically want to inject randomness."
                onChange={(v) =>
                    patch("mcts", { dirichlet_epsilon: Number(v) })
                }
            />
            <ConfigTextField
                label="Value Weight:"
                type="number"
                value={analysisConfig.mcts.value_weight}
                inputProps={{ min: 0, max: 1, step: 0.1 }}
                tooltip="Scales the contribution of the neural network's value estimate to each node's score during backup. Default `1.0`. Lower values reduce how much the network's value head influences the search."
                onChange={(v) => patch("mcts", { value_weight: Number(v) })}
            />
            <ConfigTextField
                label="Policy Weight:"
                type="number"
                value={analysisConfig.mcts.policy_weight}
                inputProps={{ min: 0, max: 1, step: 0.1 }}
                tooltip="Scales how much the neural network's policy prior influences which nodes MCTS selects for exploration. Default `1.0`. Lowering it makes the search less guided by the policy."
                onChange={(v) => patch("mcts", { policy_weight: Number(v) })}
            />
            <ConfigSelect
                label="Select By:"
                value={analysisConfig.mcts.select_by}
                options={[
                    { value: "visit_count", label: "Visit Count" },
                    { value: "value", label: "Value" },
                ]}
                tooltip="Determines how MCTS picks the final best move after all simulations are complete."
                onChange={(v) =>
                    patch("mcts", {
                        select_by: v as AnalysisConfig["mcts"]["select_by"],
                    })
                }
            />
        </ConfigSection>
    );

    const minimaxConfigContent = (
        <ConfigSection title="MiniMax">
            <ConfigTextField
                label="Depth:"
                type="number"
                value={analysisConfig.minimax.depth}
                inputProps={{ min: 1, max: 3, step: 1 }}
                tooltip="How many half-moves (plies) the minimax search looks ahead, from 1 to 3. Each extra ply multiplies the search space, so keep this low unless you're prepared to wait. On a 19x19 board, MiniMax without the neural network is quite weak — treat this as an educational comparison more than a practical analysis tool."
                onChange={(v) => patch("minimax", { depth: Number(v) })}
            />
            <ConfigCheckbox
                label="Use Alpha Beta"
                checked={analysisConfig.minimax.use_alpha_beta}
                tooltip="Enables alpha-beta pruning, which skips evaluating branches that can't possibly affect the final decision. This significantly reduces the number of nodes evaluated without changing the result. Leave this on."
                onChange={(v) => patch("minimax", { use_alpha_beta: v })}
            />
        </ConfigSection>
    );

    const katago = katagoSettings(analysisConfig);
    const patchKataGo = (fields: Partial<typeof katago>) =>
        setAnalysisConfig({
            ...analysisConfig,
            katago: { ...katago, ...fields },
        });

    const katagoConfigContent = (
        <ConfigSection title="KataGo Search">
            <ConfigSlider
                label="Max Visits:"
                value={katago.max_visits}
                min={10}
                max={20000}
                step={10}
                tooltip="How many positions KataGo's search visits before answering. More visits give stronger, steadier numbers but take longer. A few hundred is plenty for most reviews; use thousands for close fights. Max Time (General) can stop it sooner."
                ariaLabel="katago-max-visits"
                onChange={(v) => patchKataGo({ max_visits: v })}
            />
            <ConfigTextField
                label="Wide Root Noise:"
                type="number"
                value={katago.wide_root_noise}
                inputProps={{ min: 0, max: 5, step: 0.01 }}
                tooltip="Makes KataGo spread its search over more first moves instead of concentrating on its favorite, so you see more alternatives with meaningful numbers. `0` (default) is normal analysis; around `0.04` is a light widening. Results vary between runs when it's on."
                onChange={(v) => patchKataGo({ wide_root_noise: Number(v) })}
            />
        </ConfigSection>
    );

    const algorithmContent: Partial<
        Record<AnalysisConfig["general"]["algorithm"], JSX.Element>
    > = usingKataGo
        ? { mcts: katagoConfigContent }
        : {
              mcts: mctsConfigContent,
              minimax: minimaxConfigContent,
          };
    const algorithmSection: keyof AnalysisConfig = usingKataGo
        ? "katago"
        : (analysisConfig.general.algorithm as keyof AnalysisConfig);

    return (
        <Box sx={{ display: "flex", flexDirection: "column" }}>
            {!hideSection.includes("general") && (
                <ConfigSection title="General">
                    <ConfigSelect
                        label="Engine:"
                        value={selectedModel}
                        labelID={`${idPrefix}model-label`}
                        id={`${idPrefix}model-select`}
                        tooltip="Which engine analyzes. v1, v2 and v3 are versions of LucidTree's own neural network, used by every LucidTree algorithm and by the win rate graph; Default follows whatever LucidTree treats as its main model. KataGo is a much stronger open-source engine that LucidTree runs for you when it is installed on this computer; it also reports the score lead and territory."
                        options={modelOptions}
                        onChange={selectModel}
                    />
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
                        label="Algorithm:"
                        value={analysisConfig.general.algorithm}
                        labelID={`${idPrefix}algorithm-label`}
                        id={`${idPrefix}algorithm-select`}
                        tooltip={
                            usingKataGo
                                ? "KataGo Search runs KataGo's own tree search (settings below). KataGo Raw Network ranks moves by KataGo's network alone, with no search: fast, but weaker."
                                : undefined
                        }
                        options={algorithmOptions}
                        onChange={(v) => patch("general", { algorithm: v })}
                    />
                    {!hideGeneralFields.includes("rules") && (
                        <ConfigSelect
                            label="Rules:"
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
                            label="Komi:"
                            type="number"
                            value={analysisConfig.general.komi}
                            inputProps={{ min: 0.5, max: 10.5, step: 1.0 }}
                            onChange={(v) =>
                                patch("general", { komi: Number(v) })
                            }
                        />
                    )}
                    <ConfigSlider
                        label="Max Time (ms):"
                        tooltip="Note: 0 means no time limit"
                        value={analysisConfig.general.max_time_ms}
                        min={0}
                        max={5000}
                        step={100}
                        ariaLabel="max-time-ms"
                        onChange={(v) => patch("general", { max_time_ms: v })}
                    />
                    <ConfigTextField
                        label="Temperature:"
                        type="number"
                        value={analysisConfig.general.temperature}
                        inputProps={{ min: 0, max: 1, step: 0.1 }}
                        tooltip="How randomly the AI picks its move in Play with AI and Self-Play: `0` always plays the best move, higher values sample from the move probabilities (MCTS visits or the network policy), and `1` samples in proportion to them. The seed makes the random picks repeatable. Not used by Minimax or KataGo. In analysis, the suggested moves stay ranked; the temperature only rescales the policy numbers shown."
                        onChange={(v) =>
                            patch("general", { temperature: Number(v) })
                        }
                    />
                    {/* KataGo's multithreaded search can't be seeded. */}
                    {!usingKataGo && (
                        <ConfigTextField
                            label="Seed:"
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
            {!hideSection.includes(algorithmSection) &&
                algorithmContent[analysisConfig.general.algorithm]}
            {!hideSection.includes("output") && (
                <ConfigSection title="Output">
                    <ConfigTextField
                        label="Include Top Moves:"
                        type="number"
                        value={analysisConfig.output.include_top_moves}
                        inputProps={{ min: 1, max: 10, step: 1 }}
                        tooltip="How many candidate moves to return, ranked by the algorithm's scoring. Default is 5. Set to 1 if you just want the best move; set higher (up to 10) if you want a broader view of the AI's options."
                        onChange={(v) =>
                            patch("output", { include_top_moves: Number(v) })
                        }
                    />
                    <ConfigCheckbox
                        label="Include Policy"
                        checked={analysisConfig.output.include_policy}
                        tooltip="Whether to include the neural network's raw policy probability for each top move. Useful for understanding how the network's prior compares to the MCTS-refined ranking."
                        onChange={(v) => patch("output", { include_policy: v })}
                    />
                    <ConfigCheckbox
                        label="Include Win Rate"
                        checked={analysisConfig.output.include_winrate}
                        tooltip="Whether to include the estimated win probability for each top move. Turn this off if you only care about move ordering and want a lighter response."
                        onChange={(v) =>
                            patch("output", { include_winrate: v })
                        }
                    />
                    <ConfigCheckbox
                        label="Include Visits"
                        checked={analysisConfig.output.include_visits}
                        tooltip="Whether to include the MCTS visit count for each top move. Only meaningful when using the MCTS algorithm — the visit count shows how much time MCTS spent investigating each candidate."
                        onChange={(v) => patch("output", { include_visits: v })}
                    />
                    {usingKataGo && (
                        <ConfigCheckbox
                            label="Include Territory"
                            checked={
                                analysisConfig.output.include_ownership ?? true
                            }
                            tooltip="Whether KataGo should estimate who owns each point. The board shades each point toward Black or White by how sure KataGo is; turn the shading on or off from the board's view menu."
                            onChange={(v) =>
                                patch("output", { include_ownership: v })
                            }
                        />
                    )}
                    <ConfigCheckbox
                        label="Include Prediction Graphs"
                        checked={
                            analysisConfig.output.include_prediction_graphs
                        }
                        tooltip="Whether to include the prediction graph after each recommended move."
                        onChange={(v) =>
                            patch("output", { include_prediction_graphs: v })
                        }
                    />
                    <ConfigSlider
                        label="Prediction Graph Lengths:"
                        tooltip="The number of moves to display in the prediction graph"
                        value={analysisConfig.output.prediction_graph_lengths}
                        min={1}
                        max={10}
                        step={1}
                        ariaLabel="prediction-graph-lengths"
                        onChange={(v) =>
                            patch("output", { prediction_graph_lengths: v })
                        }
                    />
                </ConfigSection>
            )}
        </Box>
    );
};

export default AnalysisConfigFields;

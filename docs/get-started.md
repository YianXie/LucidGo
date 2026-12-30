# Welcome to LucidGo

## What is LucidGo?

LucidGo is an app for reviewing, analyzing, and playing Go (Weiqi) games with AI assistance. It runs on your own computer. You upload an SGF file, step through the moves on an interactive board, and analyze any position to see win rates, the AI's top candidate moves, and how it expects each one to continue.

The AI is [LucidTree](https://github.com/YianXie/LucidTree), a custom Go engine with three analysis algorithms: a neural network, Monte Carlo Tree Search (MCTS), and MiniMax. If [KataGo](https://github.com/lightvector/KataGo) is installed, LucidTree can run it too, for much stronger analysis with score leads and territory.

## What it can do

- **Review games**: Load an SGF file (or a built-in 9x9 or 19x19 sample) and step through it with the buttons or the arrow keys.
- **Analyze positions**: Get the AI's ranked candidate moves with win rates, visits and policy, on the board and in a table.
- **Win rate graph**: See how Black's winning chances shift across the game, and click the graph to jump to a move.
- **Try variations**: Click the board to try your own moves from any position without changing the game.
- **Play with AI**: Play a game against LucidTree (or KataGo) as Black or White, on a 9x9 or 19x19 board, then review it.
- **Self-play**: Watch two AI configurations play each other, then save the game or open it for analysis.
- **Compare**: Overlay the analysis of several boards of the same game, for example two engines or two settings.
- **Saved games**: Keep games and their analysis, then search, rename, download or delete them.
- **Configurable analysis**: Choose the engine and algorithm, search strength, rules and komi from the board's settings panel.

## Who is it for?

- Players who want to review their games with an AI they can tune and inspect.
- Teachers who need a visual tool to discuss positions with students.
- Anyone curious about how a Go AI actually evaluates a position.

## How it works

The request flow is straightforward:

1. You upload an SGF file → the backend parses it with `sgfmill` and returns move data.
2. At any move, you click **Analyze this position** → the backend forwards the request to LucidTree.
3. LucidTree runs the selected algorithm (or KataGo) and returns top moves, win rates, and policy values.
4. The frontend renders those results on the board.

## Technology stack

- **Frontend**: React 18, TypeScript, Vite 7, MUI v7, Tailwind v4
- **Backend**: Python 3.12, Django 5.2, Django REST Framework
- **AI engine**: [LucidTree](https://github.com/YianXie/LucidTree) (custom Go AI with neural network, MCTS, and MiniMax)
- **SGF parsing**: `sgfmill`

## Getting started

1. [Install LucidGo](/docs/installation) — three commands set up LucidGo and LucidTree on your machine. There is no hosted version.
2. [Learn how to use it](/docs/how-to-use) — understand the interface and what each setting does.
3. Upload a game and start analyzing.

## Open source

LucidGo is open source and lives on [GitHub](https://github.com/YianXie/LucidGo). Bug reports, feature requests, and pull requests are welcome.

# How to Use

LucidGo's pages are in the navigation bar on the left (behind the menu button at the top on a phone):

- **Analyze**: load games on one or more boards, review and analyze them, and play against the AI.
- **Self-play**: watch two AI configurations play each other.
- **Saved games**: the games you have saved, with their analysis.
- **Settings**: your default analysis settings and general preferences.
- **Docs**: this documentation.

## Loading a game

1. Open the **Analyze** page.
2. Drop an SGF file on the board, click it to choose a file, or click **View a … sample** to load a built-in game. **Board size** (9×9 or 19×19) picks which sample opens.
3. The board opens at the start of the game. Its name, players, komi and result appear above the board.

LucidGo opens 19x19 and 9x9 games. A 9x9 game is analyzed with LucidTree's 9x9 network (v3-9x9), or with KataGo if that is your chosen engine. If LucidTree doesn't have the 9x9 network, the board switches to KataGo, which must be [installed](/docs/installation). v3-9x9 assumes komi 6.5 and Chinese rules, so its win rates can be off for other games. Playing the AI works on both sizes; Self-play is 19x19 only.

## Moving through a game

- Use the buttons under the board to go back or forward one move, five moves, or to the start or end.
- On a keyboard, **←** and **→** move one move, **Shift+←/→** five moves, and **Home**/**End** jump to the start or end. With several boards, the keys move the board you last clicked.
- Click a point on the win rate graph to jump to that move.

## Trying variations

Click an empty point on the board to try a move there. The board numbers your moves and hides the analysis while you explore. Right-click takes back your last variation move. Press **Esc** or click **Back to the game** to return. Variations never change the game itself.

## Analyzing

Each board has an **Analysis settings** panel (the side panel on a computer, the settings button on a phone) with three buttons:

- **Analyze this position** runs a full analysis of the current move. The top moves appear on the board and in the top-moves table below it.
- **Analyze all moves** analyzes every position in the game, one by one. You can cancel it from the board. When it finishes on a saved game, the analysis is saved with it.
- **Quick win rate** draws the win rate graph for the whole game from one network pass per move. It is much faster than Analyze all moves but has no top moves.

If you changed a setting in the panel, the buttons use your changes. **Save settings** keeps them for this board and **Discard changes** reverts them.

### Reading the results

- **Top moves** are drawn on the board with their win rates. Hover a move, or a row of the top-moves table, to see the line the AI expects to follow (the **Follow-up lines** output setting).
- The **top-moves table** lists each candidate's win rate, score lead (KataGo), visits and policy.
- The **win rate graph** shows Black's win rate after each analyzed move on a 0–100% scale.
- With KataGo, the board can shade **territory**. Toggle it, the recommended moves and the graph from the **AI analysis tools** button under the board.

## Playing against the AI

1. On an empty board, pick the **Board size** (9×9 or 19×19), then choose **Black** or **White** beside "Play the AI as". The size can't change once the game has started.
2. Click a point to play. The AI answers with the board's analysis settings.
3. Use **Undo** to take back your last move, **Pass** to pass, or **Resign**. Two passes in a row end the game.

When the game ends, the board becomes an ordinary game you can review, analyze and save.

## Several boards and comparing them

- **Add board** opens another board. Each board has its own game, position and settings.
- **Duplicate board** (the copy icon on a board) opens the same game on a new board, so you can analyze it with different settings.
- To compare boards, tick **Select for comparison** on two to five boards with the same game, then click **Compare**. The Compare page overlays their top moves and win rate graphs in different colours.

## Saving games

Click the save icon on a board to keep the game, and its analysis, in **Saved games**. With **Save new games automatically** turned on in Settings, a game is saved when Analyze all moves finishes on it.

On the **Saved games** page you can search, sort, open, rename, download as SGF, or delete games.

## Self-play

On the **Self-play** page, pick an engine, model and algorithm for Black and for White, the rules and komi, then click **Start**. You can pause, step one move at a time, and set the delay between moves and a move limit. When paused or finished, **Save game**, **Download SGF** or **Open in Analyze**.

## Analysis settings

The same settings appear in each board's panel and, as the defaults for new boards, under **Settings → Default analysis settings**. Hover the info icon next to any setting for a short explanation. They are grouped in three sections.

### General

**Engine**
Which engine analyzes. v1, v2 and v3 are versions of LucidTree's own neural network; **Default** follows LucidTree's main model. **KataGo** is a much stronger open-source engine that LucidTree runs for you when it is installed on your computer; it also reports the score lead and territory. A 9x9 game can use v3-9x9 (its Default) or KataGo; the other versions only know 19x19.

**Algorithm**

- **Neural Network**: one pass of the network. Instant, and good for quick reviews.
- **Monte Carlo Tree Search (MCTS)**: the network guides a search through many continuations. Stronger, but slower.
- **MiniMax**: a shallow, classic depth-limited search. Much weaker on 19x19; included for comparison.

With KataGo the choices are **KataGo Search** and **KataGo Raw Network**.

**Simulations / Max visits / Depth**
How hard the search works: MCTS simulations (default 500), KataGo visits, or MiniMax depth (1–3 half-moves). More is stronger and slower.

**Rules**
Japanese (territory scoring) or Chinese (area scoring). Match the game you are reviewing.

**Komi**
Points White receives for moving second. 6.5 (Japanese) and 7.5 (Chinese) are usual.

**Max time**
The longest one position may take. The search stops early when time runs out. **No limit** lets it finish.

### Output

- **Top moves**: how many candidate moves to show (1–10, default 5).
- **Win rate**, **Policy**, **Visits**: which numbers to show for each top move. Visits appear only for searches.
- **Territory** (KataGo): estimate who owns each point.
- **Follow-up lines** and **Line length**: show the expected continuation after each top move, and how long it is.

### Advanced

Search tuning for experts: C-PUCT, Dirichlet noise, value and policy weights and how MCTS picks its final move (MCTS); alpha-beta pruning (MiniMax); wide root noise (KataGo). Also **Temperature**, which scales the policy numbers (and, when playing the AI, how varied its moves are), and **Seed**, which makes random choices repeatable. The defaults are right for analysis.

## Tips

- **Start from large win rate swings.** Run **Quick win rate**, find the big drops in the graph, and analyze the move before each one.
- **Compare the policy with the search.** The policy is the network's first instinct; MCTS refines it. When they disagree, the position is worth studying.
- **Use fewer simulations for quick reviews.** 100–200 simulations, or a short max time, is often enough to see whether your move was among the AI's candidates.
- **MiniMax is weak on 19x19.** Use it to compare algorithms, not for serious review.

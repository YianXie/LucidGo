// Recorded from LucidTree's /api/analyze/ (KataGo engine, test network g170-b6c96)
// for Black's 31st move, at increasing max_visits. 0 visits is the raw network.
const GAME =
    "BR16 WD17 BQ3 WC4 BP16 WR5 BD16 WC16 BE3 WC15 BR9 WP4 BP3 WO4 BN3 WR11 BN4 WN5 BM5 WM6 BN6 WO5 BL5 WL6 BN7 WK5 BO3 WP7 BP9 WO8";

// Each move is [point, Black's win rate in %, visits], best first.
const STEPS = [
    {
        visits: 0,
        moves: [
            ["K6", 55.9, 0],
            ["Q4", 51.5, 0],
            ["E17", 54.5, 0],
            ["M8", 48.2, 0],
            ["P6", 51.0, 0],
        ],
    },
    {
        visits: 10,
        moves: [
            ["K6", 50.8, 6],
            ["Q4", 51.9, 1],
            ["E17", 52.1, 2],
        ],
    },
    {
        visits: 30,
        moves: [
            ["K6", 52.3, 12],
            ["D5", 54.0, 7],
            ["E17", 53.1, 5],
            ["Q4", 52.8, 4],
            ["M8", 48.5, 1],
        ],
    },
    {
        visits: 100,
        moves: [
            ["D5", 53.9, 23],
            ["K6", 51.8, 31],
            ["M8", 52.9, 10],
            ["E17", 53.6, 14],
            ["Q4", 52.4, 12],
        ],
    },
    {
        visits: 300,
        moves: [
            ["E17", 54.1, 53],
            ["K6", 52.3, 68],
            ["Q4", 53.7, 35],
            ["D5", 53.7, 48],
            ["M8", 52.5, 23],
        ],
    },
    {
        visits: 1000,
        moves: [
            ["D5", 54.7, 270],
            ["K6", 53.2, 228],
            ["E17", 53.8, 117],
            ["Q4", 52.3, 81],
            ["M8", 51.8, 60],
        ],
    },
    {
        visits: 3000,
        moves: [
            ["D5", 54.6, 768],
            ["K6", 53.7, 869],
            ["Q4", 52.8, 209],
            ["E17", 53.0, 258],
            ["M8", 51.7, 134],
        ],
    },
];

const COLUMNS = "ABCDEFGHJKLMNOPQRST";
const SVG = "http://www.w3.org/2000/svg";

const board = document.getElementById("board");
const slider = document.getElementById("visits");
const verdict = document.getElementById("verdict");
const rows = document.getElementById("moves");

/** "D4" -> SVG coordinates, with A19 at (1, 1). */
function toXY(point) {
    return [COLUMNS.indexOf(point[0]) + 1, 20 - Number(point.slice(1))];
}

function draw(parent, tag, attributes, text) {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
}

function drawPosition() {
    let lines = "";
    for (let i = 1; i <= 19; i++) lines += `M${i} 1V19M1 ${i}H19`;
    draw(board, "path", { class: "grid", d: lines });
    for (const cx of [4, 10, 16]) {
        for (const cy of [4, 10, 16]) {
            draw(board, "circle", { class: "star", cx, cy, r: 0.11 });
        }
    }

    for (let i = 1; i <= 19; i++) {
        const label = { class: "coordinate" };
        draw(board, "text", { ...label, x: i, y: 19.8 }, COLUMNS[i - 1]);
        draw(board, "text", { ...label, x: 0.38, y: 20.18 - i }, i);
    }

    // No stone is captured in these moves, so each one can simply be drawn.
    const moves = GAME.split(" ");
    for (const move of moves) {
        const [cx, cy] = toXY(move.slice(1));
        const color = move[0] === "B" ? "black" : "white";
        draw(board, "circle", { class: color, cx, cy, r: 0.47 });
    }
    const [cx, cy] = toXY(moves.at(-1).slice(1));
    draw(board, "circle", { class: "last", cx, cy, r: 0.22 });
}

function show(index) {
    const { visits, moves } = STEPS[index];
    const best = moves[0][0];
    const count = visits.toLocaleString("en-US");

    verdict.textContent =
        visits === 0
            ? `On instinct alone, the AI plays ${best}`
            : `After ${count} visits, it plays ${best}`;
    slider.value = index;
    slider.setAttribute("aria-valuetext", `${count} visits, best move ${best}`);

    picks.replaceChildren();
    rows.replaceChildren();
    moves.forEach(([point, winRate, moveVisits], i) => {
        const [x, y] = toXY(point);
        const pick = draw(picks, "g", { class: i ? "pick" : "pick best" });
        draw(pick, "circle", { cx: x, cy: y, r: 0.46 });
        draw(pick, "text", { x, y: y + 0.21 }, i + 1);

        const row = rows.insertRow();
        const cells = [i + 1, point, `${winRate.toFixed(1)}%`];
        cells.push(visits === 0 ? "none" : moveVisits.toLocaleString("en-US"));
        for (const cell of cells) row.insertCell().textContent = cell;
    });
    // Keep the table's height when a short search has fewer candidates.
    while (rows.rows.length < 5) {
        const row = rows.insertRow();
        row.setAttribute("aria-hidden", "true");
        for (let i = 0; i < 4; i++) row.insertCell().textContent = "\u00a0";
    }
}

/** Play the search once on load, until the visitor takes over the slider. */
function playOnce(last) {
    let index = 0;
    const timer = setInterval(() => {
        show(++index);
        if (index === last) clearInterval(timer);
    }, 900);
    for (const event of ["pointerdown", "keydown", "input"]) {
        slider.addEventListener(event, () => clearInterval(timer), {
            once: true,
        });
    }
}

drawPosition();
const picks = draw(board, "g", {});

for (const { visits } of STEPS) {
    const label = document.createElement("span");
    label.textContent = visits < 1000 ? visits : `${visits / 1000}k`;
    document.getElementById("scale").append(label);
}
slider.addEventListener("input", () => show(Number(slider.value)));
document.getElementById("search").hidden = false;

const FINAL_STEP = 5;
if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    show(FINAL_STEP);
} else {
    show(0);
    playOnce(FINAL_STEP);
}

const copy = document.getElementById("copy");
if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(
                document.getElementById("commands").textContent
            );
            copy.textContent = "Copied";
        } catch {
            copy.textContent = "Couldn't copy. Select the text instead.";
        }
        setTimeout(() => (copy.textContent = "Copy commands"), 2000);
    });
}

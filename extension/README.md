# ChessForge Study Coach (Chrome Extension)

A Manifest V3 Chrome extension that connects **ChessForge's** pure-TypeScript chess engine and alpha-beta search to **Chess.com** study/analysis pages.

## What it does
- **Suggested Next Move:** Highlights the engine's best move with a green arrow and SAN notation.
- **What Might Hurt You:** Detects your opponent's strongest threat (red arrow) and undefended/hanging pieces (red square outline).
- **Good vs. Bad Moves:** Ranks candidate moves by centipawn loss (`best`, `good`, `mistake`, `blunder`).
- **Early Strategy Tips:** Gives beginner-friendly reminders about hanging pieces, king safety/castling, minor piece development, and center control.
- **Fair-Play Guard:** Automatically pauses suggestions during live human games on Chess.com so you only use it for Analysis, Game Review, and Puzzles.

## Build & Load in Chrome
From the `ChessForge` root directory:

```bash
npm install
npm run build:extension
```

Then in Chrome:
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select `/Users/admin/Projects/ChessForge/dist-extension`
4. Open a Chess.com **Analysis**, **Puzzles**, or finished **Game** page and click the **ChessForge Study Coach** extension icon to open the Side Panel.

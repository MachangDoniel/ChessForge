# ChessForge

A polished, gamified chess-variant playground: **Classic**, **Amazon** (Queen+Knight), **Archbishop** (Bishop+Knight) and **Chancellor** (Rook+Knight) chess, playable against six AI personalities or pass-and-play, with chess clocks, XP and ranks, mastery stars and achievements.

## Quick start
```bash
npm install
npm run dev        # http://localhost:5173
```

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run check` | Typecheck, lint (including layer-boundary rules) and all unit tests |
| `npm test` | Vitest: perft (classic + Fairy-Stockfish-verified variants), rules, clock, AI, progression |
| `npm run e2e` | Playwright end-to-end tests (desktop and mobile viewports; uses the locally installed Google Chrome) |

## Project layout
- `src/engine`: pure, data-driven chess engine (slider / leaper / compound movement, no per-piece code)
- `src/variants`: immutable variant definitions (rules, setup, instructions)
- `src/ai`: alpha-beta search running in a Web Worker, with 6 difficulty levels
- `src/clock`: monotonic, drift-free chess clock
- `src/progression`: XP, ranks, mastery stars, achievements (pure)
- `src/state`: session controller (game + clock + AI), settings and profile stores
- `src/ui`: React components (board, panels, screens)
- `tools/fsf-perft.py`: dev-only generator for variant perft fixtures (needs `pip install pyffish`)

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Keyboard
Arrow keys + Enter on the focused board to move · ←/→ to review moves · `F` to flip · `Ctrl/⌘+Z` to undo.

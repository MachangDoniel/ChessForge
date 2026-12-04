# ChessForge — Roadmap

> **Status (2026-12-04):** M0–M5.5 implemented. M6 is partly done: responsive layout, keyboard play, reduced-motion and persistence/resume are in. Still open: AI-vs-AI balance self-play and on-device FPS profiling.

- **M0 Docs + scaffold**: ARCHITECTURE.md, ROADMAP.md, Vite + React + TS (strict), ESLint (with layer import rules), Prettier, Vitest, Playwright, CI script `npm run check` (typecheck + lint + test).
- **M1 Generic engine + Classic**: movement model, compile, movegen, attacks, rules, FEN/SAN, Game with undo/redo. **Exit:** perft matches known values (startpos d1–5, Kiwipete d1–4, plus standard edge-case positions for en passant, castling and promotion).
- **M2 Variants**: Amazon, Archbishop and Chancellor as data only, with no engine changes. **Exit:** variant perft matches reference counts produced offline by Fairy-Stockfish (a dev-only script under `tools/`, never shipped). Hand-checked tests for hybrid checks, pins, mates and promotion choices.
- **M3 Board UI + local two-player**: GameScreen, board interaction, animations, promotion, flip, coordinates, move list, controls, captured pieces, sounds.
- **M4 Clock**: pure clock with a fake time source in tests, wired with pause, resume, timeout and undo restore.
- **M5 AI**: worker search, eval, difficulty levels, new-game dialog (variant, side, level, time control), draw-offer handling.
- **M5.5 Gamification**: profile + avatar, XP/ranks, mastery stars, achievements, streaks/stats, reward screen, onboarding, game-feel effects (see ARCHITECTURE.md › Gamified experience).
- **M6 Polish**: VariantInfo with generated diagrams, responsive tuning, a11y (keyboard square navigation, aria labels, reduced-motion), persistence and resume, a performance pass (60 FPS drag on a mid-range phone), balance playtesting via AI-vs-AI self-play across modes.
- **Post-MVP** (documented only): more curated modes, then a piece editor (it already fits `PieceDefinition`), then custom armies and starting positions, then variable board sizes (`geometry` is already parameterised), then online play.


- **M7 (2026-12-04)**: new layout and piece set, Pro with RevenueCat and ads (demo mode until real keys),
  piece editor, setup editor, share links, online play (Cloudflare Worker + Durable Objects), GitHub Pages deploy.

## Definition of done (verification)
- `npm run check`: typecheck, lint (including the layer-boundary rule) and Vitest.
- **Perft suite**: Classic against published counts. Variants against Fairy-Stockfish-generated fixtures committed in `tests/fixtures/perft/*.json`.
- **Rules tests**: checkmate, stalemate, repetition, 50-move, insufficient material, timeout-vs-insufficient-material, hybrid-specific checks (for example, an Archbishop giving check through its knight component), and per-variant promotion lists.
- **Clock tests** with an injected fake `now()`: increment, switching, pause and resume, exact timeout, no drift over thousands of simulated ticks, and undo restoring times.
- **AI tests**: finds mate-in-1/2 in each variant, never returns an illegal move (fuzz over random positions), honors cancellation and the time budget.
- **Playwright e2e** (desktop and mobile viewports): start each mode against the AI and locally, tap-move and drag-move, promotion dialog, undo/redo, flip, resign, draw offer, timeout with a short clock, and refresh-resume.
- **Manual**: `npm run dev`, play each variant in Chrome. Check frame rate during drag with the DevTools Performance panel (target 60 FPS, no long tasks while the AI thinks, because the search is in the worker).

## Explicitly excluded from MVP
Visual movement editor · arbitrary piece creation · custom armies · starting-position editor · variable board sizes · marketplace · online multiplayer · user-uploaded movement logic.

Since M7, piece creation (from move blocks), custom armies, the starting-position editor and online play exist.
Still excluded: variable board sizes, a marketplace, user-uploaded movement logic, accounts and ratings.

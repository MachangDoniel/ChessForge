# ChessForge

Chess variants with hybrid pieces: **Classic**, **Amazon** (Queen+Knight), **Archbishop** (Bishop+Knight) and **Chancellor** (Rook+Knight). Play six AI personalities, pass-and-play, or online. With chess clocks, XP and ranks, mastery stars and achievements.

**Play it:** https://machangdoniel.github.io/ChessForge/

**ChessForge Pro** adds every board and piece style, a piece editor (build pieces from slides, steps and jumps), a setup editor (your own armies, promotions and rules), and sharing your games as a link or playing them online. It also removes ads.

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
| `npm test` | Vitest: perft, rules, clock, AI, progression, custom pieces, online rooms, purchases |
| `npm run e2e` | Playwright end-to-end tests (desktop and mobile; uses the installed Google Chrome) |

## Keys: demo now, real later
Everything runs in **demo mode** until real keys are set. Put them in `.env.local` for local builds (see `.env.example`), and as **repository variables** for the live site (GitHub → Settings → Secrets and variables → Actions → Variables). Then re-run the "Deploy to GitHub Pages" workflow.

| Variable | What | Demo behaviour |
|---|---|---|
| `VITE_RC_WEB_KEY` | RevenueCat Web Billing public key (`rcb_…`). Products go in the `default` offering, attached to the entitlement `chessforge_pro`. | "Unlock Pro (demo)" unlocks Pro in that browser, no payment |
| `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_HOME`, `VITE_ADSENSE_SLOT_GAMEOVER` | Google AdSense publisher id (`ca-pub-…`) and ad unit ids. AdMob only works in Android/iOS apps, so the website uses AdSense. | A labelled "demo ad" box |
| `VITE_SERVER_URL` | The multiplayer server, e.g. `https://chessforge-server.<account>.workers.dev` | The Online page says online play isn't set up |

## Online play server
`server/` is a Cloudflare Worker (one Durable Object per game room). It uses the same engine as the site, so every move is checked on the server.
```bash
cd server && npm install
npx wrangler dev          # local server on http://127.0.0.1:8787
npx wrangler deploy       # needs `npx wrangler login` once
```
Allowed sites are in `server/wrangler.jsonc` (`ALLOWED_ORIGINS`). To run the two-player browser test against a local server: `E2E_SERVER_URL=http://127.0.0.1:8787 npx playwright test e2e/online.spec.ts`.

## Project layout
- `src/engine`: pure, data-driven chess engine (slider / leaper / compound movement, no per-piece code)
- `src/variants`: built-in variants, plus `custom.ts` (custom pieces and games, and checks for untrusted ones)
- `src/ai`: alpha-beta search running in a Web Worker, with 6 difficulty levels
- `src/clock`: monotonic, drift-free chess clock
- `src/progression`: XP, ranks, mastery stars, achievements (pure)
- `src/monetization`: RevenueCat (Pro) and ads, demo or live
- `src/net`: online protocol, the authoritative room logic (shared with `server/`) and the browser client
- `src/state`: session controller (game + clock + AI), settings, profile, custom games
- `src/ui`: React components (layout, board, panels, screens, editors)
- `server/`: Cloudflare Worker for online play
- `tools/fsf-perft.py`: dev-only generator for variant perft fixtures (needs `pip install pyffish`)

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Keyboard
Arrow keys + Enter on the focused board to move · ←/→ to review moves · `F` to flip · `Ctrl/⌘+Z` to undo. Right-click (or long-press) a piece to see how it moves.

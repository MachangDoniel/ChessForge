# ChessForge — Architecture

> Scope: chess-variant playground (Classic, Amazon, Archbishop, Chancellor), plus Pro customisation
> (custom pieces and setups) and online play since 2026-12-04. See ROADMAP.md for milestones.
> The "Product context" section below is the original MVP brief; the newer layers are described at the end.

## Product context
ChessForge is being re-scoped. It is no longer an unrestricted custom-piece creator. It becomes a **curated chess-variant playground** with four fixed modes: Classic, Amazon, Archbishop and Chancellor. Each mode has fixed rules, a fixed setup, in-app instructions, local two-player play and an AI opponent. The gameplay must feel like a polished, professional chess app (Chess.com is a UX reference only: no branding, assets or exact layout copied).

`/Users/donieltripura/RnD/ChessForge` is **empty**. No prior engine, docs or plans exist, so this is greenfield. "Continue using a generic movement engine" therefore means we build one now, data-driven (slider / leaper / compound) so that user-created pieces and variants can be added later without changing the engine.

**Decisions confirmed with the user**
- Stack: **Web: TypeScript + React** (Vite). The engine is pure TS, and the AI runs in a Web Worker.
- Setup: on the 8×8 board the hybrid **replaces the queen** (d1/d8) in its mode. Amazon replaces the queen too.
- AI: **own alpha-beta search** over the generic engine (casual to club strength). No Fairy-Stockfish in the shipped app.

Out of scope (keep the architecture ready, build none of it): piece editor, arbitrary pieces, custom armies, position editor, variable board sizes, marketplace, online multiplayer, uploaded logic.

---

## Architecture

### Layering (strict one-way dependencies)
```
variants (frozen data) ─┐
                        ▼
engine (pure TS, no DOM) ──► ai (Web Worker, uses engine)
        ▲                              ▲
clock (pure TS, injected time source)  │
        ▲                              │
state (Zustand game store / session controller)
        ▲
ui (React components: one GameScreen for all variants)
```
An ESLint `no-restricted-imports` rule enforces that `src/engine`, `src/variants` and `src/clock` never import React, DOM or UI code. The UI never computes moves. It only asks the engine for `legalMoves(from)`.

### Repo layout
```
src/
  engine/
    geometry.ts     BoardGeometry {files, ranks}; square indexing, algebraic names (8×8 only in MVP, but never hard-coded as 8 elsewhere)
    movement.ts     Movement types + helpers: slide(), leap(), compound(), standard vector sets
    pieces.ts       PieceDefinition type + the built-in piece catalog (deep-frozen)
    variant.ts      VariantDefinition type + validateVariant() + loadVariant() → CompiledVariant
    compile.ts      Precomputes per piece type, per square: leaper target lists and slider rays; reverse-attack tables
    position.ts     Mutable fast Position (Int8Array board, side, castling, ep, clocks, Zobrist key), make/unmake
    movegen.ts      Generic pseudo-legal generation from compiled tables; legality filtered by king safety
    attacks.ts      isSquareAttacked() via reverse lookups across all compiled piece types (handles hybrids generically)
    rules.ts        Game status: checkmate, stalemate, 50-move, threefold (Zobrist), insufficient material, timeout-vs-material
    notation.ts     FEN-like serialization (variant piece letters), SAN generation and parsing
    zobrist.ts      Seeded keys sized from the compiled variant
    game.ts         Game facade: immutable snapshots per ply, history, undo/redo cursor, result
  variants/
    classic.ts  amazon.ts  archbishop.ts  chancellor.ts  index.ts (registry, frozen)
  ai/
    search.ts   eval.ts   ordering.ts   tt.ts   difficulty.ts
    worker.ts   (Web Worker entry)   client.ts (promise API + cancel)
  clock/
    chessClock.ts   (pure, takes a `now()` function; uses performance.now() in the app)
  state/
    gameStore.ts    (Zustand: session, settings, view state)   sessionController.ts (move flow, AI turns, clock wiring)
    persistence.ts  (localStorage: settings + resumable in-progress game)
  audio/
    sounds.ts   (Web Audio playback of original or CC0 samples: move, capture, check, castle, promote, game end, low time)
  ui/
    screens/  HomeScreen (variant picker), NewGameDialog, GameScreen
    board/    Board, SquareLayer, HighlightLayer, PieceLayer, CoordinateLabels, DragGhost, PromotionDialog, useBoardInteraction
    panels/   PlayerPanel (avatar, name, clock, captured pieces, material diff), MoveList, GameControls, SettingsDrawer, GameOverModal, DrawOfferDialog
    variant/  VariantInfo (instructions + movement diagrams generated from piece definitions)
    pieces/   Original SVG piece set: K Q R B N P + Amazon, Archbishop, Chancellor
  styles/  tokens.css (theme variables), board themes
tests/ (Vitest unit and perft)   e2e/ (Playwright)
```

### Movement model (the generic engine core)
```ts
type Vector = readonly [df: number, dr: number];          // from White's POV; mirrored for Black
type MoveMode = 'move+capture' | 'move-only' | 'capture-only';
type MoveComponent =
  | { kind: 'leap';  vectors: readonly Vector[]; mode?: MoveMode }
  | { kind: 'slide'; vectors: readonly Vector[]; maxRange?: number; mode?: MoveMode };
type Movement = readonly MoveComponent[];                   // compound = several components

interface PieceDefinition {
  id: string; name: string; letter: string;                 // 'A' archbishop, 'C' chancellor, 'M' amazon
  movement: Movement;
  value: number;                                            // centipawns, used by AI eval and material display
  traits: { royal?: true; castler?: 'king' | 'rook'; pawn?: { doubleStepRanks: number[]; enPassant: true; promotionRank: 'last' } };
  description: string;
}
```
- Built-ins are **composed, not reimplemented**. For example `AMAZON.movement = compound(QUEEN.movement, KNIGHT.movement)`, `ARCHBISHOP = compound(BISHOP, KNIGHT)` and `CHANCELLOR = compound(ROOK, KNIGHT)`.
- The pawn is ordinary data: `leap [0,1] move-only` plus `leap [±1,1] capture-only`. Double step, en passant and promotion are **traits** handled by generic rule hooks, not by piece-specific branches.
- Castling comes from the `castler` traits plus the variant's castling config (king/rook squares). It works unchanged in all four modes.
- The whole catalog and every variant go through `deepFreeze()` at module load. `validateVariant()` checks for exactly one royal per side, legal letters, a parseable setup and promotion targets that exist.

### Variant definitions (immutable config)
```ts
interface VariantDefinition {
  id; name; tagline; geometry: {files: 8, ranks: 8};
  pieces: PieceId[];                // army roster
  startFen: string;                 // uses piece letters
  promotion: PieceId[];             // choices offered in the promotion dialog
  rules: { castling: true; enPassant: true; fiftyMove: true; repetition: 3 };
  instructions: InstructionBlock[]; // short intro, new-piece rules, tips
  featuredPiece?: PieceId;          // highlighted in VariantInfo
}
```
| Mode | Start (White back rank) | Promotion options |
|---|---|---|
| Classic | `RNBQKBNR` | Q R B N |
| Amazon | `RNBMKBNR` | M R B N |
| Archbishop | `RNBAKBNR` | A R B N |
| Chancellor | `RNBCKBNR` | C R B N |

Both sides get the same setup, so every mode is symmetric. On balance: Amazon games are much sharper (the Amazon alone can force mate). Archbishop (~7 pawns) is slightly weaker than a queen (~9). Chancellor (~8.5) is about equal. Instructions call this out, and AI piece values come from each definition's `value`.

### Engine performance
- Mailbox `Int8Array` with precompiled per-square target and ray tables. In-place make/unmake for search, with an undo stack.
- Attack detection is generic. For each compiled piece type, look outward from the king square along that type's reversed leaps and rays. Pawn capture vectors are reversed per side. Hybrids need no special code.
- The UI-facing `Game` stores an immutable snapshot per ply (FEN plus metadata). Search uses the mutable `Position`.

### AI (Web Worker)
- Negamax alpha-beta with iterative deepening, aspiration windows, quiescence (captures and promotions), Zobrist transposition table, MVV-LVA plus killer and history move ordering, and check extension.
- Evaluation is generic, so it works for any piece. It combines:
  - material, from `value`
  - **auto-generated piece-square tables**, derived from each piece's precompiled mobility per square, so new pieces get positional sense for free
  - pawn structure, king safety (attackers near the king) and a mobility bonus.
- Difficulty levels 1–6 set three things: max depth or time budget, an eval noise / softmax-over-top-moves temperature, and a blunder probability. Level 1 is a beginner and level 6 a full-strength search within the time budget. The time budget is also capped by the AI's own clock.
- `client.ts` exposes `think(snapshot, level, clockInfo) → Promise<Move>` with cancel, used on undo, restart or resign. Results with a stale position hash are ignored.
- Draw-offer response: the AI accepts if its eval is at or below −150 cp, or if the position is a dead draw.

### Chess clock (monotonic, no drift)
- State: `remaining[side]` (ms), `running: side | null`, `turnStartedAt` (from the injected `now()`), plus `increment` and `flagged`.
- Displayed time = `remaining[active] − (now() − turnStartedAt)`. The display runs on a rAF loop, but **nothing is decremented per tick**.
- `press(side)`: fold elapsed time into `remaining`, add the increment, then switch sides. `pause()` folds and stops. `resume()` sets a new `turnStartedAt`.
- Timeout detection: a `setTimeout` is scheduled for the exact expiry, plus a check on every rAF tick and on every move attempt (a move after the flag fell is rejected). On timeout the game ends. If the side that still has time lacks mating material, the result is a draw.
- Pausing is allowed in local and AI games. Games auto-pause on `visibilitychange` (tab hidden) and resume manually. Time controls: presets (1+0, 3+2, 5+0, 10+0, 15+10, 30+0) plus custom minutes and increment, or no clock.
- A clock snapshot is stored per ply so undo and redo restore the clock times exactly.

### Gameplay screen (one set of reusable components for all modes)
- Layout: opponent `PlayerPanel` (avatar, name or "AI Level n", clock, captured pieces, material +n) above the **Board**, then the player `PlayerPanel` below it. On desktop, a side panel holds `MoveList` and `GameControls`. On mobile, the board is full-width, panels stack, and controls sit in a bottom bar.
- Board layers:
  1. squares
  2. highlights: last move, selected piece, legal-move dots and capture rings, check glow on the king, premove-free
  3. pieces, absolutely positioned with `transform: translate()` for GPU compositing
  4. coordinates.
- Interaction (`useBoardInteraction`) uses Pointer Events with pointer capture, so one code path handles mouse and touch:
  - **tap-select then tap-target**
  - **drag and drop**: the dragged piece follows the pointer through a ref and rAF with no React re-render per move, and snaps back if illegal.
- Animations use the FLIP pattern with the Web Animations API, about 150–200 ms and configurable. Captures fade and scale out. Castling animates both pieces. The dragged piece skips the move animation.
- The `PromotionDialog` takes its choices from `variant.promotion`, so it shows the Amazon in Amazon mode and so on.
- Flip board (manual, plus automatic in local two-player as an option), coordinate labels toggle, legal-move hints toggle.
- `MoveList`: SAN in move pairs using variant letters. Clicking a ply shows that position read-only, and "back to live" returns.
- `GameControls`: Restart, Undo, Redo, Offer Draw, Resign, Sound toggle, Flip, Settings.
  - Undo/redo is available in local games. Against the AI, undo takes back to the player's last turn (2 plies) and cancels any pending AI search.
  - Draw offer: in local games the other player gets an accept/decline dialog. Against the AI it uses the rule above.
- `GameOverModal`: result, reason (checkmate, stalemate, timeout, resignation, agreement, repetition, 50-move, material), and Rematch / New game / Review.
- `VariantInfo`: instructions plus **movement diagrams rendered from `PieceDefinition.movement`** via engine-computed targets on an empty board, so the docs can't drift from the rules. It is shown before the first game of a mode and reachable from settings.
- Visual identity: original theme (colors, typography, piece SVGs, sounds). No Chess.com assets or branding. Hybrid glyphs are original compositions, such as a queen silhouette with a knight crest.

### State flow
`sessionController` owns the authoritative `Game`, `ChessClock` and AI client.

1. The UI dispatches `tryMove(from, to, promo?)`.
2. The controller validates against `engine.legalMoves`, applies the move, presses the clock and plays a sound.
3. It updates the Zustand store (immutable view state: snapshot, highlights, captured pieces, status).
4. If it is now the AI's turn, it calls `ai.think`.

Game-state transitions follow a small explicit state machine: `setup → playing ⇄ paused → over`, with `reviewing` as a view overlay. An illegal transition is a no-op that logs a warning in development.

Settings and the in-progress game are persisted to localStorage, so a refresh resumes the game, paused.

---


## Extension points (post-MVP)
- **New piece**: add a `PieceDefinition` (movement composed from `slide`/`leap`/`compound`). No engine change.
- **New variant**: add a `VariantDefinition` + register it in `src/variants/index.ts`. `validateVariant()` guards it.
- **User-created pieces/variants**: the editor will emit the same data types, validated by the same functions; nothing in the engine knows which pieces are "built-in".
- **Board sizes**: `BoardGeometry` is threaded through compile/movegen/notation; MVP only instantiates 8×8.
- **Online play**: `sessionController` is the single mutation point; a network transport would replace local move input.

## Gamified experience (added 2026-12-04 per product direction: "user friendly, gamified, game-like UI/UX")
Gamification is a **pure presentation + progression layer**. It never changes rules, piece movement or AI behaviour.

- **Game-style home screen**: animated variant "cards" with featured-piece art, difficulty badge (Familiar / Moderate / Wild), mastery stars, and a big "Play" CTA. One tap → quick-start vs AI with last-used settings.
- **Player profile**: name + avatar picker (original emoji/illustrated avatars), rank title, XP bar.
- **XP & ranks** (`src/progression/`, pure TS): XP for finishing games, more for wins, scaled by AI level; bonus for first win in a variant. Ranks: Pawn → Squire → Knight → Bishop → Rook → Archon → Sovereign.
- **Per-variant mastery**: 3 stars per variant (win vs AI L2 / L4 / L6).
- **Achievements**: e.g. "First Blood" (first capture win), "Amazon Tamer", "Promotion Party", "Comeback Kid" (win after being down ≥ 5 pawns), "Speed Demon" (win a 3+2 game), "Hybrid Master" (win every variant). Toast + badge shelf.
- **Win streaks** and a stats panel (W/D/L per variant).
- **Game-feel juice**: post-game reward screen (XP count-up, level-up burst, unlocked badges, confetti on win), check pulse, capture particle burst, smooth hover/press states, haptics (`navigator.vibrate`) on mobile, sound design for every event. All motion respects `prefers-reduced-motion`.
- **Onboarding**: first launch walks through a 3-step intro; every variant shows its "new piece" card with an animated movement demo before the first game.
- Persistence: `localStorage` (`progression.ts`), versioned schema.


---

## Added 2026-12-04: layout, Pro, custom games, online play

### Layout and look
- `src/ui/layout/NavRail.tsx`: left rail on wide screens, bottom tab bar on phones (hidden during a game on phones).
  Screens: Play (home), Online, Create, plus Trophies / Settings / Pro panels (`useUi().panel`).
- Board themes and piece sets are one registry, `src/ui/themes.tsx`; `BoardThemeStyles` turns it into
  `.theme-<id>` CSS classes. Themes and sets flagged `pro` need ChessForge Pro and fall back to the defaults
  when Pro is not active.
- Pieces (`src/ui/pieces/PieceSvg.tsx`) are original SVGs. Hybrids are merged silhouettes (knight + crown,
  knight + mitre, knight + tower). Custom pieces use a built-in shape plus a letter badge (`PieceIcon`).
- In a game, the side panel has a Pieces tab (`src/ui/variant/PieceGuide.tsx`), and right-click / long-press on
  a piece opens its move diagram.

### Monetization (`src/monetization/`)
- `config.ts` reads Vite env vars: `VITE_RC_WEB_KEY`, `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_*`.
  Missing or `demo_` values mean demo mode.
- `purchases.ts`: RevenueCat Web Billing (`@revenuecat/purchases-js`, loaded lazily) with entitlement
  `chessforge_pro` and the `default` offering. In demo mode a "purchase" sets a local flag and charges nothing.
- `AdSlot.tsx`: Google AdSense on home and game over (never on the board), a labelled demo box without
  a real id, nothing for Pro. AdMob is for Android/iOS apps only; it would plug in here if the game is wrapped as an app.

### Custom pieces and variants (`src/variants/custom.ts`, pure)
- A custom piece is built from move blocks that map one-to-one onto engine `slide` / `leap` components;
  `estimateValue` gives it a material value from mobility, `describeBlocks` a plain-language description.
- `VariantDefinition.customPieces` lets a variant carry its own pieces (`resolvePiece` looks there first),
  so a custom game is self-contained: it is stored in localStorage (`src/state/custom.ts`), sent to the AI
  worker with each request (`ThinkRequest.customVariant`), encoded in share links (`#/g/<base64url>`), and
  sent to the multiplayer server.
- `parseCustomVariant` is the gate for anything untrusted: strict shapes and ranges, then `validateVariant`,
  then start-position checks (one king each, no king in check, no pawns on the first/last rank). Errors are
  worded for players.

### Online play
- `src/net/protocol.ts`: message types shared by the site and the server.
- `src/net/room.ts`: the authoritative room as a pure state machine (seats, moves checked with the engine,
  clocks with increment and flag-fall, resign, draw offers, rematch with colours swapped, chat). Time is passed
  in, so `tests/room.test.ts` drives it directly.
- `server/` (Cloudflare Worker): `POST /rooms`, `GET /rooms/:code`, `GET /rooms/:code/ws`, `POST /quick`.
  One Durable Object per room (`GameRoom`: WebSocket hibernation API, state in DO storage, an alarm for
  flag-fall and for deleting idle rooms after 24 h) and one `MatchQueue` per mode + time control.
  Only origins in `ALLOWED_ORIGINS` may create rooms or open sockets; room creation is rate limited per IP.
- Client: `src/net/online.ts` (zustand store, WebSocket with reconnect backoff, resumes the room after a
  refresh) and `src/ui/screens/{OnlineLobby,OnlineGameScreen}.tsx`. Invite links are `#/play/<CODE>`.
- Identity is a random guest id per browser (`src/state/identity.ts`), also used as the RevenueCat app user id.

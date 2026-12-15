import type { ExtensionMessage } from './types';

const OVERLAY_ID = 'chessforge-overlay';
let lastFen = '';
let lastOverlay: Extract<ExtensionMessage, { type: 'OVERLAY_UPDATE' }> | null = null;

const PIECE_MAP: Record<string, string> = {
  wp: 'P',
  wn: 'N',
  wb: 'B',
  wr: 'R',
  wq: 'Q',
  wk: 'K',
  bp: 'p',
  bn: 'n',
  bb: 'b',
  br: 'r',
  bq: 'q',
  bk: 'k',
};

function getBoardElement(): HTMLElement | null {
  return document.querySelector('wc-chess-board') ?? document.querySelector('.board');
}

function isLiveHumanGame(): boolean {
  const path = window.location.pathname;
  if (
    path.startsWith('/analysis') ||
    path.startsWith('/puzzles') ||
    path.startsWith('/play/computer')
  ) {
    return false;
  }
  const hasGameOver = Boolean(
    document.querySelector('.game-over-modal-container, .game-over-header-component, [data-cy="game-over-modal"]'),
  );
  if (hasGameOver) return false;
  const hasActiveResign = Boolean(
    document.querySelector('[data-cy="resign-button"], .resign-button-component'),
  );
  return path.startsWith('/game/live') && hasActiveResign;
}

function detectSideToMove(): 'w' | 'b' {
  const selected = document.querySelector('.move-list [data-ply].selected, [data-node].selected');
  if (selected) {
    const plyAttr = selected.getAttribute('data-ply') ?? selected.getAttribute('data-node');
    const ply = Number(plyAttr);
    if (!Number.isNaN(ply) && ply > 0) {
      return ply % 2 === 0 ? 'w' : 'b';
    }
  }

  const plies = document.querySelectorAll('.move-list [data-ply], wc-simple-move-list [data-node]');
  if (plies.length > 0) {
    return plies.length % 2 === 0 ? 'w' : 'b';
  }

  return 'w';
}

function readBoardFen(): { fen: string; flipped: boolean } | null {
  const board = getBoardElement();
  if (!board) return null;

  const grid: string[][] = Array.from({ length: 8 }, () => Array(8).fill(''));
  const pieces = board.querySelectorAll('.piece');
  if (pieces.length === 0) return null;

  for (const el of pieces) {
    let fenChar = '';
    let file = -1;
    let rank = -1;

    for (const cls of el.classList) {
      if (PIECE_MAP[cls]) fenChar = PIECE_MAP[cls];
      const sqMatch = /^square-(\d)(\d)$/.exec(cls);
      if (sqMatch) {
        file = Number(sqMatch[1]) - 1;
        rank = Number(sqMatch[2]) - 1;
      }
    }

    if (fenChar && file >= 0 && file < 8 && rank >= 0 && rank < 8) {
      grid[rank][file] = fenChar;
    }
  }

  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const ch = grid[r][f];
      if (!ch) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += ch;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }

  // Infer castling rights conservatively from king/rook starting squares.
  let castling = '';
  if (grid[0][4] === 'K') {
    if (grid[0][7] === 'R') castling += 'K';
    if (grid[0][0] === 'R') castling += 'Q';
  }
  if (grid[7][4] === 'k') {
    if (grid[7][7] === 'r') castling += 'k';
    if (grid[7][0] === 'r') castling += 'q';
  }
  if (!castling) castling = '-';

  const side = detectSideToMove();
  const flipped = board.classList.contains('flipped');
  return {
    fen: `${rows.join('/')} ${side} ${castling} - 0 1`,
    flipped,
  };
}

function squareToCenter(sq: string, flipped: boolean): { x: number; y: number } {
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]) - 1;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function renderOverlay(msg: Extract<ExtensionMessage, { type: 'OVERLAY_UPDATE' }>): void {
  lastOverlay = msg;
  const board = getBoardElement();
  if (!board) return;

  let svg = board.querySelector<SVGSVGElement>(`#${OVERLAY_ID}`);
  if (!msg.showArrows) {
    svg?.remove();
    return;
  }

  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = OVERLAY_ID;
    svg.setAttribute('viewBox', '0 0 800 800');
    svg.style.position = 'absolute';
    svg.style.inset = '0';
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.pointerEvents = 'none';
    svg.style.zIndex = '50';
    board.appendChild(svg);
  }

  const flipped = board.classList.contains('flipped');
  const parts: string[] = [
    `<defs>
      <marker id="cf-arrow-best" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
        <path d="M0,0 L4,2 L0,4 Z" fill="#22c55e" />
      </marker>
      <marker id="cf-arrow-threat" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
        <path d="M0,0 L4,2 L0,4 Z" fill="#ef4444" />
      </marker>
    </defs>`,
  ];

  for (const sq of msg.hangingSquares) {
    const file = sq.charCodeAt(0) - 97;
    const rank = Number(sq[1]) - 1;
    const col = flipped ? 7 - file : file;
    const row = flipped ? rank : 7 - rank;
    parts.push(
      `<rect x="${col * 100 + 4}" y="${row * 100 + 4}" width="92" height="92" fill="rgba(239,68,68,0.18)" stroke="#ef4444" stroke-width="4" rx="6" />`,
    );
  }

  if (msg.threatFrom && msg.threatTo) {
    const a = squareToCenter(msg.threatFrom, flipped);
    const b = squareToCenter(msg.threatTo, flipped);
    parts.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#ef4444" stroke-width="14" stroke-linecap="round" opacity="0.72" marker-end="url(#cf-arrow-threat)" />`,
    );
  }

  if (msg.bestFrom && msg.bestTo) {
    const a = squareToCenter(msg.bestFrom, flipped);
    const b = squareToCenter(msg.bestTo, flipped);
    parts.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#22c55e" stroke-width="16" stroke-linecap="round" opacity="0.85" marker-end="url(#cf-arrow-best)" />`,
    );
  }

  svg.innerHTML = parts.join('');
}

function pushBoardState(force = false): void {
  const state = readBoardFen();
  if (!state) return;
  if (!force && state.fen === lastFen) return;
  lastFen = state.fen;

  const msg: ExtensionMessage = {
    type: 'BOARD_STATE',
    fen: state.fen,
    url: window.location.href,
    isLiveHumanGame: isLiveHumanGame(),
    flipped: state.flipped,
  };
  void chrome.runtime.sendMessage(msg).catch(() => {});
  if (lastOverlay) renderOverlay(lastOverlay);
}

chrome.runtime.onMessage.addListener((raw) => {
  const msg = raw as ExtensionMessage;
  if (msg.type === 'OVERLAY_UPDATE') {
    renderOverlay(msg);
  } else if (msg.type === 'REQUEST_BOARD_STATE') {
    pushBoardState(true);
  }
});

let timer: number | null = null;
const observer = new MutationObserver(() => {
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => pushBoardState(false), 180);
});

function init(): void {
  observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  window.setInterval(() => pushBoardState(false), 1200);
  pushBoardState(true);
}

init();

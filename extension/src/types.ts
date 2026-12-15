export interface MoveCandidate {
  uci: string;
  san: string;
  from: string;
  to: string;
  /** Score in centipawns from the side-to-move's perspective. */
  score: number;
  /** Centipawn loss compared to the best move (>= 0). */
  cpLoss: number;
  grade: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
}

export interface ThreatInfo {
  /** Opponent's strongest immediate threat if we pass or after our move. */
  uci: string;
  san: string;
  from: string;
  to: string;
  summary: string;
}

export interface HangingPiece {
  square: string;
  pieceName: string;
  valueCp: number;
}

export interface StrategyAnalysis {
  fen: string;
  sideToMove: 'w' | 'b';
  evalLabel: string;
  /** Centipawns from White's perspective (+ = White better, - = Black better). */
  whiteCp: number;
  bestMove: MoveCandidate;
  goodMoves: MoveCandidate[];
  badMoves: MoveCandidate[];
  threat: ThreatInfo | null;
  hangingOurs: HangingPiece[];
  hangingTheirs: HangingPiece[];
  tips: string[];
  depth: number;
  nodes: number;
}

export type ExtensionMessage =
  | {
      type: 'BOARD_STATE';
      fen: string;
      url: string;
      isLiveHumanGame: boolean;
      flipped: boolean;
    }
  | {
      type: 'OVERLAY_UPDATE';
      bestFrom: string | null;
      bestTo: string | null;
      threatFrom: string | null;
      threatTo: string | null;
      hangingSquares: string[];
      showArrows: boolean;
    }
  | {
      type: 'REQUEST_BOARD_STATE';
    };

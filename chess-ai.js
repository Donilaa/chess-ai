/**
 * Chess AI Engine using Negamax with Alpha-Beta Pruning,
 * Quiescence Search, MVV-LVA Move Ordering, and Piece-Square Tables.
 */

import {
  WHITE,
  BLACK,
  PAWN,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  ChessEngine
} from './chess-engine.js';

const PIECE_VALUES = {
  [PAWN]: 100,
  [KNIGHT]: 320,
  [BISHOP]: 330,
  [ROOK]: 500,
  [QUEEN]: 900,
  [KING]: 20000
};

// Piece-Square Tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
const PST = {
  [PAWN]: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5,  5, 10, 25, 25, 10,  5,  5],
    [0,  0,  0, 20, 20,  0,  0,  0],
    [5, -5,-10,  0,  0,-10, -5,  5],
    [5, 10, 10,-20,-20, 10, 10,  5],
    [0,  0,  0,  0,  0,  0,  0,  0]
  ],
  [KNIGHT]: [
    [-50,-40,-30,-30,-30,-30,-40,-50],
    [-40,-20,  0,  0,  0,  0,-20,-40],
    [-30,  0, 10, 15, 15, 10,  0,-30],
    [-30,  5, 15, 20, 20, 15,  5,-30],
    [-30,  0, 15, 20, 20, 15,  0,-30],
    [-30,  5, 10, 15, 15, 10,  5,-30],
    [-40,-20,  0,  5,  5,  0,-20,-40],
    [-50,-40,-30,-30,-30,-30,-40,-50]
  ],
  [BISHOP]: [
    [-20,-10,-10,-10,-10,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5, 10, 10,  5,  0,-10],
    [-10,  5,  5, 10, 10,  5,  5,-10],
    [-10,  0, 10, 10, 10, 10,  0,-10],
    [-10, 10, 10, 10, 10, 10, 10,-10],
    [-10,  5,  0,  0,  0,  0,  5,-10],
    [-20,-10,-10,-10,-10,-10,-10,-20]
  ],
  [ROOK]: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [5, 10, 10, 10, 10, 10, 10,  5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [0,  0,  0,  5,  5,  0,  0,  0]
  ],
  [QUEEN]: [
    [-20,-10,-10, -5, -5,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5,  5,  5,  5,  0,-10],
    [-5,   0,  5,  5,  5,  5,  0, -5],
    [0,    0,  5,  5,  5,  5,  0, -5],
    [-10,  5,  5,  5,  5,  5,  0,-10],
    [-10,  0,  5,  0,  0,  0,  0,-10],
    [-20,-10,-10, -5, -5,-10,-10,-20]
  ],
  [KING]: [
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-20,-30,-30,-40,-40,-30,-30,-20],
    [-10,-20,-20,-20,-20,-20,-20,-10],
    [20,  20,  0,  0,  0,  0, 20, 20],
    [20,  30, 10,  0,  0, 10, 30, 20]
  ]
};

const MATE_SCORE = 100000;

export function evaluateBoard(engine) {
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = engine.board[r][c];
      if (!piece) continue;

      const pstRow = piece.color === WHITE ? r : 7 - r;
      const value = PIECE_VALUES[piece.type] + PST[piece.type][pstRow][c];

      if (piece.color === WHITE) {
        score += value;
      } else {
        score -= value;
      }
    }
  }

  return engine.turn === WHITE ? score : -score;
}

function scoreMoveForOrdering(engine, move) {
  let score = 0;
  if (move.captured) {
    const attacker = engine.board[move.fromR][move.fromC];
    const victimVal = PIECE_VALUES[move.captured.type] || 100;
    const attackerVal = PIECE_VALUES[attacker.type] || 100;
    score += 10000 + victimVal * 10 - attackerVal;
  }
  if (move.promotion) {
    score += 9000 + PIECE_VALUES[move.promotion];
  }
  if (move.isCastle) {
    score += 300;
  }
  return score;
}

function orderMoves(engine, moves) {
  const arr = moves.map(m => ({
    move: m,
    score: scoreMoveForOrdering(engine, m),
    tie: Math.random()
  }));
  arr.sort((a, b) => (b.score - a.score) || (a.tie - b.tie));
  return arr.map(item => item.move);
}

function quiescence(engine, alpha, beta, qDepth = 0) {
  const standPat = evaluateBoard(engine);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth >= 4) return alpha;

  const captures = orderMoves(
    engine,
    engine.getLegalMoves().filter(m => m.captured || m.promotion)
  );

  for (const move of captures) {
    const undo = engine._applyRawMove(move);
    const score = -quiescence(engine, -beta, -alpha, qDepth + 1);
    engine._undoRawMove(undo);

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;

function negamax(engine, depth, alpha, beta, ply, tt = null, deadline = Infinity) {
  if (deadline !== Infinity && (ply & 1) === 0 && Date.now() > deadline) {
    throw new Error('SEARCH_TIMEOUT');
  }

  const posKey = engine.getPositionKey();
  if (ply > 0 && (engine.positionCounts.get(posKey) || 0) >= 2) {
    return 0;
  }

  const origAlpha = alpha;
  let ttBestMoveKey = null;

  if (tt) {
    const entry = tt.get(posKey);
    if (entry) {
      ttBestMoveKey = entry.bestKey;
      if (entry.depth >= depth) {
        if (entry.flag === TT_EXACT) return entry.score;
        if (entry.flag === TT_LOWER) alpha = Math.max(alpha, entry.score);
        else if (entry.flag === TT_UPPER) beta = Math.min(beta, entry.score);
        if (alpha >= beta) return entry.score;
      }
    }
  }

  if (depth === 0) {
    return quiescence(engine, alpha, beta, 0);
  }

  const legalMoves = engine.getLegalMoves();
  if (legalMoves.length === 0) {
    if (engine.isInCheck(engine.turn)) {
      return -MATE_SCORE + ply;
    }
    return 0;
  }

  if (engine.halfmoveClock >= 100) {
    return 0;
  }

  const ordered = orderMoves(engine, legalMoves);
  if (ttBestMoveKey) {
    const idx = ordered.findIndex(
      m => `${m.fromR},${m.fromC},${m.toR},${m.toC},${m.promotion || ''}` === ttBestMoveKey
    );
    if (idx > 0) {
      const [best] = ordered.splice(idx, 1);
      ordered.unshift(best);
    }
  }

  let bestScore = -Infinity;
  let bestMove = ordered[0];

  for (const move of ordered) {
    const undo = engine._applyRawMove(move);
    const score = -negamax(engine, depth - 1, -beta, -alpha, ply + 1, tt, deadline);
    engine._undoRawMove(undo);

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      break;
    }
  }

  if (tt && tt.size < 100000) {
    let flag = TT_EXACT;
    if (bestScore <= origAlpha) flag = TT_UPPER;
    else if (bestScore >= beta) flag = TT_LOWER;
    const bestKey = bestMove
      ? `${bestMove.fromR},${bestMove.fromC},${bestMove.toR},${bestMove.toC},${bestMove.promotion || ''}`
      : null;
    tt.set(posKey, { depth, score: bestScore, flag, bestKey });
  }

  return bestScore;
}

export function chooseBestMove(fen, difficulty = 'medium') {
  const engine = new ChessEngine(fen);
  const legalMoves = engine.getLegalMoves();
  if (legalMoves.length === 0) return null;

  if (difficulty === 'master') {
    const tt = new Map();
    const deadline = Date.now() + 1200;
    let bestMoveOverall = orderMoves(engine, legalMoves)[0];

    for (let depth = 1; depth <= 5; depth++) {
      try {
        const ordered = orderMoves(engine, legalMoves);
        // Put previous iteration's best move first
        const prevIdx = ordered.findIndex(
          m =>
            m.fromR === bestMoveOverall.fromR &&
            m.fromC === bestMoveOverall.fromC &&
            m.toR === bestMoveOverall.toR &&
            m.toC === bestMoveOverall.toC &&
            (m.promotion || null) === (bestMoveOverall.promotion || null)
        );
        if (prevIdx > 0) {
          const [prev] = ordered.splice(prevIdx, 1);
          ordered.unshift(prev);
        }

        let iterBest = ordered[0];
        let alpha = -Infinity;
        for (const move of ordered) {
          if (Date.now() > deadline && depth > 2) throw new Error('SEARCH_TIMEOUT');
          const undo = engine._applyRawMove(move);
          const score = -negamax(engine, depth - 1, -Infinity, -alpha, 1, tt, deadline);
          engine._undoRawMove(undo);
          if (score > alpha) {
            alpha = score;
            iterBest = move;
          }
        }
        bestMoveOverall = iterBest;
        if (alpha >= MATE_SCORE - 100) break; // Found forced mate
      } catch (err) {
        if (err.message === 'SEARCH_TIMEOUT') break;
        throw err;
      }
    }
    return bestMoveOverall;
  }

  const depthMap = {
    easy: 1,
    medium: 2,
    hard: 3
  };
  const depth = depthMap[difficulty] ?? 2;
  const tt = depth >= 3 ? new Map() : null;

  const ordered = orderMoves(engine, legalMoves);

  // Easy mode: evaluate all root moves without pruning so we can pick among top candidates
  if (difficulty === 'easy') {
    const scoredMoves = ordered.map((move) => {
      const undo = engine._applyRawMove(move);
      const score = -negamax(engine, depth - 1, -Infinity, Infinity, 1, null);
      engine._undoRawMove(undo);
      return { move, score };
    });
    scoredMoves.sort((a, b) => b.score - a.score);
    const bestScore = scoredMoves[0].score;
    const candidates = scoredMoves.filter(m => bestScore - m.score <= 120);
    return candidates[Math.floor(Math.random() * candidates.length)].move;
  }

  let bestMove = ordered[0];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const move of ordered) {
    const undo = engine._applyRawMove(move);
    const score = -negamax(engine, depth - 1, -beta, -alpha, 1, tt);
    engine._undoRawMove(undo);

    if (score > alpha) {
      alpha = score;
      bestMove = move;
    }
  }

  return bestMove;
}

/**
 * Evaluate a FEN position from White's perspective using Negamax + Quiescence.
 * Returns { scoreCp, mateIn } where mateIn > 0 means White mates, mateIn < 0 means Black mates.
 */
export function evaluatePosition(fen, depth = 2) {
  const engine = new ChessEngine(fen);
  const status = engine.getGameStatus();
  if (status.over) {
    if (status.reason === 'checkmate') {
      return { scoreCp: status.winner === WHITE ? MATE_SCORE : -MATE_SCORE, mateIn: status.winner === WHITE ? 0 : -0 };
    }
    return { scoreCp: 0, mateIn: null };
  }

  const rawScore = negamax(engine, depth, -Infinity, Infinity, 0);
  const whiteScore = engine.turn === WHITE ? rawScore : -rawScore;

  if (Math.abs(whiteScore) >= MATE_SCORE - 100) {
    const plies = MATE_SCORE - Math.abs(whiteScore);
    const movesToMate = Math.max(1, Math.ceil(plies / 2));
    return {
      scoreCp: whiteScore,
      mateIn: whiteScore > 0 ? movesToMate : -movesToMate
    };
  }

  return { scoreCp: whiteScore, mateIn: null };
}

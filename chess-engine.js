/**
 * FIDE-accurate Chess Engine (ES Module, browser & Node.js compatible)
 * Supports all standard rules: castling, en passant, promotion, pins, checks,
 * checkmate, stalemate, insufficient material, threefold repetition, 50-move rule,
 * FEN parsing/serialization, and SAN move notation.
 */

export const WHITE = 'w';
export const BLACK = 'b';

export const PAWN = 'p';
export const KNIGHT = 'n';
export const BISHOP = 'b';
export const ROOK = 'r';
export const QUEEN = 'q';
export const KING = 'k';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const RANKS = '87654321';

const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1]
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];
const KING_OFFSETS = QUEEN_DIRS;

export function oppositeColor(color) {
  return color === WHITE ? BLACK : WHITE;
}

export function squareToCoords(sq) {
  const file = FILES.indexOf(sq[0]);
  const rank = RANKS.indexOf(sq[1]);
  if (file === -1 || rank === -1) return null;
  return { r: rank, c: file };
}

export function coordsToSquare(r, c) {
  if (r < 0 || r > 7 || c < 0 || c > 7) return null;
  return FILES[c] + RANKS[r];
}

function cloneBoard(board) {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

export class ChessEngine {
  constructor(fen = INITIAL_FEN) {
    this.loadFEN(fen);
  }

  loadFEN(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error(`Invalid FEN: ${fen}`);
    }

    const [placement, turn, castling, ep, halfmove = '0', fullmove = '1'] = parts;
    const rows = placement.split('/');
    if (rows.length !== 8) {
      throw new Error(`Invalid FEN placement: ${placement}`);
    }

    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          c += parseInt(ch, 10);
        } else {
          const color = ch === ch.toUpperCase() ? WHITE : BLACK;
          const type = ch.toLowerCase();
          if (!'pnbrqk'.includes(type) || c > 7) {
            throw new Error(`Invalid FEN character: ${ch}`);
          }
          board[r][c] = { type, color };
          c++;
        }
      }
      if (c !== 8) {
        throw new Error(`Invalid FEN row length at rank ${8 - r}`);
      }
    }

    this.board = board;
    this.turn = turn === BLACK ? BLACK : WHITE;
    this.castling = {
      K: castling.includes('K'),
      Q: castling.includes('Q'),
      k: castling.includes('k'),
      q: castling.includes('q')
    };
    this.enPassant = ep === '-' ? null : squareToCoords(ep);
    this.halfmoveClock = parseInt(halfmove, 10) || 0;
    this.fullmoveNumber = parseInt(fullmove, 10) || 1;
    this.history = [];
    this.positionCounts = new Map();
    this._recordPosition();
  }

  getPositionKey() {
    let key = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            key += empty;
            empty = 0;
          }
          key += p.color === WHITE ? p.type.toUpperCase() : p.type;
        }
      }
      if (empty > 0) key += empty;
      if (r < 7) key += '/';
    }
    const cStr =
      (this.castling.K ? 'K' : '') +
      (this.castling.Q ? 'Q' : '') +
      (this.castling.k ? 'k' : '') +
      (this.castling.q ? 'q' : '') || '-';
    const epStr = this.enPassant ? coordsToSquare(this.enPassant.r, this.enPassant.c) : '-';
    return `${key} ${this.turn} ${cStr} ${epStr}`;
  }

  toFEN() {
    return `${this.getPositionKey()} ${this.halfmoveClock} ${this.fullmoveNumber}`;
  }

  _recordPosition() {
    const key = this.getPositionKey();
    this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
    return key;
  }

  findKing(color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.color === color && p.type === KING) {
          return { r, c };
        }
      }
    }
    return null;
  }

  isSquareAttacked(r, c, byColor) {
    // Pawn attacks
    const pawnDir = byColor === WHITE ? 1 : -1; // enemy pawn sits at r + pawnDir
    const pr = r + pawnDir;
    if (pr >= 0 && pr < 8) {
      for (const dc of [-1, 1]) {
        const pc = c + dc;
        if (pc >= 0 && pc < 8) {
          const p = this.board[pr][pc];
          if (p && p.color === byColor && p.type === PAWN) return true;
        }
      }
    }

    // Knight attacks
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = this.board[nr][nc];
        if (p && p.color === byColor && p.type === KNIGHT) return true;
      }
    }

    // King attacks
    for (const [dr, dc] of KING_OFFSETS) {
      const kr = r + dr;
      const kc = c + dc;
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
        const p = this.board[kr][kc];
        if (p && p.color === byColor && p.type === KING) return true;
      }
    }

    // Bishop / Queen diagonal attacks
    for (const [dr, dc] of BISHOP_DIRS) {
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = this.board[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === BISHOP || p.type === QUEEN)) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // Rook / Queen orthogonal attacks
    for (const [dr, dc] of ROOK_DIRS) {
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = this.board[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === ROOK || p.type === QUEEN)) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  isInCheck(color = this.turn) {
    const king = this.findKing(color);
    if (!king) return false;
    return this.isSquareAttacked(king.r, king.c, oppositeColor(color));
  }

  _generatePseudoMoves(color = this.turn) {
    const moves = [];
    const enemy = oppositeColor(color);

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = this.board[r][c];
        if (!piece || piece.color !== color) continue;

        if (piece.type === PAWN) {
          const dir = color === WHITE ? -1 : 1;
          const startRank = color === WHITE ? 6 : 1;
          const promoRank = color === WHITE ? 0 : 7;

          // Single push
          const r1 = r + dir;
          if (r1 >= 0 && r1 < 8 && !this.board[r1][c]) {
            if (r1 === promoRank) {
              for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                moves.push({ fromR: r, fromC: c, toR: r1, toC: c, promotion: promo });
              }
            } else {
              moves.push({ fromR: r, fromC: c, toR: r1, toC: c });
              // Double push
              const r2 = r + dir * 2;
              if (r === startRank && !this.board[r2][c]) {
                moves.push({ fromR: r, fromC: c, toR: r2, toC: c, isDoublePush: true });
              }
            }
          }

          // Captures & En Passant
          for (const dc of [-1, 1]) {
            const nc = c + dc;
            if (nc < 0 || nc > 7 || r1 < 0 || r1 > 7) continue;
            const target = this.board[r1][nc];
            if (target && target.color === enemy) {
              if (r1 === promoRank) {
                for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                  moves.push({
                    fromR: r, fromC: c, toR: r1, toC: nc,
                    captured: target, promotion: promo
                  });
                }
              } else {
                moves.push({ fromR: r, fromC: c, toR: r1, toC: nc, captured: target });
              }
            } else if (
              this.enPassant &&
              this.enPassant.r === r1 &&
              this.enPassant.c === nc
            ) {
              moves.push({
                fromR: r, fromC: c, toR: r1, toC: nc,
                isEnPassant: true,
                captured: this.board[r][nc]
              });
            }
          }
        } else if (piece.type === KNIGHT) {
          for (const [dr, dc] of KNIGHT_OFFSETS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const target = this.board[nr][nc];
            if (!target || target.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, captured: target || null });
            }
          }
        } else if (piece.type === BISHOP || piece.type === ROOK || piece.type === QUEEN) {
          const dirs =
            piece.type === BISHOP ? BISHOP_DIRS :
            piece.type === ROOK ? ROOK_DIRS : QUEEN_DIRS;
          for (const [dr, dc] of dirs) {
            let nr = r + dr;
            let nc = c + dc;
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const target = this.board[nr][nc];
              if (!target) {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
              } else {
                if (target.color === enemy) {
                  moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, captured: target });
                }
                break;
              }
              nr += dr;
              nc += dc;
            }
          }
        } else if (piece.type === KING) {
          for (const [dr, dc] of KING_OFFSETS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const target = this.board[nr][nc];
            if (!target || target.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, captured: target || null });
            }
          }

          // Castling
          const homeRank = color === WHITE ? 7 : 0;
          if (r === homeRank && c === 4 && !this.isSquareAttacked(homeRank, 4, enemy)) {
            const kingSideRight = color === WHITE ? this.castling.K : this.castling.k;
            const queenSideRight = color === WHITE ? this.castling.Q : this.castling.q;

            if (
              kingSideRight &&
              !this.board[homeRank][5] &&
              !this.board[homeRank][6] &&
              this.board[homeRank][7]?.type === ROOK &&
              this.board[homeRank][7]?.color === color &&
              !this.isSquareAttacked(homeRank, 5, enemy) &&
              !this.isSquareAttacked(homeRank, 6, enemy)
            ) {
              moves.push({ fromR: homeRank, fromC: 4, toR: homeRank, toC: 6, isCastle: 'K' });
            }

            if (
              queenSideRight &&
              !this.board[homeRank][3] &&
              !this.board[homeRank][2] &&
              !this.board[homeRank][1] &&
              this.board[homeRank][0]?.type === ROOK &&
              this.board[homeRank][0]?.color === color &&
              !this.isSquareAttacked(homeRank, 3, enemy) &&
              !this.isSquareAttacked(homeRank, 2, enemy)
            ) {
              moves.push({ fromR: homeRank, fromC: 4, toR: homeRank, toC: 2, isCastle: 'Q' });
            }
          }
        }
      }
    }

    return moves;
  }

  getLegalMoves(fromSquare = null) {
    const color = this.turn;
    const pseudo = this._generatePseudoMoves(color);
    const legal = [];

    for (const move of pseudo) {
      if (fromSquare) {
        const sq = coordsToSquare(move.fromR, move.fromC);
        if (sq !== fromSquare) continue;
      }

      const undoInfo = this._applyRawMove(move);
      const inCheck = this.isInCheck(color);
      this._undoRawMove(undoInfo);

      if (!inCheck) {
        legal.push(move);
      }
    }

    return legal;
  }

  _applyRawMove(move) {
    const piece = this.board[move.fromR][move.fromC];
    const captured = move.isEnPassant
      ? this.board[move.fromR][move.toC]
      : this.board[move.toR][move.toC];

    const undoInfo = {
      move,
      piece: { ...piece },
      captured: captured ? { ...captured } : null,
      castling: { ...this.castling },
      enPassant: this.enPassant ? { ...this.enPassant } : null,
      halfmoveClock: this.halfmoveClock,
      fullmoveNumber: this.fullmoveNumber,
      turn: this.turn
    };

    // Move piece
    this.board[move.fromR][move.fromC] = null;
    this.board[move.toR][move.toC] = move.promotion
      ? { type: move.promotion, color: piece.color }
      : piece;

    // En passant capture
    if (move.isEnPassant) {
      this.board[move.fromR][move.toC] = null;
    }

    // Castling rook move
    if (move.isCastle === 'K') {
      this.board[move.fromR][5] = this.board[move.fromR][7];
      this.board[move.fromR][7] = null;
    } else if (move.isCastle === 'Q') {
      this.board[move.fromR][3] = this.board[move.fromR][0];
      this.board[move.fromR][0] = null;
    }

    // Update castling rights
    if (piece.type === KING) {
      if (piece.color === WHITE) {
        this.castling.K = false;
        this.castling.Q = false;
      } else {
        this.castling.k = false;
        this.castling.q = false;
      }
    }
    if (piece.type === ROOK) {
      if (move.fromR === 7 && move.fromC === 0) this.castling.Q = false;
      if (move.fromR === 7 && move.fromC === 7) this.castling.K = false;
      if (move.fromR === 0 && move.fromC === 0) this.castling.q = false;
      if (move.fromR === 0 && move.fromC === 7) this.castling.k = false;
    }
    if (captured && captured.type === ROOK) {
      if (move.toR === 7 && move.toC === 0) this.castling.Q = false;
      if (move.toR === 7 && move.toC === 7) this.castling.K = false;
      if (move.toR === 0 && move.toC === 0) this.castling.q = false;
      if (move.toR === 0 && move.toC === 7) this.castling.k = false;
    }

    // En passant target
    if (move.isDoublePush) {
      this.enPassant = { r: (move.fromR + move.toR) / 2, c: move.fromC };
    } else {
      this.enPassant = null;
    }

    // Halfmove clock & fullmove number
    if (piece.type === PAWN || captured) {
      this.halfmoveClock = 0;
    } else {
      this.halfmoveClock++;
    }

    if (this.turn === BLACK) {
      this.fullmoveNumber++;
    }

    this.turn = oppositeColor(this.turn);
    return undoInfo;
  }

  _undoRawMove(undoInfo) {
    const { move, piece, captured, castling, enPassant, halfmoveClock, fullmoveNumber, turn } = undoInfo;

    this.turn = turn;
    this.castling = castling;
    this.enPassant = enPassant;
    this.halfmoveClock = halfmoveClock;
    this.fullmoveNumber = fullmoveNumber;

    this.board[move.fromR][move.fromC] = piece;
    if (move.isEnPassant) {
      this.board[move.toR][move.toC] = null;
      this.board[move.fromR][move.toC] = captured;
    } else {
      this.board[move.toR][move.toC] = captured;
    }

    if (move.isCastle === 'K') {
      this.board[move.fromR][7] = this.board[move.fromR][5];
      this.board[move.fromR][5] = null;
    } else if (move.isCastle === 'Q') {
      this.board[move.fromR][0] = this.board[move.fromR][3];
      this.board[move.fromR][3] = null;
    }
  }

  _computeSAN(move, allLegalMoves) {
    if (move.isCastle === 'K') return 'O-O';
    if (move.isCastle === 'Q') return 'O-O-O';

    const piece = this.board[move.fromR][move.fromC];
    const toSq = coordsToSquare(move.toR, move.toC);
    const isCapture = Boolean(move.captured || move.isEnPassant);

    let san = '';
    if (piece.type === PAWN) {
      if (isCapture) {
        san += FILES[move.fromC] + 'x';
      }
      san += toSq;
      if (move.promotion) {
        san += '=' + move.promotion.toUpperCase();
      }
    } else {
      san += piece.type.toUpperCase();

      // Disambiguation
      const sameTypeMoves = allLegalMoves.filter(m => {
        const p = this.board[m.fromR][m.fromC];
        return (
          p &&
          p.type === piece.type &&
          m.toR === move.toR &&
          m.toC === move.toC &&
          (m.fromR !== move.fromR || m.fromC !== move.fromC)
        );
      });

      if (sameTypeMoves.length > 0) {
        const sameFile = sameTypeMoves.some(m => m.fromC === move.fromC);
        const sameRank = sameTypeMoves.some(m => m.fromR === move.fromR);
        if (!sameFile) {
          san += FILES[move.fromC];
        } else if (!sameRank) {
          san += RANKS[move.fromR];
        } else {
          san += FILES[move.fromC] + RANKS[move.fromR];
        }
      }

      if (isCapture) san += 'x';
      san += toSq;
    }

    return san;
  }

  makeMove(move) {
    const legalMoves = this.getLegalMoves();
    const matched = legalMoves.find(
      m =>
        m.fromR === move.fromR &&
        m.fromC === move.fromC &&
        m.toR === move.toR &&
        m.toC === move.toC &&
        (m.promotion || null) === (move.promotion || null)
    );

    if (!matched) return null;

    let san = this._computeSAN(matched, legalMoves);
    const undoInfo = this._applyRawMove(matched);
    const posKey = this._recordPosition();

    const inCheck = this.isInCheck(this.turn);
    const nextLegal = this.getLegalMoves();
    if (inCheck) {
      san += nextLegal.length === 0 ? '#' : '+';
    }

    const record = {
      ...undoInfo,
      san,
      posKey,
      from: coordsToSquare(matched.fromR, matched.fromC),
      to: coordsToSquare(matched.toR, matched.toC)
    };
    this.history.push(record);
    return record;
  }

  undoMove() {
    if (this.history.length === 0) return null;
    const record = this.history.pop();
    const count = this.positionCounts.get(record.posKey) || 1;
    if (count <= 1) {
      this.positionCounts.delete(record.posKey);
    } else {
      this.positionCounts.set(record.posKey, count - 1);
    }
    this._undoRawMove(record);
    return record;
  }

  isInsufficientMaterial() {
    const pieces = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.type !== KING) {
          pieces.push({ ...p, r, c });
        }
      }
    }

    if (pieces.length === 0) return true;
    if (pieces.length === 1) {
      return pieces[0].type === KNIGHT || pieces[0].type === BISHOP;
    }
    if (pieces.length === 2) {
      if (pieces[0].type === BISHOP && pieces[1].type === BISHOP) {
        const sqColor0 = (pieces[0].r + pieces[0].c) % 2;
        const sqColor1 = (pieces[1].r + pieces[1].c) % 2;
        return sqColor0 === sqColor1;
      }
    }
    return false;
  }

  getGameStatus() {
    const legalMoves = this.getLegalMoves();
    const inCheck = this.isInCheck(this.turn);

    if (legalMoves.length === 0) {
      if (inCheck) {
        return {
          over: true,
          result: this.turn === WHITE ? '0-1' : '1-0',
          winner: oppositeColor(this.turn),
          reason: 'checkmate'
        };
      }
      return { over: true, result: '1/2-1/2', winner: null, reason: 'stalemate' };
    }

    if (this.halfmoveClock >= 100) {
      return { over: true, result: '1/2-1/2', winner: null, reason: 'fifty-move' };
    }

    const posKey = this.getPositionKey();
    if ((this.positionCounts.get(posKey) || 0) >= 3) {
      return { over: true, result: '1/2-1/2', winner: null, reason: 'repetition' };
    }

    if (this.isInsufficientMaterial()) {
      return { over: true, result: '1/2-1/2', winner: null, reason: 'insufficient' };
    }

    return { over: false, inCheck, turn: this.turn };
  }

  clone() {
    const copy = new ChessEngine(this.toFEN());
    copy.positionCounts = new Map(this.positionCounts);
    return copy;
  }

  findMoveBySAN(targetSan) {
    const cleanTarget = targetSan.replace(/[+#]$/, '');
    const legalMoves = this.getLegalMoves();
    for (const move of legalMoves) {
      const san = this._computeSAN(move, legalMoves).replace(/[+#]$/, '');
      if (san === cleanTarget) return move;
    }
    return null;
  }
}

import {
  ChessEngine,
  WHITE,
  BLACK,
  QUEEN,
  ROOK,
  BISHOP,
  KNIGHT,
  KING,
  coordsToSquare
} from './chess-engine.js';
import { chooseBestMove, evaluatePosition } from './chess-ai.js';
import { getPieceSVG } from './pieces.js';

const FILES = 'abcdefgh';
const RANKS = '87654321';
const PIECE_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

class ChessApp {
  constructor() {
    this.engine = new ChessEngine();
    this.mode = 'ai'; // 'ai' | 'local'
    this.difficulty = 'medium';
    this.humanColor = WHITE;
    this.flipped = false;
    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.pendingPromotion = null;
    this.soundEnabled = true;
    this.showEval = true;
    this.currentEval = { scoreCp: 0, mateIn: null };
    this.evalRequestId = 0;
    this.aiThinking = false;
    this.aiRequestId = 0;
    this.pendingAnimations = [];
    this._suppressNextAnim = false;

    this.worker = null;
    this._initWorker();
    this._bindElements();
    this._bindEvents();
    this.render();
    this._requestEval();
  }

  _initWorker() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker('./ai-worker.js', { type: 'module' });
        this.worker.addEventListener('message', (e) => {
          const { id, type = 'move', move, evaluation, error } = e.data;
          if (error) {
            console.error('AI worker error:', error);
            if (type === 'move' && id === this.aiRequestId) {
              this.aiThinking = false;
              this.render();
            }
            return;
          }

          if (type === 'eval') {
            if (id !== this.evalRequestId) return;
            if (evaluation) {
              this.currentEval = evaluation;
              this._renderEvalBar();
            }
            return;
          }

          if (id !== this.aiRequestId) return; // Stale response after new game/undo
          this.aiThinking = false;
          if (move) {
            this._executeMove(move);
          }
          this.render();
        });
        this.worker.addEventListener('error', () => {
          this.worker = null;
        });
      } catch {
        this.worker = null;
      }
    }
  }

  _bindElements() {
    this.boardEl = document.getElementById('chessboard');
    this.statusBanner = document.getElementById('status-banner');
    this.statusText = document.getElementById('status-text');
    this.aiThinkingEl = document.getElementById('ai-thinking');
    this.moveHistoryEl = document.getElementById('move-history');
    this.moveCountEl = document.getElementById('move-count');
    this.promoModal = document.getElementById('promotion-modal');
    this.promoChoices = document.getElementById('promotion-choices');

    this.topBar = document.getElementById('top-player-bar');
    this.bottomBar = document.getElementById('bottom-player-bar');
    this.topDot = document.getElementById('top-dot');
    this.bottomDot = document.getElementById('bottom-dot');
    this.topName = document.getElementById('top-name');
    this.bottomName = document.getElementById('bottom-name');
    this.topCaptured = document.getElementById('top-captured');
    this.bottomCaptured = document.getElementById('bottom-captured');

    this.selectMode = document.getElementById('select-mode');
    this.selectDifficulty = document.getElementById('select-difficulty');
    this.selectColor = document.getElementById('select-color');
    this.aiOptionsGroup = document.getElementById('ai-options-group');
    this.colorOptionsGroup = document.getElementById('color-options-group');

    this.btnNewGame = document.getElementById('btn-new-game');
    this.btnUndo = document.getElementById('btn-undo');
    this.btnUndoTop = document.getElementById('btn-undo-top');
    this.btnFlip = document.getElementById('btn-flip');
    this.btnSound = document.getElementById('btn-sound');
    this.btnEval = document.getElementById('btn-eval');
    this.boardArea = document.getElementById('board-area');
    this.evalBar = document.getElementById('eval-bar');
    this.evalFill = document.getElementById('eval-fill');
    this.evalLabel = document.getElementById('eval-label');
  }

  _bindEvents() {
    this.selectMode.addEventListener('change', () => {
      this.mode = this.selectMode.value;
      const isAI = this.mode === 'ai';
      this.aiOptionsGroup.classList.toggle('hidden', !isAI);
      this.colorOptionsGroup.classList.toggle('hidden', !isAI);
      this.newGame();
    });

    this.selectDifficulty.addEventListener('change', () => {
      this.difficulty = this.selectDifficulty.value;
    });

    this.selectColor.addEventListener('change', () => {
      this.humanColor = this.selectColor.value;
      this.flipped = this.humanColor === BLACK;
      this.newGame();
    });

    this.btnNewGame.addEventListener('click', () => this.newGame());
    this.btnUndo.addEventListener('click', () => this.undo());
    this.btnUndoTop.addEventListener('click', () => this.undo());
    this.btnFlip.addEventListener('click', () => {
      this.flipped = !this.flipped;
      this.render();
    });

    this.btnSound.addEventListener('click', () => {
      this.soundEnabled = !this.soundEnabled;
      this.btnSound.textContent = this.soundEnabled ? '🔊 Sonido' : '🔇 Silencio';
      if (this.soundEnabled) {
        this._unlockAudio();
        this._playSound('move');
      }
    });

    this.btnEval.addEventListener('click', () => this._toggleEvalBar());

    const unlock = () => this._unlockAudio();
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });

    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      if (e.key.toLowerCase() === 'f') {
        this.flipped = !this.flipped;
        this.render();
      } else if (e.key.toLowerCase() === 'z') {
        this.undo();
      } else if (e.key.toLowerCase() === 'e') {
        this._toggleEvalBar();
      }
    });
  }

  newGame() {
    this.aiRequestId++;
    this.aiThinking = false;
    this.engine = new ChessEngine();
    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.pendingPromotion = null;
    this.promoModal.classList.add('hidden');
    this.render();
    this._requestEval();
    this._maybeTriggerAI();
  }

  _canUndo() {
    if (this.pendingPromotion) return false;
    if (this.mode === 'ai' && this.humanColor === BLACK) {
      return this.engine.history.length >= 2;
    }
    return this.engine.history.length > 0;
  }

  undo() {
    if (!this._canUndo()) return;

    this.aiRequestId++;
    this.aiThinking = false;

    let lastUndone = null;
    if (this.mode === 'ai') {
      // Undo AI + human move, or just human move if AI hasn't moved yet
      if (this.engine.turn === this.humanColor && this.engine.history.length >= 2) {
        this.engine.undoMove();
        lastUndone = this.engine.undoMove();
      } else {
        lastUndone = this.engine.undoMove();
      }
    } else {
      lastUndone = this.engine.undoMove();
    }

    if (lastUndone) {
      const m = lastUndone.move;
      this.pendingAnimations = [{ fromR: m.toR, fromC: m.toC, toR: m.fromR, toC: m.fromC }];
    }

    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.render();
    this._requestEval();
    this._maybeTriggerAI();
  }

  _isHumanTurn() {
    if (this.mode === 'local') return true;
    return this.engine.turn === this.humanColor;
  }

  _maybeTriggerAI() {
    if (this.mode !== 'ai') return;
    if (this.engine.turn === this.humanColor) return;
    const status = this.engine.getGameStatus();
    if (status.over) return;

    this.aiThinking = true;
    this.render();

    const reqId = ++this.aiRequestId;
    const fen = this.engine.toFEN();

    if (this.worker) {
      this.worker.postMessage({ id: reqId, fen, difficulty: this.difficulty });
    } else {
      setTimeout(() => {
        if (reqId !== this.aiRequestId) return;
        const move = chooseBestMove(fen, this.difficulty);
        this.aiThinking = false;
        if (move) this._executeMove(move);
        this.render();
      }, 40);
    }
  }

  _getAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this._audioCtx) this._audioCtx = new AudioCtx();
    return this._audioCtx;
  }

  _unlockAudio() {
    try {
      const ctx = this._getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio errors
    }
  }

  _playWoodTap(ctx, startTime, pitchStart, pitchEnd, duration, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitchStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(pitchEnd, startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);

    // Subtle percussive transient for realistic wooden piece clack
    const bufferSize = Math.floor(ctx.sampleRate * 0.025);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, startTime);
    filter.Q.setValueAtTime(1.5, startTime);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.45, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.025);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(startTime);
  }

  async _playSound(type) {
    if (!this.soundEnabled) return;
    try {
      const ctx = this._getAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const now = ctx.currentTime;
      if (type === 'gameover') {
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.08;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.28, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.34);
        });
      } else if (type === 'check') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.22);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.42, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === 'capture') {
        this._playWoodTap(ctx, now, 320, 85, 0.11, 0.55);
      } else if (type === 'castle') {
        this._playWoodTap(ctx, now, 220, 80, 0.08, 0.42);
        this._playWoodTap(ctx, now + 0.09, 250, 90, 0.08, 0.42);
      } else if (type === 'promote') {
        this._playWoodTap(ctx, now, 360, 580, 0.14, 0.42);
      } else {
        this._playWoodTap(ctx, now, 240, 85, 0.085, 0.45);
      }
    } catch {
      // Ignore audio errors on restricted browsers
    }
  }

  _executeMove(move) {
    const record = this.engine.makeMove(move);
    if (!record) return false;

    this.selectedSquare = null;
    this.legalMovesFromSelected = [];

    if (!this._suppressNextAnim) {
      this.pendingAnimations = [
        { fromR: move.fromR, fromC: move.fromC, toR: move.toR, toC: move.toC }
      ];
      if (move.isCastle === 'K') {
        this.pendingAnimations.push({ fromR: move.fromR, fromC: 7, toR: move.fromR, toC: 5 });
      } else if (move.isCastle === 'Q') {
        this.pendingAnimations.push({ fromR: move.fromR, fromC: 0, toR: move.fromR, toC: 3 });
      }
    }
    this._suppressNextAnim = false;

    const status = this.engine.getGameStatus();
    if (status.over) {
      this._playSound('gameover');
    } else if (this.engine.isInCheck(this.engine.turn)) {
      this._playSound('check');
    } else if (move.promotion) {
      this._playSound('promote');
    } else if (move.isCastle) {
      this._playSound('castle');
    } else if (record.captured) {
      this._playSound('capture');
    } else {
      this._playSound('move');
    }

    this._requestEval();
    return true;
  }

  _handleSquareClick(r, c) {
    if (this.aiThinking || this.pendingPromotion) return;
    if (!this._isHumanTurn()) return;
    if (this.engine.getGameStatus().over) return;

    const sq = coordsToSquare(r, c);
    const clickedPiece = this.engine.board[r][c];

    // If a piece is already selected, check if clicked square is a legal destination
    if (this.selectedSquare) {
      const matchingMoves = this.legalMovesFromSelected.filter(
        m => m.toR === r && m.toC === c
      );

      if (matchingMoves.length > 0) {
        if (matchingMoves.length > 1 && matchingMoves[0].promotion) {
          this._openPromotionModal(matchingMoves);
          return;
        }
        if (this._executeMove(matchingMoves[0])) {
          this.render();
          this._maybeTriggerAI();
        }
        return;
      }
    }

    // Select own piece
    if (clickedPiece && clickedPiece.color === this.engine.turn) {
      if (this.selectedSquare === sq) {
        this.selectedSquare = null;
        this.legalMovesFromSelected = [];
      } else {
        this.selectedSquare = sq;
        this.legalMovesFromSelected = this.engine.getLegalMoves(sq);
      }
    } else {
      this.selectedSquare = null;
      this.legalMovesFromSelected = [];
    }

    this.render();
  }

  _openPromotionModal(moves) {
    this.pendingPromotion = moves;
    const color = this.engine.turn;
    this.promoChoices.innerHTML = '';

    for (const promoType of [QUEEN, ROOK, BISHOP, KNIGHT]) {
      const move = moves.find(m => m.promotion === promoType);
      if (!move) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.setAttribute('aria-label', promoType);
      btn.innerHTML = getPieceSVG(promoType, color);
      btn.addEventListener('click', () => {
        this.pendingPromotion = null;
        this.promoModal.classList.add('hidden');
        if (this._executeMove(move)) {
          this.render();
          this._maybeTriggerAI();
        }
      });
      this.promoChoices.appendChild(btn);
    }

    this.promoModal.classList.remove('hidden');
  }

  render() {
    this._renderBoard();
    this._renderPlayerBars();
    this._renderStatus();
    this._renderHistory();
    this._renderEvalBar();
    const undoDisabled = !this._canUndo();
    this.btnUndo.disabled = undoDisabled;
    this.btnUndoTop.disabled = undoDisabled;
  }

  _toggleEvalBar() {
    this.showEval = !this.showEval;
    this.evalBar.classList.toggle('hidden', !this.showEval);
    this.boardArea.classList.toggle('eval-hidden', !this.showEval);
    this.btnEval.setAttribute('aria-pressed', String(this.showEval));
    this.btnEval.classList.toggle('active', this.showEval);
    this.btnEval.textContent = this.showEval ? '📊 Eval' : '📊 Eval (Off)';
    if (this.showEval) {
      this._requestEval();
    }
  }

  _requestEval() {
    if (!this.showEval) return;
    const reqId = ++this.evalRequestId;
    const fen = this.engine.toFEN();

    if (this.worker) {
      this.worker.postMessage({ id: reqId, type: 'eval', fen, depth: 2 });
    } else {
      setTimeout(() => {
        if (reqId !== this.evalRequestId) return;
        this.currentEval = evaluatePosition(fen, 2);
        this._renderEvalBar();
      }, 10);
    }
  }

  _renderEvalBar() {
    if (!this.showEval) return;
    const { scoreCp, mateIn } = this.currentEval;

    let whitePct = 50;
    let label = '0.0';

    if (mateIn !== null) {
      whitePct = scoreCp >= 0 ? 100 : 0;
      if (mateIn === 0) {
        label = '#';
      } else {
        label = `M${Math.abs(mateIn)}`;
      }
    } else {
      const tanhLike = 2 / (1 + Math.exp(-0.0038 * scoreCp)) - 1;
      whitePct = Math.min(97, Math.max(3, 50 + 50 * tanhLike));
      const pawns = scoreCp / 100;
      if (Math.abs(pawns) < 0.05) {
        label = '0.0';
      } else {
        label = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
      }
    }

    this.evalFill.style.height = `${whitePct.toFixed(1)}%`;
    this.evalLabel.textContent = label;
    this.evalBar.classList.toggle('flipped', this.flipped);
    this.evalBar.classList.toggle('black-adv', scoreCp < 0);
    this.evalBar.setAttribute('aria-valuenow', (scoreCp / 100).toFixed(1));
  }

  _renderBoard() {
    const status = this.engine.getGameStatus();
    const lastMove = this.engine.history[this.engine.history.length - 1] || null;
    const checkKing = status.inCheck ? this.engine.findKing(this.engine.turn) : null;

    const legalTargets = new Map();
    for (const m of this.legalMovesFromSelected) {
      const key = `${m.toR},${m.toC}`;
      if (!legalTargets.has(key)) legalTargets.set(key, m);
    }

    this.boardEl.innerHTML = '';

    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = this.flipped ? 7 - vr : vr;
        const c = this.flipped ? 7 - vc : vc;
        const sq = coordsToSquare(r, c);
        const isLight = (r + c) % 2 === 0;

        const sqEl = document.createElement('div');
        sqEl.className = `square ${isLight ? 'light' : 'dark'}`;
        sqEl.dataset.square = sq;
        sqEl.setAttribute('role', 'gridcell');
        sqEl.setAttribute('aria-label', sq);

        if (this.selectedSquare === sq) {
          sqEl.classList.add('selected');
        } else if (
          lastMove &&
          ((lastMove.move.fromR === r && lastMove.move.fromC === c) ||
            (lastMove.move.toR === r && lastMove.move.toC === c))
        ) {
          sqEl.classList.add('last-move');
        }

        if (checkKing && checkKing.r === r && checkKing.c === c) {
          sqEl.classList.add('in-check');
        }

        const legalMove = legalTargets.get(`${r},${c}`);
        if (legalMove) {
          const hasPiece = Boolean(this.engine.board[r][c]) || legalMove.isEnPassant;
          sqEl.classList.add(hasPiece ? 'legal-capture' : 'legal-dot');
        }

        if (vc === 0) {
          const rankLabel = document.createElement('span');
          rankLabel.className = 'coord-rank';
          rankLabel.textContent = RANKS[r];
          sqEl.appendChild(rankLabel);
        }
        if (vr === 7) {
          const fileLabel = document.createElement('span');
          fileLabel.className = 'coord-file';
          fileLabel.textContent = FILES[c];
          sqEl.appendChild(fileLabel);
        }

        const piece = this.engine.board[r][c];
        if (piece) {
          const pieceEl = document.createElement('div');
          pieceEl.className = 'piece';
          pieceEl.innerHTML = getPieceSVG(piece.type, piece.color);

          const canDrag =
            !this.aiThinking &&
            !status.over &&
            this._isHumanTurn() &&
            piece.color === this.engine.turn;

          pieceEl.draggable = canDrag;
          if (canDrag) {
            pieceEl.addEventListener('dragstart', (e) => {
              this.selectedSquare = sq;
              this.legalMovesFromSelected = this.engine.getLegalMoves(sq);
              e.dataTransfer.setData('text/plain', sq);
            });
          }

          sqEl.appendChild(pieceEl);
        }

        sqEl.addEventListener('dragover', (e) => e.preventDefault());
        sqEl.addEventListener('drop', (e) => {
          e.preventDefault();
          if (this.selectedSquare) {
            this._suppressNextAnim = true;
            this._handleSquareClick(r, c);
            this._suppressNextAnim = false;
          }
        });
        sqEl.addEventListener('click', () => this._handleSquareClick(r, c));

        this.boardEl.appendChild(sqEl);
      }
    }

    this._runPendingAnimations();
  }

  _runPendingAnimations() {
    if (!this.pendingAnimations.length) return;
    const anims = this.pendingAnimations;
    this.pendingAnimations = [];

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const sqSize = this.boardEl.clientWidth / 8;
    if (!sqSize) return;

    for (const { fromR, fromC, toR, toC } of anims) {
      const targetSq = coordsToSquare(toR, toC);
      const pieceEl = this.boardEl.querySelector(`.square[data-square="${targetSq}"] .piece`);
      if (!pieceEl || typeof pieceEl.animate !== 'function') continue;

      const vFromC = this.flipped ? 7 - fromC : fromC;
      const vFromR = this.flipped ? 7 - fromR : fromR;
      const vToC = this.flipped ? 7 - toC : toC;
      const vToR = this.flipped ? 7 - toR : toR;

      const dx = (vFromC - vToC) * sqSize;
      const dy = (vFromR - vToR) * sqSize;

      pieceEl.style.zIndex = '10';
      const anim = pieceEl.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: 200,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)'
        }
      );
      anim.onfinish = () => {
        pieceEl.style.zIndex = '';
      };
    }
  }

  _renderPlayerBars() {
    const topColor = this.flipped ? WHITE : BLACK;
    const bottomColor = this.flipped ? BLACK : WHITE;

    const labelFor = (color) => {
      const colorName = color === WHITE ? 'Blancas' : 'Negras';
      if (this.mode === 'local') return colorName;
      return color === this.humanColor ? `${colorName} (Tú)` : `${colorName} (IA)`;
    };

    this.topDot.className = `player-dot ${topColor === WHITE ? 'white' : 'black'}`;
    this.bottomDot.className = `player-dot ${bottomColor === WHITE ? 'white' : 'black'}`;
    this.topName.textContent = labelFor(topColor);
    this.bottomName.textContent = labelFor(bottomColor);

    const isGameOver = this.engine.getGameStatus().over;
    this.topBar.classList.toggle('active-turn', !isGameOver && this.engine.turn === topColor);
    this.bottomBar.classList.toggle('active-turn', !isGameOver && this.engine.turn === bottomColor);

    const showAIThinking = this.aiThinking && this.mode === 'ai';
    this.aiThinkingEl.classList.toggle('hidden', !showAIThinking);

    // Captured pieces & material advantage
    const capturedByWhite = [];
    const capturedByBlack = [];
    for (const rec of this.engine.history) {
      if (rec.captured) {
        if (rec.turn === WHITE) capturedByWhite.push(rec.captured);
        else capturedByBlack.push(rec.captured);
      }
    }

    const whiteMat = capturedByWhite.reduce((sum, p) => sum + PIECE_POINTS[p.type], 0);
    const blackMat = capturedByBlack.reduce((sum, p) => sum + PIECE_POINTS[p.type], 0);

    const renderCaptured = (el, pieces, diff) => {
      el.innerHTML = '';
      for (const p of pieces) {
        const span = document.createElement('span');
        span.className = 'captured-mini';
        span.innerHTML = getPieceSVG(p.type, p.color);
        el.appendChild(span);
      }
      if (diff > 0) {
        const adv = document.createElement('span');
        adv.className = 'material-diff';
        adv.textContent = `+${diff}`;
        el.appendChild(adv);
      }
    };

    renderCaptured(
      this.topCaptured,
      topColor === WHITE ? capturedByWhite : capturedByBlack,
      topColor === WHITE ? whiteMat - blackMat : blackMat - whiteMat
    );
    renderCaptured(
      this.bottomCaptured,
      bottomColor === WHITE ? capturedByWhite : capturedByBlack,
      bottomColor === WHITE ? whiteMat - blackMat : blackMat - whiteMat
    );
  }

  _renderStatus() {
    const status = this.engine.getGameStatus();
    this.statusBanner.classList.remove('check', 'gameover');

    if (status.over) {
      this.statusBanner.classList.add('gameover');
      if (status.reason === 'checkmate') {
        const winner = status.winner === WHITE ? 'Blancas' : 'Negras';
        this.statusText.textContent = `¡Jaque Mate! Ganan las ${winner}`;
      } else if (status.reason === 'stalemate') {
        this.statusText.textContent = 'Tablas por ahogado';
      } else if (status.reason === 'repetition') {
        this.statusText.textContent = 'Tablas por triple repetición';
      } else if (status.reason === 'fifty-move') {
        this.statusText.textContent = 'Tablas por regla de 50 jugadas';
      } else if (status.reason === 'insufficient') {
        this.statusText.textContent = 'Tablas por material insuficiente';
      }
    } else {
      const turnLabel = status.turn === WHITE ? 'Blancas' : 'Negras';
      if (status.inCheck) {
        this.statusBanner.classList.add('check');
        this.statusText.textContent = `¡Jaque! Turno de las ${turnLabel}`;
      } else {
        this.statusText.textContent = `Turno de las ${turnLabel}`;
      }
    }
  }

  _renderHistory() {
    const history = this.engine.history;
    this.moveCountEl.textContent = String(history.length);

    if (history.length === 0) {
      this.moveHistoryEl.innerHTML = '<p class="empty-history">Haz tu primera jugada para comenzar.</p>';
      return;
    }

    this.moveHistoryEl.innerHTML = '';
    for (let i = 0; i < history.length; i += 2) {
      const moveNum = document.createElement('div');
      moveNum.className = 'move-num';
      moveNum.textContent = `${i / 2 + 1}.`;
      this.moveHistoryEl.appendChild(moveNum);

      const whiteMove = document.createElement('div');
      whiteMove.className = `move-cell${i === history.length - 1 ? ' latest' : ''}`;
      whiteMove.textContent = history[i].san;
      this.moveHistoryEl.appendChild(whiteMove);

      const blackMove = document.createElement('div');
      if (history[i + 1]) {
        blackMove.className = `move-cell${i + 1 === history.length - 1 ? ' latest' : ''}`;
        blackMove.textContent = history[i + 1].san;
      }
      this.moveHistoryEl.appendChild(blackMove);
    }

    this.moveHistoryEl.scrollTop = this.moveHistoryEl.scrollHeight;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chessApp = new ChessApp();
});

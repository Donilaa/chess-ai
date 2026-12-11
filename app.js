import {
  ChessEngine,
  WHITE,
  BLACK,
  QUEEN,
  ROOK,
  BISHOP,
  KNIGHT,
  coordsToSquare,
  squareToCoords,
  oppositeColor
} from './chess-engine.js';
import { chooseBestMove, evaluatePosition } from './chess-ai.js';
import { getPieceSVG } from './pieces.js';
import { detectOpeningName, pickBookMoveSAN } from './openings.js';

const FILES = 'abcdefgh';
const RANKS = '87654321';
const PIECE_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const THEME_STORAGE_KEY = 'chess_ai_board_theme';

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
    this.hintRequestId = 0;
    this.pendingAnimations = [];
    this._suppressNextAnim = false;

    // New features state
    this.premove = null;
    this.hintArrow = null;
    this.userArrows = [];
    this.userHighlights = new Set();
    this._rightDragStart = null;
    this.reviewPly = null; // null = live

    // Clocks state
    this.timeControl = 'none';
    this.clocks = { w: 0, b: 0 };
    this.incrementMs = 0;
    this.clockInterval = null;
    this.lastClockTick = null;
    this.timeoutWinner = null;

    this.worker = null;
    this._initWorker();
    this._bindElements();
    this._loadSavedTheme();
    this._bindEvents();
    this._resetClocks();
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

          if (type === 'hint') {
            if (id !== this.hintRequestId) return;
            if (move) {
              this.hintArrow = {
                fromR: move.fromR,
                fromC: move.fromC,
                toR: move.toR,
                toC: move.toC
              };
              this._renderArrows();
            }
            return;
          }

          if (id !== this.aiRequestId) return;
          this.aiThinking = false;
          if (move) {
            this._executeMove(move);
          }
          this.render();
          this._tryExecutePremove();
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
    this.arrowsSvg = document.getElementById('board-arrows');
    this.statusBanner = document.getElementById('status-banner');
    this.statusText = document.getElementById('status-text');
    this.aiThinkingEl = document.getElementById('ai-thinking');
    this.moveHistoryEl = document.getElementById('move-history');
    this.moveCountEl = document.getElementById('move-count');
    this.openingNameEl = document.getElementById('opening-name');
    this.reviewBanner = document.getElementById('review-banner');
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
    this.topClock = document.getElementById('top-clock');
    this.bottomClock = document.getElementById('bottom-clock');

    this.selectMode = document.getElementById('select-mode');
    this.selectDifficulty = document.getElementById('select-difficulty');
    this.selectColor = document.getElementById('select-color');
    this.selectTime = document.getElementById('select-time');
    this.selectTheme = document.getElementById('select-theme');
    this.aiOptionsGroup = document.getElementById('ai-options-group');
    this.colorOptionsGroup = document.getElementById('color-options-group');

    this.btnNewGame = document.getElementById('btn-new-game');
    this.btnUndo = document.getElementById('btn-undo');
    this.btnUndoTop = document.getElementById('btn-undo-top');
    this.btnHint = document.getElementById('btn-hint');
    this.btnFlip = document.getElementById('btn-flip');
    this.btnSound = document.getElementById('btn-sound');
    this.btnEval = document.getElementById('btn-eval');
    this.boardArea = document.getElementById('board-area');
    this.evalBar = document.getElementById('eval-bar');
    this.evalFill = document.getElementById('eval-fill');
    this.evalLabel = document.getElementById('eval-label');

    this.btnNavStart = document.getElementById('btn-nav-start');
    this.btnNavPrev = document.getElementById('btn-nav-prev');
    this.btnNavNext = document.getElementById('btn-nav-next');
    this.btnNavLive = document.getElementById('btn-nav-live');
    this.btnReturnLive = document.getElementById('btn-return-live');
  }

  _loadSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && ['slate', 'wood', 'emerald'].includes(saved)) {
        this.selectTheme.value = saved;
        this._applyTheme(saved);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  _applyTheme(theme) {
    if (theme === 'slate') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = theme;
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage restrictions
    }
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

    this.selectTime.addEventListener('change', () => {
      this.timeControl = this.selectTime.value;
      this.newGame();
    });

    this.selectTheme.addEventListener('change', () => {
      this._applyTheme(this.selectTheme.value);
    });

    this.btnNewGame.addEventListener('click', () => this.newGame());
    this.btnUndo.addEventListener('click', () => this.undo());
    this.btnUndoTop.addEventListener('click', () => this.undo());
    this.btnHint.addEventListener('click', () => this.requestHint());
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

    this.btnNavStart.addEventListener('click', () => this.setReviewPly(0));
    this.btnNavPrev.addEventListener('click', () => this._stepReview(-1));
    this.btnNavNext.addEventListener('click', () => this._stepReview(1));
    this.btnNavLive.addEventListener('click', () => this.setReviewPly(null));
    this.btnReturnLive.addEventListener('click', () => this.setReviewPly(null));

    // Right-click analysis arrows & highlights on board
    this.boardEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this.boardEl.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        const sqEl = e.target.closest('.square');
        if (sqEl) {
          this._rightDragStart = squareToCoords(sqEl.dataset.square);
        }
      }
    });
    this.boardEl.addEventListener('mouseup', (e) => {
      if (e.button === 2 && this._rightDragStart) {
        const sqEl = e.target.closest('.square');
        const start = this._rightDragStart;
        this._rightDragStart = null;
        if (!sqEl) return;
        const end = squareToCoords(sqEl.dataset.square);
        if (!end) return;

        if (start.r === end.r && start.c === end.c) {
          const key = `${end.r},${end.c}`;
          if (this.userHighlights.has(key)) {
            this.userHighlights.delete(key);
          } else {
            this.userHighlights.add(key);
          }
          this.render();
        } else {
          const idx = this.userArrows.findIndex(
            a => a.fromR === start.r && a.fromC === start.c && a.toR === end.r && a.toC === end.c
          );
          if (idx >= 0) {
            this.userArrows.splice(idx, 1);
          } else {
            this.userArrows.push({ fromR: start.r, fromC: start.c, toR: end.r, toC: end.c });
          }
          this._renderArrows();
        }
      }
    });

    const unlock = () => this._unlockAudio();
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });

    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      const key = e.key.toLowerCase();
      if (key === 'f') {
        this.flipped = !this.flipped;
        this.render();
      } else if (key === 'z') {
        this.undo();
      } else if (key === 'e') {
        this._toggleEvalBar();
      } else if (key === 'h') {
        this.requestHint();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._stepReview(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._stepReview(1);
      }
    });
  }

  _resetClocks() {
    this._stopClock();
    this.timeoutWinner = null;
    if (this.timeControl === 'none') {
      this.clocks = { w: 0, b: 0 };
      this.incrementMs = 0;
      return;
    }
    const [secStr, incStr] = this.timeControl.split('+');
    const baseMs = (parseInt(secStr, 10) || 300) * 1000;
    this.incrementMs = (parseInt(incStr, 10) || 0) * 1000;
    this.clocks = { w: baseMs, b: baseMs };
  }

  _startClock() {
    if (this.timeControl === 'none' || this.clockInterval || this._isGameOver()) return;
    this.lastClockTick = performance.now();
    this.clockInterval = setInterval(() => {
      if (this._isGameOver()) {
        this._stopClock();
        return;
      }
      const now = performance.now();
      const elapsed = now - this.lastClockTick;
      this.lastClockTick = now;

      const active = this.engine.turn;
      this.clocks[active] = Math.max(0, this.clocks[active] - elapsed);
      if (this.clocks[active] <= 0) {
        this.timeoutWinner = oppositeColor(active);
        this._stopClock();
        this.aiRequestId++;
        this.aiThinking = false;
        this.premove = null;
        this._playSound('gameover');
        this.render();
      } else {
        this._renderClocks();
      }
    }, 100);
  }

  _stopClock() {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
    this.lastClockTick = null;
  }

  _isGameOver() {
    return Boolean(this.timeoutWinner) || this.engine.getGameStatus().over;
  }

  _isReviewing() {
    return this.reviewPly !== null && this.reviewPly < this.engine.history.length;
  }

  _getDisplayEngine() {
    if (!this._isReviewing()) return this.engine;
    const temp = new ChessEngine();
    for (let i = 0; i < this.reviewPly; i++) {
      temp.makeMove(this.engine.history[i].move);
    }
    return temp;
  }

  setReviewPly(ply) {
    const total = this.engine.history.length;
    if (ply === null || ply >= total) {
      this.reviewPly = null;
    } else {
      this.reviewPly = Math.max(0, ply);
    }
    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.hintArrow = null;
    this.render();
    this._requestEval();
  }

  _stepReview(delta) {
    const total = this.engine.history.length;
    if (total === 0) return;
    const current = this.reviewPly === null ? total : this.reviewPly;
    const next = Math.max(0, Math.min(total, current + delta));
    this.setReviewPly(next >= total ? null : next);
  }

  newGame() {
    this.aiRequestId++;
    this.hintRequestId++;
    this.aiThinking = false;
    this.engine = new ChessEngine();
    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.pendingPromotion = null;
    this.premove = null;
    this.hintArrow = null;
    this.userArrows = [];
    this.userHighlights.clear();
    this.reviewPly = null;
    this.promoModal.classList.add('hidden');
    this._resetClocks();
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
    this.hintRequestId++;
    this.aiThinking = false;
    this.timeoutWinner = null;
    this.premove = null;
    this.hintArrow = null;
    this.reviewPly = null;

    let lastUndone = null;
    if (this.mode === 'ai') {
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

    if (this.engine.history.length === 0) {
      this._resetClocks();
    }

    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.render();
    this._requestEval();
    this._maybeTriggerAI();
  }

  requestHint() {
    if (this._isGameOver() || this._isReviewing()) return;
    if (this.mode === 'ai' && this.engine.turn !== this.humanColor) return;

    const reqId = ++this.hintRequestId;
    const fen = this.engine.toFEN();

    if (this.worker) {
      this.worker.postMessage({ id: reqId, type: 'hint', fen, difficulty: 'medium' });
    } else {
      setTimeout(() => {
        if (reqId !== this.hintRequestId) return;
        const move = chooseBestMove(fen, 'medium');
        if (move) {
          this.hintArrow = {
            fromR: move.fromR,
            fromC: move.fromC,
            toR: move.toR,
            toC: move.toC
          };
          this._renderArrows();
        }
      }, 20);
    }
  }

  _isHumanTurn() {
    if (this.mode === 'local') return true;
    return this.engine.turn === this.humanColor;
  }

  _maybeTriggerAI() {
    if (this.mode !== 'ai') return;
    if (this.engine.turn === this.humanColor) return;
    if (this._isGameOver()) return;

    this.aiThinking = true;
    this.render();

    const reqId = ++this.aiRequestId;
    const fen = this.engine.toFEN();

    // Check opening book for fast, varied openings (first 10 plies)
    if (this.engine.history.length < 10) {
      const sanList = this.engine.history.map(h => h.san);
      const bookSAN = pickBookMoveSAN(sanList);
      if (bookSAN) {
        const bookMove = this.engine.findMoveBySAN(bookSAN);
        if (bookMove) {
          setTimeout(() => {
            if (reqId !== this.aiRequestId) return;
            this.aiThinking = false;
            this._executeMove(bookMove);
            this.render();
            this._tryExecutePremove();
          }, 220);
          return;
        }
      }
    }

    if (this.worker) {
      this.worker.postMessage({ id: reqId, type: 'move', fen, difficulty: this.difficulty });
    } else {
      setTimeout(() => {
        if (reqId !== this.aiRequestId) return;
        const move = chooseBestMove(fen, this.difficulty);
        this.aiThinking = false;
        if (move) this._executeMove(move);
        this.render();
        this._tryExecutePremove();
      }, 40);
    }
  }

  _tryExecutePremove() {
    if (!this.premove) return;
    const pm = this.premove;
    this.premove = null;

    if (this._isGameOver() || !this._isHumanTurn()) {
      this.render();
      return;
    }

    const legal = this.engine.getLegalMoves(coordsToSquare(pm.fromR, pm.fromC));
    const matched = legal.find(
      m => m.toR === pm.toR && m.toC === pm.toC && (!m.promotion || m.promotion === QUEEN)
    );

    if (matched) {
      if (this._executeMove(matched)) {
        this.render();
        this._maybeTriggerAI();
      }
    } else {
      this.render();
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
    const movingColor = this.engine.turn;
    const record = this.engine.makeMove(move);
    if (!record) return false;

    this.selectedSquare = null;
    this.legalMovesFromSelected = [];
    this.hintArrow = null;
    this.userArrows = [];
    this.userHighlights.clear();
    this.reviewPly = null;

    if (this.timeControl !== 'none') {
      if (this.engine.history.length === 1) {
        this._startClock();
      }
      this.clocks[movingColor] += this.incrementMs;
    }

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
      this._stopClock();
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
    if (this.pendingPromotion || this._isGameOver()) return;

    // Clear right-click annotations on left click
    if (this.userArrows.length > 0 || this.userHighlights.size > 0) {
      this.userArrows = [];
      this.userHighlights.clear();
    }

    if (this._isReviewing()) {
      this.setReviewPly(null);
      return;
    }

    const sq = coordsToSquare(r, c);
    const clickedPiece = this.engine.board[r][c];

    // Premove handling while AI is thinking
    if (!this._isHumanTurn() && this.mode === 'ai') {
      if (this.selectedSquare) {
        const from = squareToCoords(this.selectedSquare);
        if (from.r === r && from.c === c) {
          this.selectedSquare = null;
          this.premove = null;
        } else {
          this.premove = { fromR: from.r, fromC: from.c, toR: r, toC: c };
          this.selectedSquare = null;
        }
        this.render();
        return;
      }
      if (clickedPiece && clickedPiece.color === this.humanColor) {
        this.selectedSquare = sq;
        this.premove = null;
      } else {
        this.selectedSquare = null;
        this.premove = null;
      }
      this.render();
      return;
    }

    if (this.aiThinking) return;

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
    this._renderArrows();
    this._renderPlayerBars();
    this._renderClocks();
    this._renderStatus();
    this._renderOpening();
    this._renderHistory();
    this._renderEvalBar();

    const undoDisabled = !this._canUndo() || this._isReviewing();
    this.btnUndo.disabled = undoDisabled;
    this.btnUndoTop.disabled = undoDisabled;
    this.btnHint.disabled =
      this._isGameOver() || this._isReviewing() || (this.mode === 'ai' && this.engine.turn !== this.humanColor);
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
    const displayEngine = this._getDisplayEngine();
    const fen = displayEngine.toFEN();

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
      label = mateIn === 0 ? '#' : `M${Math.abs(mateIn)}`;
    } else {
      const tanhLike = 2 / (1 + Math.exp(-0.0038 * scoreCp)) - 1;
      whitePct = Math.min(97, Math.max(3, 50 + 50 * tanhLike));
      const pawns = scoreCp / 100;
      label = Math.abs(pawns) < 0.05 ? '0.0' : `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
    }

    this.evalFill.style.height = `${whitePct.toFixed(1)}%`;
    this.evalLabel.textContent = label;
    this.evalBar.classList.toggle('flipped', this.flipped);
    this.evalBar.classList.toggle('black-adv', scoreCp < 0);
    this.evalBar.setAttribute('aria-valuenow', (scoreCp / 100).toFixed(1));
  }

  _renderBoard() {
    const displayEngine = this._getDisplayEngine();
    const status = displayEngine.getGameStatus();
    const activePly = this._isReviewing() ? this.reviewPly : this.engine.history.length;
    const lastMove = activePly > 0 ? this.engine.history[activePly - 1] : null;
    const checkKing = status.inCheck ? displayEngine.findKing(displayEngine.turn) : null;

    const legalTargets = new Map();
    if (!this._isReviewing()) {
      for (const m of this.legalMovesFromSelected) {
        const key = `${m.toR},${m.toC}`;
        if (!legalTargets.has(key)) legalTargets.set(key, m);
      }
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

        if (this.userHighlights.has(`${r},${c}`)) {
          sqEl.classList.add('right-highlight');
        } else if (
          this.premove &&
          ((this.premove.fromR === r && this.premove.fromC === c) ||
            (this.premove.toR === r && this.premove.toC === c))
        ) {
          sqEl.classList.add('premove');
        } else if (this.selectedSquare === sq) {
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
          const hasPiece = Boolean(displayEngine.board[r][c]) || legalMove.isEnPassant;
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

        const piece = displayEngine.board[r][c];
        if (piece) {
          const pieceEl = document.createElement('div');
          pieceEl.className = 'piece';
          pieceEl.innerHTML = getPieceSVG(piece.type, piece.color);

          const canDrag =
            !this._isReviewing() &&
            !this.aiThinking &&
            !this._isGameOver() &&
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

  _renderArrows() {
    if (!this.arrowsSvg) return;
    const allArrows = [
      ...this.userArrows.map(a => ({ ...a, color: 'rgba(245, 158, 11, 0.85)', id: 'user' })),
      ...(this.hintArrow ? [{ ...this.hintArrow, color: 'rgba(99, 102, 241, 0.9)', id: 'hint' }] : [])
    ];

    if (allArrows.length === 0) {
      this.arrowsSvg.innerHTML = '';
      return;
    }

    let defs = '<defs>';
    defs += '<marker id="arrow-user" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="rgba(245, 158, 11, 0.88)"/></marker>';
    defs += '<marker id="arrow-hint" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="rgba(99, 102, 241, 0.92)"/></marker>';
    defs += '</defs>';

    let lines = '';
    for (const a of allArrows) {
      const vc1 = this.flipped ? 7 - a.fromC : a.fromC;
      const vr1 = this.flipped ? 7 - a.fromR : a.fromR;
      const vc2 = this.flipped ? 7 - a.toC : a.toC;
      const vr2 = this.flipped ? 7 - a.toR : a.toR;

      const x1 = vc1 * 100 + 50;
      const y1 = vr1 * 100 + 50;
      const x2 = vc2 * 100 + 50;
      const y2 = vr2 * 100 + 50;

      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const ex = x2 - (dx / len) * 18;
      const ey = y2 - (dy / len) * 18;

      lines += `<line x1="${x1}" y1="${y1}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${a.color}" stroke-width="14" stroke-linecap="round" marker-end="url(#arrow-${a.id})" />`;
    }

    this.arrowsSvg.innerHTML = defs + lines;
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

    const isGameOver = this._isGameOver();
    this.topBar.classList.toggle('active-turn', !isGameOver && this.engine.turn === topColor);
    this.bottomBar.classList.toggle('active-turn', !isGameOver && this.engine.turn === bottomColor);

    const showAIThinking = this.aiThinking && this.mode === 'ai';
    this.aiThinkingEl.classList.toggle('hidden', !showAIThinking);

    const activePly = this._isReviewing() ? this.reviewPly : this.engine.history.length;
    const capturedByWhite = [];
    const capturedByBlack = [];
    for (let i = 0; i < activePly; i++) {
      const rec = this.engine.history[i];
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

  _formatClock(ms) {
    const totalSec = Math.ceil(Math.max(0, ms) / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  _renderClocks() {
    const show = this.timeControl !== 'none';
    this.topClock.classList.toggle('hidden', !show);
    this.bottomClock.classList.toggle('hidden', !show);
    if (!show) return;

    const topColor = this.flipped ? WHITE : BLACK;
    const bottomColor = this.flipped ? BLACK : WHITE;
    const isOver = this._isGameOver();
    const started = this.engine.history.length > 0;

    this.topClock.textContent = this._formatClock(this.clocks[topColor]);
    this.bottomClock.textContent = this._formatClock(this.clocks[bottomColor]);

    this.topClock.classList.toggle('active', started && !isOver && this.engine.turn === topColor);
    this.bottomClock.classList.toggle('active', started && !isOver && this.engine.turn === bottomColor);
    this.topClock.classList.toggle('low-time', this.clocks[topColor] > 0 && this.clocks[topColor] <= 20000);
    this.bottomClock.classList.toggle('low-time', this.clocks[bottomColor] > 0 && this.clocks[bottomColor] <= 20000);
  }

  _renderStatus() {
    this.statusBanner.classList.remove('check', 'gameover');

    if (this.timeoutWinner) {
      this.statusBanner.classList.add('gameover');
      const winner = this.timeoutWinner === WHITE ? 'Blancas' : 'Negras';
      this.statusText.textContent = `¡Tiempo agotado! Ganan las ${winner}`;
      return;
    }

    const status = this.engine.getGameStatus();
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

  _renderOpening() {
    const activePly = this._isReviewing() ? this.reviewPly : this.engine.history.length;
    const sanList = this.engine.history.slice(0, activePly).map(h => h.san);
    this.openingNameEl.textContent = detectOpeningName(sanList);
  }

  _renderHistory() {
    const history = this.engine.history;
    const total = history.length;
    const currentPly = this.reviewPly === null ? total : this.reviewPly;

    this.moveCountEl.textContent = String(total);
    this.reviewBanner.classList.toggle('hidden', !this._isReviewing());

    this.btnNavStart.disabled = total === 0 || currentPly === 0;
    this.btnNavPrev.disabled = total === 0 || currentPly === 0;
    this.btnNavNext.disabled = total === 0 || currentPly === total;
    this.btnNavLive.disabled = total === 0 || currentPly === total;

    if (total === 0) {
      this.moveHistoryEl.innerHTML = '<p class="empty-history">Haz tu primera jugada para comenzar.</p>';
      return;
    }

    this.moveHistoryEl.innerHTML = '';
    for (let i = 0; i < total; i += 2) {
      const moveNum = document.createElement('div');
      moveNum.className = 'move-num';
      moveNum.textContent = `${i / 2 + 1}.`;
      this.moveHistoryEl.appendChild(moveNum);

      const whitePly = i + 1;
      const whiteMove = document.createElement('div');
      whiteMove.className = 'move-cell clickable';
      if (i === total - 1 && !this._isReviewing()) whiteMove.classList.add('latest');
      if (this._isReviewing() && currentPly === whitePly) whiteMove.classList.add('reviewing');
      whiteMove.textContent = history[i].san;
      whiteMove.addEventListener('click', () => this.setReviewPly(whitePly === total ? null : whitePly));
      this.moveHistoryEl.appendChild(whiteMove);

      const blackMove = document.createElement('div');
      if (history[i + 1]) {
        const blackPly = i + 2;
        blackMove.className = 'move-cell clickable';
        if (i + 1 === total - 1 && !this._isReviewing()) blackMove.classList.add('latest');
        if (this._isReviewing() && currentPly === blackPly) blackMove.classList.add('reviewing');
        blackMove.textContent = history[i + 1].san;
        blackMove.addEventListener('click', () => this.setReviewPly(blackPly === total ? null : blackPly));
      }
      this.moveHistoryEl.appendChild(blackMove);
    }

    if (!this._isReviewing()) {
      this.moveHistoryEl.scrollTop = this.moveHistoryEl.scrollHeight;
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chessApp = new ChessApp();
});

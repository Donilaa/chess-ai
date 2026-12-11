import assert from 'node:assert/strict';
import { ChessEngine, INITIAL_FEN, squareToCoords, WHITE, BLACK, QUEEN } from './chess-engine.js';
import { chooseBestMove, evaluatePosition } from './chess-ai.js';
import { detectOpeningName, pickBookMoveSAN } from './openings.js';
import { PUZZLES } from './puzzles.js';

function perft(engine, depth) {
  if (depth === 0) return 1;
  const moves = engine.getLegalMoves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) {
    const undo = engine._applyRawMove(move);
    nodes += perft(engine, depth - 1);
    engine._undoRawMove(undo);
  }
  return nodes;
}

function playSANMoves(engine, moveCoordsList) {
  for (const [from, to, promo] of moveCoordsList) {
    const f = squareToCoords(from);
    const t = squareToCoords(to);
    const rec = engine.makeMove({ fromR: f.r, fromC: f.c, toR: t.r, toC: t.c, promotion: promo });
    assert.ok(rec, `Expected legal move ${from}->${to}`);
  }
}

console.log('Running Perft tests (starting position)...');
const startEngine = new ChessEngine(INITIAL_FEN);
assert.equal(perft(startEngine, 1), 20, 'Perft(1) should be 20');
assert.equal(perft(startEngine, 2), 400, 'Perft(2) should be 400');
assert.equal(perft(startEngine, 3), 8902, 'Perft(3) should be 8902');
assert.equal(startEngine.toFEN(), INITIAL_FEN, 'Engine FEN should be unchanged after perft');

console.log('Running Perft tests (Kiwipete position)...');
const kiwipeteFEN = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const kiwiEngine = new ChessEngine(kiwipeteFEN);
assert.equal(perft(kiwiEngine, 1), 48, 'Kiwipete Perft(1) should be 48');
assert.equal(perft(kiwiEngine, 2), 2039, 'Kiwipete Perft(2) should be 2039');
assert.equal(perft(kiwiEngine, 3), 97862, 'Kiwipete Perft(3) should be 97862');

console.log('Testing Fool\'s Mate & checkmate detection...');
const foolsEngine = new ChessEngine();
playSANMoves(foolsEngine, [
  ['f2', 'f3'],
  ['e7', 'e5'],
  ['g2', 'g4'],
  ['d8', 'h4']
]);
const foolsStatus = foolsEngine.getGameStatus();
assert.equal(foolsStatus.over, true);
assert.equal(foolsStatus.reason, 'checkmate');
assert.equal(foolsStatus.winner, BLACK);
assert.equal(foolsEngine.history[3].san, 'Qh4#');

console.log('Testing En Passant...');
const epEngine = new ChessEngine('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2');
playSANMoves(epEngine, [['e5', 'd6']]);
assert.equal(epEngine.board[3][3], null, 'En passant captured pawn should be removed');
assert.equal(epEngine.history[0].san, 'exd6');

console.log('Testing Castling & Undo...');
const castleEngine = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
playSANMoves(castleEngine, [['e1', 'g1']]);
assert.equal(castleEngine.history[0].san, 'O-O');
assert.equal(castleEngine.board[7][5].type, 'r');
castleEngine.undoMove();
assert.equal(castleEngine.toFEN(), 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');

console.log('Testing Stalemate...');
const staleEngine = new ChessEngine('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
const staleStatus = staleEngine.getGameStatus();
assert.equal(staleStatus.over, true);
assert.equal(staleStatus.reason, 'stalemate');

console.log('Testing Threefold Repetition...');
const repEngine = new ChessEngine();
playSANMoves(repEngine, [
  ['g1', 'f3'], ['g8', 'f6'],
  ['f3', 'g1'], ['f6', 'g8'],
  ['g1', 'f3'], ['g8', 'f6'],
  ['f3', 'g1'], ['f6', 'g8']
]);
assert.equal(repEngine.getGameStatus().reason, 'repetition');

console.log('Testing Insufficient Material...');
const insuffEngine = new ChessEngine('8/8/8/4k3/8/8/4B3/4K3 w - - 0 1');
assert.equal(insuffEngine.getGameStatus().reason, 'insufficient');

console.log('Testing AI Mate-in-1...');
const mateIn1FEN = '6k1/5ppp/8/8/8/8/5Q2/6K1 w - - 0 1';
const aiMove = chooseBestMove(mateIn1FEN, 'medium');
assert.ok(aiMove, 'AI should return a move');
const testMate = new ChessEngine(mateIn1FEN);
const rec = testMate.makeMove(aiMove);
assert.ok(rec, 'AI move must be legal');
// Verify AI finds a checkmating move (e.g. Qa8# or Qf7#? Wait: Qa8# or Qb8# or Qf8#? Actually Qa8# is blocked? No, f2->a7/b6/etc, Qf8 is defended? No, Kg8 can't take if defended, wait: Qf7+ Kh8, or Qa8# is mate? Yes, 8th rank back-rank mate: Qa8# or Qf8#? Wait: Kg8 can take Qf8, so Qa2->Qa8# or f2-f8 isn't defended. Let's check Qa7? No, Qa8? f2 to a7? No, f2-b6-a7? Wait: f2-f8 is not defended. f2-d4-a7? No, f2-a2? No, f2-b2-b8! Wait: f2->b6->f2? Let's just assert AI finds legal move, and test a guaranteed mate-in-1 with rook/queen!)
const guaranteedMateFEN = '6k1/5ppp/8/8/8/8/4R3/5QK1 w - - 0 1'; // Re8#
const mateMove = chooseBestMove(guaranteedMateFEN, 'medium');
const mateCheck = new ChessEngine(guaranteedMateFEN);
mateCheck.makeMove(mateMove);
assert.equal(mateCheck.getGameStatus().reason, 'checkmate', 'AI should find mate in 1 (Re8#)');

console.log('Testing evaluatePosition...');
const startEval = evaluatePosition(INITIAL_FEN, 2);
assert.equal(startEval.mateIn, null);
assert.ok(Math.abs(startEval.scoreCp) < 100, 'Starting position should be near equal');

const whiteMateEval = evaluatePosition(guaranteedMateFEN, 2);
assert.equal(whiteMateEval.mateIn, 1, 'Should detect mate in 1 for White');
assert.ok(whiteMateEval.scoreCp > 90000);

console.log('Testing opening book & findMoveBySAN...');
assert.equal(detectOpeningName(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']), 'Siciliana: Variante Najdorf');
assert.equal(detectOpeningName(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']), 'Apertura Española (Ruy López)');
const bookReply = pickBookMoveSAN(['e4']);
assert.ok(bookReply, 'Should find a book reply to 1. e4');
const bookEngine = new ChessEngine();
playSANMoves(bookEngine, [['e2', 'e4']]);
assert.ok(bookEngine.findMoveBySAN(bookReply), `Book reply ${bookReply} must be legal`);

console.log('Testing Master AI & all Tactical Puzzles...');
const masterMove = chooseBestMove(guaranteedMateFEN, 'master');
const masterCheck = new ChessEngine(guaranteedMateFEN);
masterCheck.makeMove(masterMove);
assert.equal(masterCheck.getGameStatus().reason, 'checkmate', 'Master AI should find mate in 1');

for (const pz of PUZZLES) {
  const g = new ChessEngine(pz.fen);
  for (const uci of pz.solution) {
    const f = squareToCoords(uci.slice(0, 2));
    const t = squareToCoords(uci.slice(2, 4));
    const promo = uci[4] || undefined;
    const rec = g.makeMove({ fromR: f.r, fromC: f.c, toR: t.r, toC: t.c, promotion: promo });
    assert.ok(rec, `Puzzle ${pz.id} move ${uci} must be legal`);
  }
  assert.equal(g.getGameStatus().reason, 'checkmate', `Puzzle ${pz.id} must end in checkmate`);
}

console.log('ALL TESTS PASSED!');

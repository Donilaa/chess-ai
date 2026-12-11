import { chooseBestMove, evaluatePosition } from './chess-ai.js';

self.addEventListener('message', (event) => {
  const { id, type = 'move', fen, difficulty, depth } = event.data;
  try {
    if (type === 'eval') {
      const evaluation = evaluatePosition(fen, depth ?? 2);
      self.postMessage({ id, type: 'eval', evaluation });
    } else {
      const move = chooseBestMove(fen, difficulty);
      self.postMessage({ id, type: 'move', move });
    }
  } catch (err) {
    self.postMessage({ id, type, error: err.message });
  }
});

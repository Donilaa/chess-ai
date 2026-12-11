import { chooseBestMove } from './chess-ai.js';

self.addEventListener('message', (event) => {
  const { id, fen, difficulty } = event.data;
  try {
    const move = chooseBestMove(fen, difficulty);
    self.postMessage({ id, move });
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
});

/**
 * Curated Tactical Chess Puzzles (Mate in 1, Mate in 2, Sacrifices, Back-Rank)
 * Each solution array uses UCI coordinate strings: e.g. 'e2e4' or 'e7d8q'.
 */

export const PUZZLES = [
  {
    id: 'mate1-backrank',
    title: 'Mate del pasillo (Mate en 1)',
    difficulty: 'Fácil',
    fen: '6k1/5ppp/8/8/8/8/4R3/5QK1 w - - 0 1',
    solution: ['e2e8']
  },
  {
    id: 'mate1-queen-kiss',
    title: 'Beso de la Dama (Mate en 1)',
    difficulty: 'Fácil',
    fen: '6k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1',
    solution: ['f3a8']
  },
  {
    id: 'mate1-smothered',
    title: 'Mate de la coz (Mate en 1)',
    difficulty: 'Fácil',
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    solution: ['g5f7']
  },
  {
    id: 'mate1-black',
    title: 'Mate del Loco (Mate en 1)',
    difficulty: 'Fácil',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    solution: ['d8h4']
  },
  {
    id: 'mate1-arabian',
    title: 'Mate Árabe (Mate en 1)',
    difficulty: 'Medio',
    fen: '7k/5N2/6K1/8/8/8/R7/8 w - - 0 1',
    solution: ['a2a8']
  },
  {
    id: 'mate2-sacrifice',
    title: 'Sacrificio de Dama (Mate en 2)',
    difficulty: 'Medio',
    fen: '3r2k1/5ppp/8/8/8/4Q3/4RPPP/6K1 w - - 0 1',
    solution: ['e3e8', 'd8e8', 'e2e8']
  },
  {
    id: 'mate2-opera',
    title: 'Mate de la Ópera (Mate en 2)',
    difficulty: 'Medio',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    solution: ['b3b8', 'd7b8', 'd1d8']
  },
  {
    id: 'mate2-anastasia',
    title: 'Mate de Anastasia (Mate en 2)',
    difficulty: 'Difícil',
    fen: '5rk1/4Nppp/8/8/8/7Q/5PP1/1K2R3 w - - 0 1',
    solution: ['h3h7', 'g8h7', 'e1h1']
  },
  {
    id: 'mate1-rook-bishop',
    title: 'Torre y Alfil (Mate en 1)',
    difficulty: 'Medio',
    fen: '6k1/5p1p/6p1/8/8/2B5/4R3/6K1 w - - 0 1',
    solution: ['e2e8']
  },
  {
    id: 'mate1-promo',
    title: 'Coronación decisiva (Mate en 1)',
    difficulty: 'Fácil',
    fen: '6k1/4P1pp/8/5K2/8/8/8/8 w - - 0 1',
    solution: ['e7e8q']
  }
];

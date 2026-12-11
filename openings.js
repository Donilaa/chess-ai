/**
 * Curated Chess Opening Book & Live Opening Name Detector
 * Keys are space-separated SAN move sequences (without move numbers).
 */

export const OPENING_BOOK = [
  // King's Pawn (1. e4)
  { moves: 'e4', name: 'Apertura de Peón de Rey' },
  { moves: 'e4 e5', name: 'Apertura Abierta' },
  { moves: 'e4 e5 Nf3', name: 'Apertura de Caballo de Rey' },
  { moves: 'e4 e5 Nf3 Nc6', name: 'Apertura Abierta (2...Cc6)' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5', name: 'Apertura Española (Ruy López)' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5 a6', name: 'Española: Defensa Morphy' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6', name: 'Española: Defensa Berlinesa' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4', name: 'Apertura Italiana' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', name: 'Italiana: Giuoco Piano' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6', name: 'Italiana: Defensa de los Dos Caballos' },
  { moves: 'e4 e5 Nf3 Nc6 d4', name: 'Apertura Escocesa' },
  { moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', name: 'Escocesa: Variante Principal' },
  { moves: 'e4 e5 Nf3 Nf6', name: 'Defensa Petrov (Rusa)' },
  { moves: 'e4 e5 Nf3 d6', name: 'Defensa Philidor' },
  { moves: 'e4 e5 f4', name: 'Gambito de Rey' },
  { moves: 'e4 e5 Nc3', name: 'Apertura Vienesa' },

  // Sicilian Defense (1. e4 c5)
  { moves: 'e4 c5', name: 'Defensa Siciliana' },
  { moves: 'e4 c5 Nf3', name: 'Siciliana Abierta' },
  { moves: 'e4 c5 Nf3 d6', name: 'Siciliana: Variante Clásica / Najdorf' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', name: 'Siciliana: Variante Najdorf' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', name: 'Siciliana: Variante del Dragón' },
  { moves: 'e4 c5 Nf3 Nc6', name: 'Siciliana: 2...Cc6' },
  { moves: 'e4 c5 Nf3 e6', name: 'Siciliana: Variante Scheveningen / Taimanov' },
  { moves: 'e4 c5 c3', name: 'Siciliana: Variante Alapin' },
  { moves: 'e4 c5 Nc3', name: 'Siciliana Cerrada' },

  // French, Caro-Kann, Pirc, Scandinavian
  { moves: 'e4 e6', name: 'Defensa Francesa' },
  { moves: 'e4 e6 d4 d5', name: 'Defensa Francesa: Línea Principal' },
  { moves: 'e4 e6 d4 d5 Nc3', name: 'Francesa: Variante Clásica / Winawer' },
  { moves: 'e4 e6 d4 d5 e5', name: 'Francesa: Variante del Avance' },
  { moves: 'e4 e6 d4 d5 Nd2', name: 'Francesa: Variante Tarrasch' },
  { moves: 'e4 c6', name: 'Defensa Caro-Kann' },
  { moves: 'e4 c6 d4 d5', name: 'Caro-Kann: Línea Principal' },
  { moves: 'e4 c6 d4 d5 Nc3', name: 'Caro-Kann: Variante Clásica' },
  { moves: 'e4 c6 d4 d5 e5', name: 'Caro-Kann: Variante del Avance' },
  { moves: 'e4 d5', name: 'Defensa Escandinava' },
  { moves: 'e4 d5 exd5 Qxd5', name: 'Escandinava: 2...Dxd5' },
  { moves: 'e4 d6', name: 'Defensa Pirc' },
  { moves: 'e4 g6', name: 'Defensa Moderna' },
  { moves: 'e4 Nf6', name: 'Defensa Alekhine' },

  // Queen's Pawn (1. d4)
  { moves: 'd4', name: 'Apertura de Peón de Dama' },
  { moves: 'd4 d5', name: 'Apertura Cerrada (1...d5)' },
  { moves: 'd4 d5 c4', name: 'Gambito de Dama' },
  { moves: 'd4 d5 c4 e6', name: 'Gambito de Dama Rehusado' },
  { moves: 'd4 d5 c4 c6', name: 'Defensa Eslava' },
  { moves: 'd4 d5 c4 dxc4', name: 'Gambito de Dama Aceptado' },
  { moves: 'd4 d5 Bf4', name: 'Sistema Londres' },
  { moves: 'd4 Nf6', name: 'Defensa India' },
  { moves: 'd4 Nf6 c4', name: 'Defensa India (2. c4)' },
  { moves: 'd4 Nf6 c4 e6', name: 'Defensa India (2...e6)' },
  { moves: 'd4 Nf6 c4 e6 Nc3 Bb4', name: 'Defensa Nimzo-India' },
  { moves: 'd4 Nf6 c4 g6', name: 'Defensa India de Rey / Grünfeld' },
  { moves: 'd4 Nf6 c4 g6 Nc3 Bg7', name: 'Defensa India de Rey' },
  { moves: 'd4 Nf6 c4 g6 Nc3 d5', name: 'Defensa Grünfeld' },
  { moves: 'd4 Nf6 Bf4', name: 'Sistema Londres contra India' },
  { moves: 'd4 f5', name: 'Defensa Holandesa' },

  // Flank Openings
  { moves: 'c4', name: 'Apertura Inglesa' },
  { moves: 'c4 e5', name: 'Inglesa: Siciliana Invertida' },
  { moves: 'c4 c5', name: 'Inglesa: Variante Simétrica' },
  { moves: 'Nf3', name: 'Apertura Réti' },
  { moves: 'Nf3 d5 c4', name: 'Apertura Réti: Línea Principal' },
  { moves: 'b3', name: 'Apertura Larsen' },
  { moves: 'f4', name: 'Apertura Bird' }
];

const OPENING_MAP = new Map(OPENING_BOOK.map(entry => [entry.moves, entry.name]));

// Build prefix -> next SAN candidates for fast book move lookup
const BOOK_NEXT_MOVES = new Map();
for (const entry of OPENING_BOOK) {
  const tokens = entry.moves.split(' ');
  const prefix = tokens.slice(0, -1).join(' ');
  const nextMove = tokens[tokens.length - 1];
  if (!BOOK_NEXT_MOVES.has(prefix)) {
    BOOK_NEXT_MOVES.set(prefix, new Set());
  }
  BOOK_NEXT_MOVES.get(prefix).add(nextMove);
}

/**
 * Strip check/checkmate symbols (+, #) for opening lookup consistency.
 */
function normalizeSANList(sanList) {
  return sanList.map(s => s.replace(/[+#]$/, ''));
}

export function detectOpeningName(sanList) {
  if (!sanList || sanList.length === 0) return 'Posición Inicial';
  const clean = normalizeSANList(sanList);
  for (let len = clean.length; len >= 1; len--) {
    const key = clean.slice(0, len).join(' ');
    if (OPENING_MAP.has(key)) {
      return OPENING_MAP.get(key);
    }
  }
  return 'Apertura Personalizada';
}

export function pickBookMoveSAN(sanList) {
  const clean = normalizeSANList(sanList);
  const prefix = clean.join(' ');
  const candidates = BOOK_NEXT_MOVES.get(prefix);
  if (!candidates || candidates.size === 0) return null;
  const arr = Array.from(candidates);
  return arr[Math.floor(Math.random() * arr.length)];
}

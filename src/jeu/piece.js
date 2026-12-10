// La planque « chambre de rêve » (CONFIG.planque.piece) : la chambre 3D de
// ~/ma-chambre-3d, cuite en images par scripts/cuire-planque.mjs
// (public/sprites/planque3d/). Ici, ce qui sert au jeu : piece.json (taille
// de la salle, place des meubles dont on se sert) et le masque des
// obstacles, au pixel près (obstacles.png : ce qui arrête le héros, vu de
// dessus). Chargés au démarrage (main.js) ; la salle de la planque les
// prend alors (jeu/planque.js), murEn (jeu/forme.js) y lit les obstacles.
// Rien en ligne : chacun a les mêmes images.

export const PIECE = { donnees: null, bloque: null, W: 0, H: 0 };

// donnees : piece.json ; obstacles : les pixels d'obstacles.png (ImageData,
// opaque : bloqué). Le siège au sol devant le bureau reste bloqué : on se
// sert de l'ordinateur à côté ou devant lui.
export function preparerPiece(donnees, obstacles) {
  const [W, H] = donnees.salle;
  const bloque = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (obstacles.data[i * 4 + 3] > 127) bloque[i] = 1;
  Object.assign(PIECE, { donnees, bloque, W, H });
}

export const avecPiece = (cfg) => !!(cfg.planque.piece?.actif && PIECE.donnees);

// Le point (x, y) de la salle est-il dans un meuble ou hors de la chambre ?
export function bloqueEnPiece(x, y) {
  if (!(x >= 0 && y >= 0 && x < PIECE.W && y < PIECE.H)) return true;
  return PIECE.bloque[Math.floor(y) * PIECE.W + Math.floor(x)] === 1;
}

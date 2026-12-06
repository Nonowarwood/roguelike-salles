// Couvertures (CONFIG.etage.couverture) : des piles de cartons posées dans les
// salles de combat, pour varier leurs plans d'une partie à l'autre. Chaque
// carton occupe des cases du masque de la salle (elles passent à 2, comme
// les obstacles de jeu/ruine.js) : héros, ennemis, balles et bulles s'y
// arrêtent, les ennemis contournent. On les crève à coups de balles (les
// bulles ennemies les abîment aussi) : leurs cases redeviennent du sol, et
// certains lâchent quelques billets.
//
// Les cartons sont tirés selon un motif au hasard (CONFIG.etage.couverture.motifs),
// souvent symétrique, à l'échelle de la salle ; un carton qui boucherait une
// porte ou couperait la salle en deux est retiré (forme.js, masqueValide).
//
// carton de couverture = un carton (jeu/carton.js) avec cases: [c0, r0, nc, nr],
// tirSeul (on ne l'ouvre pas à la main), couverture: true.

import { nouveauCarton, TAILLES } from './carton.js';
import { masqueValide } from './forme.js';

const hasard = (l) => l[Math.floor(Math.random() * l.length)];

function tirerPoids(poids) {
  let x = Math.random() * Object.values(poids).reduce((a, b) => a + b, 0);
  for (const [k, p] of Object.entries(poids)) if ((x -= p) < 0) return k;
  return Object.keys(poids)[0];
}

// Places [c, r] (case en haut à gauche d'un carton de 2 × 1) selon le motif,
// pour une salle de nx × ny cases ; k : nombre de modules (taille de la salle)
const MOTIFS = {
  aucun: () => [],
  quatre: (nx, ny) => {
    const dc = Math.round(nx * (0.2 + Math.random() * 0.1));
    const dr = Math.round(ny * (0.22 + Math.random() * 0.1));
    return [[dc, dr], [nx - dc - 2, dr], [dc, ny - dr - 1], [nx - dc - 2, ny - dr - 1]];
  },
  rangees: (nx, ny) => {
    // Une ou deux rangées de cartons espacés, en travers de la salle
    const r = Math.round(ny * (0.3 + Math.random() * 0.1));
    const n = Math.max(2, Math.round(nx / 9));
    const l = [];
    for (let i = 0; i < n; i++) {
      const c = Math.round(((i + 0.5) / n) * nx) - 1;
      l.push([c, r]);
      if (Math.random() < 0.6) l.push([c, ny - r - 1]);
    }
    return l;
  },
  murets: (nx, ny) => {
    // Deux cartons l'un au-dessus de l'autre (espacés), à gauche et à droite
    const c = Math.round(nx * (0.25 + Math.random() * 0.08));
    const r = Math.round(ny / 2) - 2;
    const l = [];
    for (const cc of [c, nx - c - 2]) l.push([cc, r - 1], [cc, r + 2]);
    return l;
  },
  centre: (nx, ny) => {
    // Un petit fort au milieu : un carton et deux à ses côtés
    const c = Math.floor(nx / 2) - 1;
    const r = Math.floor(ny / 2) - 1;
    return hasard([
      [[c, r - 1], [c - 5, r + 2], [c + 5, r + 2]],
      [[c - 3, r], [c + 3, r]],
      [[c, r - 2], [c, r + 2]],
      [[c - 4, r - 2], [c + 4, r + 2]],
    ]);
  },
  eparpilles: (nx, ny, k) => {
    // Au hasard, en miroir de gauche à droite
    const l = [];
    const n = 1 + Math.floor(Math.random() * 2) + k;
    for (let i = 0; i < n; i++) {
      const c = 3 + Math.floor(Math.random() * (nx / 2 - 5));
      const r = 3 + Math.floor(Math.random() * (ny - 7));
      l.push([c, r], [nx - c - 2, r]);
    }
    return l;
  },
};

// Pose les couvertures d'une salle (s : salle de l'étage, son masque fait)
export function poserCouvertures(cfg, s) {
  const C = cfg.etage.couverture;
  const M = s.masque;
  const T = M.T;
  const k = (s.l ?? 1) * (s.h ?? 1);
  const motif = tirerPoids(C.motifs);
  const places = MOTIFS[motif](M.nx, M.ny, k);
  // Une place est bonne si ses 2 × 1 cases et une case autour sont du sol
  const libre = (c, r) => {
    for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 2; cc++) if (cc < 1 || rr < 2 || cc >= M.nx - 1 || rr >= M.ny - 1 || M.sol[rr * M.nx + cc] !== 1) return false;
    return true;
  };
  // Et loin des cartons déjà posés : 2 cases d'écart de côté, ou 3 rangées
  // (un carton dépasse sa case vers le haut : plus près, ils se chevauchent)
  const poses = [];
  const loin = (c, r) => poses.every((p) => c >= p.cases[0] + 4 || c + 4 <= p.cases[0] || Math.abs(r - p.cases[1]) >= 3);
  for (const [c, r] of places) {
    if (!libre(c, r) || !loin(c, r)) continue;
    if (c < 1 || r < 2 || c + 1 >= M.nx - 1 || r >= M.ny - 1 || M.sol[r * M.nx + c] !== 1 || M.sol[r * M.nx + c + 1] !== 1) continue;
    M.sol[r * M.nx + c] = M.sol[r * M.nx + c + 1] = 2;
    if (!masqueValide(M, s.portes)) {
      M.sol[r * M.nx + c] = M.sol[r * M.nx + c + 1] = 1;
      continue;
    }
    const modele = hasard(C.modeles);
    const K = nouveauCarton(cfg, (c + 1) * T, (r + 0.5) * T + 4, Math.random() < C.billets ? [{ sorte: 'argent', valeur: C.argent, billets: 3 }] : []);
    K.modele = modele;
    K.echelle = (2 * T) / (Math.max(TAILLES[modele][0], TAILLES[modele][2]) * 16) * 0.92; // (de la largeur de ses deux cases)
    K.pv = C.pv;
    K.cases = [c, r, 2, 1];
    K.tirSeul = true;
    K.couverture = true;
    K.bloc = null; // (ses cases l'arrêtent déjà)
    K.lacet = (Math.random() - 0.5) * 0.3;
    poses.push(K);
  }
  if (poses.length) {
    M.obstacles = true;
    (s.meubles ??= []).push(...poses);
  }
}

// Le carton crevé : ses cases redeviennent du sol (salle actuelle)
export function libererCases(m, K) {
  const M = m.salle.masque;
  if (!K.cases || !M) return;
  const [c0, r0, nc, nr] = K.cases;
  for (let r = r0; r < r0 + nr; r++) for (let c = c0; c < c0 + nc; c++) if (M.sol[r * M.nx + c] === 2) M.sol[r * M.nx + c] = 1;
  K.cases = null;
  m.salle.champ = null; // (les chemins des ennemis changent)
}

// La couverture qui occupe le point (x, y), s'il y en a une
export function couvertureEn(m, x, y) {
  const M = m.salle.masque;
  if (!M?.obstacles) return null;
  const c = Math.floor(x / M.T);
  const r = Math.floor(y / M.T);
  return (m.salle.descr?.meubles ?? []).find((K) => K.cases && c >= K.cases[0] && c < K.cases[0] + K.cases[2] && r >= K.cases[1] && r < K.cases[1] + K.cases[3]) ?? null;
}

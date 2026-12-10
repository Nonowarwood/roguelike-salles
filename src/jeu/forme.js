// Forme des salles (CONFIG.etage.formes) et collisions contre leurs murs.
//
// Une salle est un rectangle de modules (CONFIG.salle.module : 20 × 13
// tuiles), ou un L (le module qui manque, `trou`, est du dehors : on y voit
// le vide). Ses portes s'ouvrent au milieu des côtés de module (jeu/etage.js) :
// chacune { cote, pos } (pos : px le long de son côté, depuis le coin haut
// gauche). La planque a sa taille à elle.
//
// Sa forme y ajoute des blocs de mur (rectangles de tuiles), proportionnels
// à la salle. Les blocs font au moins 6 tuiles de haut, pour que la face du
// mur (vue de trois quarts, ~81 px) tienne dedans sans recouvrir le sol
// derrière. Les cases devant chaque porte doivent rester libres, et tout le
// sol d'un seul tenant : une forme qui ne le permet pas est retirée
// (formerSalle). Les blocs qui touchent le bord de la salle (coins du L, de la
// croix…) ne sont pas des murs pleins mais du dehors (dehors()).
//
// - carre : sans bloc (la plus courante ; aussi toute salle d'un seul
//   module de large ou de haut, et toute salle en L) ;
// - L : un coin en moins ;
// - couloir : une bande (horizontale ou verticale, dans le sens des portes),
//   avec une niche vers chaque porte de côté ;
// - croix : les quatre coins en moins ;
// - anneau : un gros bloc au milieu ;
// - piliers : quatre piliers ;
// - blocs : deux blocs en quinconce ;
// - mur : un long mur en travers du milieu.
// Des piles de cartons (jeu/couverture.js) s'y ajoutent ensuite.
//
// salle.masque = { nx, ny, T, forme, trou, sol: Uint8Array (1 = sol), murs: [[c0, r0, c1, r1]…] }
// (piece : true pour la chambre de rêve de la planque : ses obstacles au pixel près, jeu/piece.js)

import { bloqueEnPiece } from './piece.js';

// Ouverture des portes : largeur (haut, bas) et hauteur (gauche, droite)
export const PORTE = { large: 32, haute: 40 };

const hasard = (liste) => liste[Math.floor(Math.random() * liste.length)];

// Blocs de mur [c0, r0, c1, r1] (tuiles, bornes comprises) d'une salle de
// nx × ny tuiles (mx, my : son milieu ; p : les côtés qui ont une porte)
const FORMES = {
  carre: () => [],
  // (le coin s'arrête deux cases avant le milieu : sinon le mur vient rogner
  // le cadre d'une porte du milieu)
  L: (p, nx, ny, mx, my) => [hasard([[0, 0, mx - 4, my - 4], [mx + 3, 0, nx - 1, my - 4], [0, my + 3, mx - 4, ny - 1], [mx + 3, my + 3, nx - 1, ny - 1]])],
  couloir: (p, nx, ny, mx, my) => {
    const h = (p.gauche ? 1 : 0) + (p.droite ? 1 : 0);
    const v = (p.haut ? 1 : 0) + (p.bas ? 1 : 0);
    const horizontal = h > v || (h === v && Math.random() < 0.5);
    if (horizontal) {
      const e = Math.max(6, Math.round(ny * 0.3)); // épaisseur des bandes de mur
      return [
        ...(p.haut ? [[0, 0, mx - 4, e - 1], [mx + 3, 0, nx - 1, e - 1]] : [[0, 0, nx - 1, e - 1]]),
        ...(p.bas ? [[0, ny - e, mx - 4, ny - 1], [mx + 3, ny - e, nx - 1, ny - 1]] : [[0, ny - e, nx - 1, ny - 1]]),
      ];
    }
    const e = Math.round(nx * 0.3);
    return [
      ...(p.gauche ? [[0, 0, e - 1, my - 4], [0, my + 3, e - 1, ny - 1]] : [[0, 0, e - 1, ny - 1]]),
      ...(p.droite ? [[nx - e, 0, nx - 1, my - 4], [nx - e, my + 3, nx - 1, ny - 1]] : [[nx - e, 0, nx - 1, ny - 1]]),
    ];
  },
  croix: (p, nx, ny) => {
    const l = Math.round(nx / 3);
    const h = Math.max(6, Math.round(ny * 0.3));
    return [[0, 0, l - 1, h - 1], [nx - l, 0, nx - 1, h - 1], [0, ny - h, l - 1, ny - 1], [nx - l, ny - h, nx - 1, ny - 1]];
  },
  anneau: (p, nx, ny, mx, my) => {
    const l = Math.round(nx * 0.27);
    const h = Math.max(6, Math.round(ny * 0.3));
    const c0 = mx - Math.floor(l / 2);
    const r0 = my - Math.floor(h / 2);
    return [[c0, r0, c0 + l - 1, r0 + h - 1]];
  },
  // blocs : deux blocs en quinconce (sur une diagonale ou l'autre)
  blocs: (p, nx, ny) => {
    const l = Math.round(nx * 0.2);
    const h = Math.max(6, Math.round(ny * 0.27));
    const c = Math.round(nx * 0.2);
    const r = Math.round(ny * 0.2);
    return Math.random() < 0.5 ? [[c, r, c + l - 1, r + h - 1], [nx - c - l, ny - r - h, nx - c - 1, ny - r - 1]] : [[nx - c - l, r, nx - c - 1, r + h - 1], [c, ny - r - h, c + l - 1, ny - r - 1]];
  },
  // mur : un long mur en travers du milieu, qu'on contourne par les bouts
  mur: (p, nx, ny, mx, my) => {
    const l = Math.round(nx * 0.5);
    return [[mx - Math.floor(l / 2), my - 3, mx - Math.floor(l / 2) + l - 1, my + 2]];
  },
  piliers: (p, nx, ny) => {
    const c = Math.round(nx * 0.2);
    const r = Math.round(ny * 0.15);
    return [[c, r, c + 2, r + 5], [nx - c - 3, r, nx - c - 1, r + 5], [c, ny - r - 5, c + 2, ny - r], [nx - c - 3, ny - r - 5, nx - c - 1, ny - r]];
  },
};
// Formes qui gardent le milieu libre (objets des trésors)
const AVEC_MILIEU = ['carre', 'L', 'croix', 'piliers'];

// Tire la forme d'une salle selon son type (poids : CONFIG.etage.formes) et
// sa taille [nx, ny] (tuiles) : il faut au moins 2 × 2 modules, sans trou
export function choisirForme(cfg, type, taille = null, trou = null, formes = cfg.etage.formes) {
  if (type === 'depart' || type === 'boss') return 'carre';
  const [MX, MY] = cfg.salle.module;
  if (taille && (taille[0] < 2 * MX || taille[1] < 2 * MY || trou)) return 'carre';
  const poids = Object.entries(formes).filter(([f]) => type === 'combat' || AVEC_MILIEU.includes(f));
  let x = Math.random() * poids.reduce((n, [, p]) => n + p, 0);
  for (const [f, p] of poids) if ((x -= p) < 0) return f;
  return 'carre';
}

// taille : [nx, ny] en tuiles ; portes : [{ cote, pos }] ; trou : [c0, r0,
// c1, r1] (tuiles, bornes comprises) hors de la salle, ou null
export function creerMasque(cfg, forme, portes, taille, trou = null) {
  const [nx, ny] = taille;
  const cotes = {};
  for (const p of portes) cotes[p.cote] = true;
  const murs = (FORMES[forme] ?? FORMES.carre)(cotes, nx, ny, Math.floor(nx / 2), Math.floor(ny / 2));
  const sol = new Uint8Array(nx * ny).fill(1);
  for (const [c0, r0, c1, r1] of trou ? [...murs, trou] : murs) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) sol[r * nx + c] = 0;
  return { nx, ny, T: cfg.salle.tuile, forme, trou, sol, murs };
}

// Les cases devant chaque porte sont-elles libres (6 de large, 4 de fond),
// et tout le sol d'un seul tenant ?
export function masqueValide(M, portes) {
  const libre = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] === 1;
  for (const p of portes) {
    const k = Math.floor(p.pos / M.T);
    for (let a = k - 3; a <= k + 2; a++)
      for (let b = 0; b < 4; b++) {
        const [c, r] = p.cote === 'haut' ? [a, b] : p.cote === 'bas' ? [a, M.ny - 1 - b] : p.cote === 'gauche' ? [b, a] : [M.nx - 1 - b, a];
        if (!libre(c, r)) return false;
      }
  }
  let total = 0;
  let premier = -1;
  for (let i = 0; i < M.sol.length; i++)
    if (M.sol[i] === 1) {
      total++;
      if (premier < 0) premier = i;
    }
  if (premier < 0) return false;
  const vu = new Uint8Array(M.sol.length);
  const file = [premier];
  vu[premier] = 1;
  for (let k = 0; k < file.length; k++) {
    const i = file[k];
    const c = i % M.nx;
    const r = (i - c) / M.nx;
    for (const [qc, qr] of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) {
      if (!libre(qc, qr) || vu[qr * M.nx + qc]) continue;
      vu[qr * M.nx + qc] = 1;
      file.push(qr * M.nx + qc);
    }
  }
  return file.length === total;
}

// Le masque d'une salle de l'étage (s : { type, taille, trou }), ses
// portes connues : une forme tirée au sort qui laisse ses portes libres
// (quelques essais), sinon carrée
// `formes` (facultatif) : d'autres poids que CONFIG.etage.formes (les Backrooms)
export function formerSalle(cfg, s, portes, formes = cfg.etage.formes) {
  for (let essai = 0; essai < 12; essai++) {
    const M = creerMasque(cfg, choisirForme(cfg, s.type, s.taille, s.trou, formes), portes, s.taille, s.trou);
    if (masqueValide(M, portes)) return M;
  }
  return creerMasque(cfg, 'carre', portes, s.taille, s.trou);
}

// Cases hors du sol reliées au bord de la salle (coins du L, de la croix,
// bandes du couloir…) : le dehors, où l'on voit le vide. Les autres (bloc de
// l'anneau, piliers) restent des murs pleins. Calculé une fois par masque.
const dehorsCache = new WeakMap();
export function dehors(M) {
  let d = dehorsCache.get(M);
  if (d) return d;
  const { nx, ny } = M;
  d = new Uint8Array(nx * ny);
  const pile = [];
  const pousser = (c, r) => {
    const i = r * nx + c;
    if (c < 0 || r < 0 || c >= nx || r >= ny || d[i] || M.sol[i] >= 1) return; // (sol ou obstacle : dedans)
    d[i] = 1;
    pile.push(c, r);
  };
  for (let c = 0; c < nx; c++) pousser(c, 0), pousser(c, ny - 1);
  for (let r = 0; r < ny; r++) pousser(0, r), pousser(nx - 1, r);
  while (pile.length) {
    const r = pile.pop();
    const c = pile.pop();
    pousser(c + 1, r), pousser(c - 1, r), pousser(c, r + 1), pousser(c, r - 1);
  }
  dehorsCache.set(M, d);
  return d;
}

export const solEn = (masque, c, r) => c >= 0 && r >= 0 && c < masque.nx && r < masque.ny && masque.sol[r * masque.nx + c] === 1;

// Le point (x, y) est-il dans un mur ? Hors du rectangle, seule l'embrasure
// d'une porte ouverte est libre.
export function murEn(m, x, y) {
  const S = m.salle;
  const { W, H } = S;
  const M = S.masque;
  if (M?.piece) return bloqueEnPiece(x, y); // (la chambre de rêve : ses meubles au pixel près)
  if (x >= 0 && y >= 0 && x < W && y < H) return !!M && M.sol[Math.floor(y / M.T) * M.nx + Math.floor(x / M.T)] !== 1;
  // (une porte ouverte de ce côté, dont l'embrasure contient `t`)
  const ouverte = (c, t, demi) => S.portes?.some((p) => p.cote === c && p.ouverture > 0.8 && Math.abs(t - p.pos) < demi);
  if (x >= 0 && x < W) {
    if (y < 0) return !(ouverte('haut', x, PORTE.large / 2) && y > -40);
    return !(ouverte('bas', x, PORTE.large / 2) && y < H + 40);
  }
  if (y >= 0 && y < H) {
    if (x < 0) return !(ouverte('gauche', y, PORTE.haute / 2) && x > -40);
    return !(ouverte('droite', y, PORTE.haute / 2) && x < W + 40);
  }
  return true;
}

// Une boîte (x ± r, de y − r − haut à y + r) est-elle hors des murs ?
// Points pris le long de ses bords, tous les 8 px au plus.
export function libre(m, x, y, r, haut = 2) {
  const x0 = x - r;
  const x1 = x + r;
  const y0 = y - r - haut;
  const y1 = y + r;
  const nx = Math.max(1, Math.ceil((x1 - x0) / 8));
  const ny = Math.max(1, Math.ceil((y1 - y0) / 8));
  for (let i = 0; i <= nx; i++) {
    const px = x0 + ((x1 - x0) * i) / nx;
    if (murEn(m, px, y0) || murEn(m, px, y1)) return false;
  }
  for (let i = 1; i < ny; i++) {
    const py = y0 + ((y1 - y0) * i) / ny;
    if (murEn(m, x0, py) || murEn(m, x1, py)) return false;
  }
  return true;
}

// Déplace `o` de (dx, dy), pixel par pixel, en glissant le long des murs.
// Rend { bx, by } : bloqué en x, en y. Déjà dans un mur : il en sort librement.
export function glisser(m, o, dx, dy, r, haut = 2) {
  if (!libre(m, o.x, o.y, r, haut)) {
    o.x += dx;
    o.y += dy;
    return { bx: false, by: false };
  }
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const sx = dx / n;
  const sy = dy / n;
  let bx = false;
  let by = false;
  for (let i = 0; i < n; i++) {
    if (!bx && sx) {
      if (libre(m, o.x + sx, o.y, r, haut)) o.x += sx;
      else bx = true;
    }
    if (!by && sy) {
      if (libre(m, o.x, o.y + sy, r, haut)) o.y += sy;
      else by = true;
    }
  }
  return { bx, by };
}

// Ligne de vue entre deux points (le couloir de largeur 2r est libre)
export function voit(m, ax, ay, bx, by, r = 0) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / 6);
  const px = d ? (-(by - ay) / d) * r : 0;
  const py = d ? ((bx - ax) / d) * r : 0;
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    if (murEn(m, x, y) || (r && (murEn(m, x + px, y + py) || murEn(m, x - px, y - py)))) return false;
  }
  return true;
}

// Carte des distances (en tuiles) jusqu'au héros, recalculée quand il change de tuile
function champ(m) {
  const S = m.salle;
  const M = S.masque;
  const j = m.joueur;
  const c = Math.max(0, Math.min(M.nx - 1, Math.floor(j.x / M.T)));
  const r = Math.max(0, Math.min(M.ny - 1, Math.floor(j.y / M.T)));
  if (S.champ && S.champ.c === c && S.champ.r === r) return S.champ.d;
  const d = new Int16Array(M.nx * M.ny).fill(-1);
  const file = [r * M.nx + c];
  d[file[0]] = 0;
  for (let k = 0; k < file.length; k++) {
    const p = file[k];
    const pc = p % M.nx;
    const pr = (p - pc) / M.nx;
    for (const [qc, qr] of [[pc - 1, pr], [pc + 1, pr], [pc, pr - 1], [pc, pr + 1]]) {
      if (!solEn(M, qc, qr)) continue;
      const q = qr * M.nx + qc;
      if (d[q] >= 0) continue;
      d[q] = d[p] + 1;
      file.push(q);
    }
  }
  S.champ = { c, r, d };
  return d;
}

// Direction à suivre pour rejoindre le héros en contournant les murs
// (null : il est en vue, ou pas de chemin)
export function chemin(m, e, r) {
  const M = m.salle.masque;
  const j = m.joueur;
  if (!M || (M.forme === 'carre' && !M.trou && !M.obstacles) || voit(m, e.x, e.y, j.x, j.y, r)) return null;
  const d = champ(m);
  const c = Math.floor(e.x / M.T);
  const l = Math.floor(e.y / M.T);
  let meilleur = null;
  let dm = solEn(M, c, l) ? d[l * M.nx + c] : 9999;
  for (const [dc, dl] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const qc = c + dc;
    const ql = l + dl;
    if (!solEn(M, qc, ql)) continue;
    if (dc && dl && (!solEn(M, c + dc, l) || !solEn(M, c, l + dl))) continue; // pas de coin coupé
    const v = d[ql * M.nx + qc];
    if (v >= 0 && v < dm) {
      dm = v;
      meilleur = [qc, ql];
    }
  }
  if (!meilleur) return null;
  const tx = (meilleur[0] + 0.5) * M.T - e.x;
  const ty = (meilleur[1] + 0.5) * M.T - e.y;
  const n = Math.hypot(tx, ty) || 1;
  return [tx / n, ty / n];
}

// Une place libre au hasard (loin des murs, à plus de `loin` px du héros)
export function placeLibre(m, loin = 0) {
  const M = m.salle.masque;
  const j = m.joueur;
  const places = [];
  for (let r = 2; r < M.ny - 1; r++)
    for (let c = 1; c < M.nx - 1; c++) {
      let ok = true;
      for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1; dc++) if (!solEn(M, c + dc, r + dr)) ok = false;
      if (!ok) continue;
      const x = (c + 0.5) * M.T;
      const y = (r + 0.5) * M.T;
      places.push([x, y, (m.joueurs ?? [{ joueur: j }]).every((P) => Math.hypot(x - P.joueur.x, y - P.joueur.y) > loin)]); // (loin de tous les héros)
    }
  const loins = places.filter((p) => p[2]);
  const p = hasard(loins.length ? loins : places);
  return [p[0] + (Math.random() - 0.5) * 8, p[1] + (Math.random() - 0.5) * 8];
}

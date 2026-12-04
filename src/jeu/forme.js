// Forme des salles (CONFIG.etage.formes) et collisions contre leurs murs.
//
// Une salle reste un rectangle de `largeur` × `hauteur` tuiles (30 × 20),
// fermé par ses murs ; sa forme y ajoute des blocs de mur (rectangles de
// tuiles). Les cases devant chaque porte restent toujours libres. Les blocs
// font au moins 6 tuiles de haut, pour que la face du mur (vue de trois
// quarts, ~81 px) tienne dedans sans recouvrir le sol derrière.
//
// - carre : sans bloc (la plus courante) ;
// - L : un coin en moins ;
// - couloir : une bande (horizontale ou verticale, dans le sens des portes),
//   avec une niche vers chaque porte de côté ;
// - croix : les quatre coins en moins ;
// - anneau : un gros bloc au milieu ;
// - piliers : quatre piliers.
//
// salle.masque = { nx, ny, T, sol: Uint8Array (1 = sol), murs: [[c0, r0, c1, r1]…] }

// Ouverture des portes : largeur (haut, bas) et hauteur (gauche, droite)
export const PORTE = { large: 32, haute: 40 };

const hasard = (liste) => liste[Math.floor(Math.random() * liste.length)];

// Blocs de mur [c0, r0, c1, r1] (tuiles, bornes comprises), pour 30 × 20
const FORMES = {
  carre: () => [],
  // (le coin s'arrête deux cases avant les portes du milieu : sinon le mur
  // vient rogner le cadre de la porte)
  L: () => [hasard([[0, 0, 11, 6], [18, 0, 29, 6], [0, 13, 11, 19], [18, 13, 29, 19]])],
  couloir: (p) => {
    const h = (p.gauche ? 1 : 0) + (p.droite ? 1 : 0);
    const v = (p.haut ? 1 : 0) + (p.bas ? 1 : 0);
    const horizontal = h > v || (h === v && Math.random() < 0.5);
    if (horizontal) {
      return [
        ...(p.haut ? [[0, 0, 11, 5], [18, 0, 29, 5]] : [[0, 0, 29, 5]]),
        ...(p.bas ? [[0, 14, 11, 19], [18, 14, 29, 19]] : [[0, 14, 29, 19]]),
      ];
    }
    return [
      ...(p.gauche ? [[0, 0, 8, 6], [0, 13, 8, 19]] : [[0, 0, 8, 19]]),
      ...(p.droite ? [[21, 0, 29, 6], [21, 13, 29, 19]] : [[21, 0, 29, 19]]),
    ];
  },
  croix: () => [[0, 0, 9, 5], [20, 0, 29, 5], [0, 14, 9, 19], [20, 14, 29, 19]],
  anneau: () => [[11, 7, 18, 12]],
  piliers: () => [[6, 3, 8, 8], [21, 3, 23, 8], [6, 12, 8, 17], [21, 12, 23, 17]],
};
// Formes qui gardent le milieu libre (objets des trésors)
const AVEC_MILIEU = ['carre', 'L', 'croix', 'piliers'];

// Tire la forme d'une salle selon son type (poids : CONFIG.etage.formes)
export function choisirForme(cfg, type) {
  if (type === 'depart' || type === 'boss') return 'carre';
  const poids = Object.entries(cfg.etage.formes).filter(([f]) => type === 'combat' || AVEC_MILIEU.includes(f));
  let x = Math.random() * poids.reduce((n, [, p]) => n + p, 0);
  for (const [f, p] of poids) if ((x -= p) < 0) return f;
  return 'carre';
}

export function creerMasque(cfg, forme, portes) {
  const nx = cfg.salle.largeur;
  const ny = cfg.salle.hauteur;
  const murs = (FORMES[forme] ?? FORMES.carre)(portes);
  const sol = new Uint8Array(nx * ny).fill(1);
  for (const [c0, r0, c1, r1] of murs) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) sol[r * nx + c] = 0;
  return { nx, ny, T: cfg.salle.tuile, forme, sol, murs };
}

export const solEn = (masque, c, r) => c >= 0 && r >= 0 && c < masque.nx && r < masque.ny && masque.sol[r * masque.nx + c] === 1;

// Le point (x, y) est-il dans un mur ? Hors du rectangle, seule l'embrasure
// d'une porte ouverte est libre.
export function murEn(m, x, y) {
  const S = m.salle;
  const { W, H } = S;
  const M = S.masque;
  if (x >= 0 && y >= 0 && x < W && y < H) return !!M && M.sol[Math.floor(y / M.T) * M.nx + Math.floor(x / M.T)] !== 1;
  const ouverte = (c) => S.portes?.some((p) => p.cote === c && p.ouverture > 0.8);
  if (x >= 0 && x < W) {
    if (Math.abs(x - W / 2) >= PORTE.large / 2) return true;
    if (y < 0) return !(ouverte('haut') && y > -40);
    return !(ouverte('bas') && y < H + 40);
  }
  if (y >= 0 && y < H) {
    if (Math.abs(y - H / 2) >= PORTE.haute / 2) return true;
    if (x < 0) return !(ouverte('gauche') && x > -40);
    return !(ouverte('droite') && x < W + 40);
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
  if (!M || M.forme === 'carre' || voit(m, e.x, e.y, j.x, j.y, r)) return null;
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

// Salles « ville en ruine » (CONFIG.ruine) : le décor (masque.decor =
// 'ruine' : asphalte, trottoirs et murs de briques, rendu/sol-ruine.js) et
// les obstacles, posés une fois pour toutes quand l'étage est tiré.
// Les services de la tour de bureaux (CONFIG.archives…) se posent de la même
// façon : amenagerRuine(cfg, s, 'archives') ; leurs meubles viennent du pack
// `pack` de leur réglage (bureau3d : scripts/extraire-bureau3d.py).
//
// Un obstacle occupe des cases du masque de la salle : elles passent à 2
// (« obstacle ») et arrêtent alors héros, ennemis et balles comme un mur
// (forme.js : murEn, solEn ne laissent passer que le sol, 1), mais se
// dessinent comme du sol (le modèle 3D est posé dessus) et ne comptent pas
// comme du dehors. Les ennemis contournent (forme.js : chemin).
//
// Chaque obstacle est un meuble de la salle (descr.meubles, sorte
// 'obstacle') : { modele, x, y (milieu de sa base, px), lacet, echelle,
// cases [c0, r0, colonnes, rangées], pied (sa base à l'écran, pour l'ombre),
// tri (y pour trier avec les personnages), pack (ses modèles : 'ruine',
// 'bureau3d') }. Il n'a pas de `bloc` : ce sont
// ses cases qui arrêtent (jeu/planque.js, bloquerMeubles, ne le voit pas).

import { TAILLES_BUREAU3D } from './tailles-bureau3d.js';

// Taille des modèles (blocs de 16 px : x, hauteur, z), sortie de
// scripts/extraire-ruine.py ; `ECHELLES` : réduits à l'écran
export const TAILLES_RUINE = {
  sacs: [2.678, 0.995, 0.43],
  sacsCoin: [2.187, 1.0, 2.379],
  barriere: [3.36, 1.104, 0.768],
  barricade: [3.72, 2.034, 1.69],
  pneus: [1.452, 0.819, 1.115],
  baril: [0.756, 1.116, 0.756],
  barils: [1.536, 1.056, 1.749],
  benne: [2.76, 2.893, 2.246],
  voiture: [5.742, 1.78, 2.448],
  voitureBrulee: [5.742, 1.812, 2.448],
  distributeur: [1.236, 2.292, 0.936],
  generateur: [1.86, 1.783, 1.068],
  munitions: [0.984, 0.48, 0.54],
  cantine: [1.176, 0.545, 0.666],
  gravats: [3.162, 1.509, 2.653],
  arbre: [4.571, 6.371, 3.604],
};
// Ce qui change d'un décor à l'autre (la ruine ici ; les autres : leur
// réglage, CONFIG.archives…) : `tailles` ; `echelles` (réduits à l'écran) ;
// `tournants` : ceux qu'on peut aussi poser en travers (quart de tour) ;
// `compagnons` : petits objets posés contre un obstacle (un groupe : barils,
// pneus, caisses…) ; `tronc` : ceux dont seul le tronc arrête (une case)
const RUINE = {
  pack: 'ruine',
  echelles: { arbre: 0.7, benne: 0.85 },
  tournants: ['voiture', 'voitureBrulee'], // (les sacs de sable, vus par la tranche, ne se lisaient pas)
  compagnons: { baril: 2, pneus: 1.5, munitions: 1, cantine: 1 },
  tronc: ['arbre'],
};
const TAILLES = { ruine: TAILLES_RUINE, bureau3d: TAILLES_BUREAU3D };
let TAILLES_DECOR = TAILLES_RUINE;
let ECHELLES = {};
let TOURNANTS = new Set();
let COMPAGNONS = {};
let TRONC = new Set();
// Le décor dont on pose les obstacles
function choisirDecor(R) {
  const D = { ...RUINE, ...R };
  if (R.pack && R.pack !== 'ruine') for (const k of ['echelles', 'tournants', 'compagnons', 'tronc']) D[k] = R[k] ?? (k === 'echelles' || k === 'compagnons' ? {} : []);
  TAILLES_DECOR = TAILLES[D.pack];
  ECHELLES = D.echelles;
  TOURNANTS = new Set(D.tournants);
  COMPAGNONS = D.compagnons;
  TRONC = new Set(D.tronc);
  return D;
}
const SOL3D = 0.745; // profondeur → px à l'écran (rendu/modele3d.js)

// Place prise par `nom` tourné de `quart` quarts de tour : px à l'écran
// (largeur, profondeur) et cases (colonnes, rangées)
function emprise(nom, quart) {
  const [tx, , tz] = TAILLES_DECOR[nom];
  const e = ECHELLES[nom] ?? 1;
  const l = (quart % 2 ? tz : tx) * e * 16;
  const p = (quart % 2 ? tx : tz) * e * 16 * SOL3D;
  if (TRONC.has(nom)) return { l, p, cols: 1, rows: 1 };
  return { l, p, cols: Math.max(1, Math.round(l / 16)), rows: Math.max(1, Math.round(p / 16)) };
}

function tirer(poids) {
  let x = Math.random() * Object.values(poids).reduce((a, b) => a + b, 0);
  for (const [k, p] of Object.entries(poids)) if ((x -= p) < 0) return k;
  return Object.keys(poids)[0];
}

// Cases à garder libres : devant chaque porte possible, au milieu de chaque
// côté de module (la salle de départ ne connaît pas encore les siennes), le
// milieu (trappe, cartons des trésors) et l'arrivée par la trappe de la planque
let MODULE = [20, 13];
function reservee(M, c, r) {
  const cx = M.nx / 2;
  const cy = M.ny / 2;
  const dx = Math.abs(c + 0.5 - cx);
  const dy = Math.abs(r + 0.5 - cy);
  const [MX, MY] = MODULE;
  const mx = Math.abs(((c + 0.5) % MX) - MX / 2);
  const my = Math.abs(((r + 0.5) % MY) - MY / 2);
  if (mx <= 4 && (r < 7 || r >= M.ny - 7)) return true;
  if (my <= 4 && (c < 7 || c >= M.nx - 7)) return true;
  if (dx <= 6 && dy <= 4) return true;
  return dx <= 3 && Math.abs(r + 0.5 - M.ny * 0.72) <= 3;
}

// Fait de la salle `s` (masque déjà tiré) une salle en ruine : décor, et
// obstacles (pas dans la salle du boss : son arène reste nue au milieu)
export function amenagerRuine(cfg, s, decor = 'ruine') {
  const R = cfg[decor];
  const D = choisirDecor(R);
  const M = s.masque;
  MODULE = cfg.salle.module;
  M.decor = decor;
  const sol = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] === 1;
  const obstacles = [];
  // Pas trop de fois le même modèle, ni deux pareils l'un près de l'autre
  const permis = (nom, x, y, max) => {
    const memes = obstacles.filter((o) => o.modele === nom);
    return memes.length < max && memes.every((o) => Math.hypot(o.x - x, o.y - y) >= R.ecart * 16);
  };
  const poser = (nom, quart, c0, r0, E, x, y) => {
    const T = TRONC.has(nom);
    // (l'arbre : sa case au pied du tronc, au milieu de sa base)
    const cc = T ? Math.floor(x / 16) : c0;
    const rr = T ? Math.floor(y / 16) : r0;
    for (let r = rr; r < rr + E.rows; r++) for (let c = cc; c < cc + E.cols; c++) M.sol[r * M.nx + c] = 2;
    obstacles.push({
      sorte: 'obstacle',
      pack: D.pack,
      modele: nom,
      x,
      y,
      lacet: (quart * Math.PI) / 2,
      echelle: ECHELLES[nom] ?? 1,
      cases: [cc, rr, E.cols, E.rows],
      // (l'arbre : l'ombre au pied du tronc, pas sous toutes ses branches)
      pied: T ? [x - 10, y - 4, x + 10, y + 4] : [x - E.l / 2, y - E.p / 2, x + E.l / 2, y + E.p / 2],
      tri: T ? y + E.p * 0.2 : (rr + E.rows) * 16 - 0.5,
    });
  };
  // Décor contre le mur du haut : collé au mur, de face
  const nb = R.bords[0] + Math.floor(Math.random() * (R.bords[1] - R.bords[0] + 1));
  let arbres = 0;
  for (let k = 0, essais = 0; k < nb && essais < 200; essais++) {
    const nom = tirer(R.poidsBords);
    if (TRONC.has(nom) && arbres >= 1) continue; // (un arbre par salle au plus)
    const E = emprise(nom, 0);
    const c0 = 1 + Math.floor(Math.random() * (M.nx - E.cols - 1));
    // Première rangée où tout est du sol, avec un mur juste au-dessus
    let r0 = -1;
    for (let r = 0; r < M.ny - E.rows && r0 < 0; r++) {
      let ok = true;
      for (let c = c0; c < c0 + E.cols && ok; c++) if (!sol(c, r) || sol(c, r - 1)) ok = false;
      if (ok) r0 = r;
    }
    if (r0 < 0) continue;
    const x = (c0 + E.cols / 2) * 16;
    const y = r0 * 16 + E.p / 2 + 1;
    if (!permis(nom, x, y, R.parModele)) continue;
    const T = TRONC.has(nom) ? [Math.floor(x / 16), Math.floor(y / 16)] : null;
    const [ca, ra] = T ?? [c0, r0];
    let ok = true;
    for (let r = ra - 1; r <= ra + E.rows && ok; r++)
      for (let c = ca - 1; c <= ca + E.cols && ok; c++) {
        if (r < ra || r >= ra + E.rows || c < ca || c >= ca + E.cols) {
          if (M.sol[r * M.nx + c] === 2) ok = false; // (pas collé à un autre)
        } else if (!sol(c, r) || reservee(M, c, r)) ok = false;
      }
    if (!ok) continue;
    poser(nom, 0, c0, r0, E, x, y);
    if (TRONC.has(nom)) arbres++;
    k++;
  }
  // Obstacles au milieu, `marge` cases libres tout autour (murs compris)
  if (s.type !== 'boss') {
    let cases = 0;
    for (let i = 0; i < M.nx * M.ny; i++) if (M.sol[i] === 1) cases++;
    const n = Math.round((cases / 1000) * R.milieu * (0.75 + Math.random() * 0.5));
    const g = R.marge;
    for (let k = 0, essais = 0; k < n && essais < 400; essais++) {
      const nom = tirer(R.poidsMilieu);
      const quart = TOURNANTS.has(nom) && Math.random() < 0.35 ? 1 : Math.random() < 0.5 ? 0 : 2;
      const E = emprise(nom, quart);
      const c0 = g + Math.floor(Math.random() * (M.nx - E.cols - 2 * g));
      const r0 = g + Math.floor(Math.random() * (M.ny - E.rows - 2 * g));
      let ok = true;
      for (let r = r0 - g; r < r0 + E.rows + g && ok; r++)
        for (let c = c0 - g; c < c0 + E.cols + g && ok; c++) {
          if (!sol(c, r)) ok = false;
          else if (r >= r0 && r < r0 + E.rows && c >= c0 && c < c0 + E.cols && reservee(M, c, r)) ok = false;
        }
      if (!ok || !permis(nom, (c0 + E.cols / 2) * 16, (r0 + E.rows / 2) * 16, R.parModele)) continue;
      poser(nom, quart, c0, r0, E, (c0 + E.cols / 2) * 16, (r0 + E.rows / 2) * 16);
      k++;
      // Un ou deux petits objets collés contre lui (ils font groupe : la
      // marge vaut autour du groupe)
      const groupe = new Set();
      for (let r = r0; r < r0 + E.rows; r++) for (let c = c0; c < c0 + E.cols; c++) groupe.add(r * M.nx + c);
      for (let n2 = Math.random() < R.groupes ? 1 + (Math.random() < 0.4 ? 1 : 0) : 0, e2 = 0; n2 > 0 && e2 < 12; e2++) {
        const petit = tirer(COMPAGNONS);
        const cote = Math.floor(Math.random() * 3);
        const c = cote === 0 ? c0 - 1 : cote === 1 ? c0 + E.cols : c0 + Math.floor(Math.random() * E.cols);
        const r = cote === 2 ? r0 + E.rows : r0 + Math.floor(Math.random() * E.rows);
        let ok2 = !reservee(M, c, r) && sol(c, r);
        for (let rr = r - g; rr <= r + g && ok2; rr++) for (let cc = c - g; cc <= c + g && ok2; cc++) if (!sol(cc, rr) && !groupe.has(rr * M.nx + cc)) ok2 = false;
        if (!ok2 || !permis(petit, (c + 0.5) * 16, (r + 0.5) * 16, R.parPetit)) continue;
        const P = emprise(petit, 0);
        poser(petit, Math.random() < 0.5 ? 0 : 2, c, r, { ...P, cols: 1, rows: 1 }, (c + 0.5) * 16 + (Math.random() - 0.5) * 4, (r + 0.5) * 16);
        groupe.add(r * M.nx + c);
        n2--;
      }
    }
  }
  if (obstacles.length) M.obstacles = true;
  (s.meubles ??= []).push(...obstacles);
}

// La salle de pause (salle « repos », CONFIG.sallePause) : décor de la planque
// (papier peint, lambris, dalles beiges : masque.decor = 'pause') et meubles
// de bureau à des places fixes (`meubles` : [modèle, quart de tour, colonne,
// rangée, 'haut' | 'bas' : collé à ce mur]) ; chacun n'est posé que si ses
// cases sont du sol, loin des portes, et ne touche ni le fauteuil ni l'établi
// (déjà dans s.meubles). Ses cases arrêtent comme les obstacles de la ruine.
export function amenagerPause(cfg, s) {
  const R = cfg.sallePause;
  const D = choisirDecor({ pack: R.pack });
  const M = s.masque;
  M.decor = 'pause';
  const sol = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] === 1;
  // (devant une porte : 4 cases de part et d'autre, 5 de profondeur)
  const devant = (c, r) =>
    s.portes.some((p) => {
      const k = p.pos / M.T;
      if (p.cote === 'haut' || p.cote === 'bas') return Math.abs(c + 0.5 - k) < 4 && (p.cote === 'haut' ? r < 5 : r > M.ny - 6);
      return Math.abs(r + 0.5 - k) < 4 && (p.cote === 'gauche' ? c < 5 : c > M.nx - 6);
    });
  const autres = (s.meubles ?? []).filter((K) => K.bloc);
  const poses = [];
  for (const [nom, quart, c0, r0, mur] of R.meubles) {
    const E = emprise(nom, quart);
    const c = c0 < 0 ? M.nx + c0 - E.cols + 1 : c0; // (négatif : depuis la droite)
    const r = r0 < 0 ? M.ny + r0 - E.rows + 1 : r0;
    let ok = true;
    for (let rr = r; rr < r + E.rows && ok; rr++) for (let cc = c; cc < c + E.cols && ok; cc++) if (!sol(cc, rr) || devant(cc, rr)) ok = false;
    if (!ok) continue;
    const x = (c + E.cols / 2) * 16;
    const y = mur === 'haut' ? r * 16 + E.p / 2 + 1 : mur === 'bas' ? (r + E.rows) * 16 - E.p / 2 - 1 : (r + E.rows / 2) * 16;
    const boite = [x - E.l / 2 - 1, y - E.p / 2 - 1, x + E.l / 2 + 1, y + E.p / 2 + 1];
    if (autres.some((K) => K.bloc[0] < boite[2] && K.bloc[2] > boite[0] && K.bloc[1] < boite[3] && K.bloc[3] > boite[1])) continue;
    for (let rr = r; rr < r + E.rows; rr++) for (let cc = c; cc < c + E.cols; cc++) M.sol[rr * M.nx + cc] = 2;
    poses.push({
      sorte: 'obstacle',
      pack: D.pack,
      modele: nom,
      x,
      y,
      lacet: (quart * Math.PI) / 2,
      echelle: 1,
      cases: [c, r, E.cols, E.rows],
      pied: [x - E.l / 2, y - E.p / 2, x + E.l / 2, y + E.p / 2],
      tri: (r + E.rows) * 16 - 0.5,
    });
  }
  if (poses.length) M.obstacles = true;
  (s.meubles ??= []).push(...poses);
}

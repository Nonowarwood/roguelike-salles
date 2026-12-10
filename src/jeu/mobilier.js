// Le mobilier du casino (CONFIG.mobilier ; pour chaque zone, CONFIG.zones[i].mobilier) :
// des meubles du pack « Modern Interiors » de LimeZu (scripts/extraire-interieurs.py,
// rendu/mobilier.js), posés une fois pour toutes quand l'étage est tiré.
// - contre les murs (`mur`) : collés à une face de mur, de face (bornes
//   d'arcade, étagères du bar, plantes, fauteuils, vitrines…) ;
// - au milieu (`milieu`) : des tables qui couvrent (billards, guéridons ;
//   rien d'autre : plantes et vitrines n'ont rien à faire là), avec `marge`
//   cases libres tout autour ; pas dans les salles du boss, des trésors, du
//   coffre, de repos ni du croupier (leur milieu reste nu).
// Comme les obstacles de la ville en ruine (jeu/ruine.js), un meuble occupe
// des cases du masque (son emprise, au pied de son image : CONFIG.mobilier.pieces) ;
// elles passent à 2 et arrêtent héros, ennemis et balles ; les ennemis
// contournent. Son image dépasse vers le haut (sur la face du mur pour ceux
// qui y sont collés). Les cartons de couverture se posent ensuite, autour.
//
// meuble = { sorte: 'obstacle', pack: 'interieurs', modele, x (milieu de
// l'emprise), y (bas de l'emprise), cases, pied, tri }

import { masqueValide } from './forme.js';
import { zoneDe } from './zones.js';

function tirer(poids) {
  let x = Math.random() * Object.values(poids).reduce((a, b) => a + b, 0);
  for (const [k, p] of Object.entries(poids)) if ((x -= p) < 0) return k;
  return Object.keys(poids)[0];
}

// Les salles dont le milieu reste nu (leurs objets y sont, ou leur arène)
const MILIEU_NU = new Set(['boss', 'tresor', 'or', 'coffre', 'croupier', 'repos']);

// Cases à garder libres (comme jeu/ruine.js) : devant chaque porte possible,
// au milieu de chaque côté de module (la salle de départ ne connaît pas
// encore les siennes), le milieu (trappe, cartons des trésors) et l'arrivée
// par la trappe de la planque
function reservee(M, module, c, r) {
  const dx = Math.abs(c + 0.5 - M.nx / 2);
  const dy = Math.abs(r + 0.5 - M.ny / 2);
  const [MX, MY] = module;
  const mx = Math.abs(((c + 0.5) % MX) - MX / 2);
  const my = Math.abs(((r + 0.5) % MY) - MY / 2);
  if (mx <= 4 && (r < 7 || r >= M.ny - 7)) return true;
  if (my <= 4 && (c < 7 || c >= M.nx - 7)) return true;
  if (dx <= 6 && dy <= 4) return true;
  return dx <= 3 && Math.abs(r + 0.5 - M.ny * 0.72) <= 3;
}

// Meuble la salle `s` (masque déjà tiré) de l'étage `numero`
export function meublerCasino(cfg, s, numero) {
  const C = cfg.mobilier;
  const Z = zoneDe(cfg, numero)?.mobilier;
  if (!C?.actif || !Z) return;
  const M = s.masque;
  const T = M.T ?? cfg.salle.tuile;
  M.graineDecor = Math.floor(Math.random() * 1e9); // (les tableaux, les mêmes à chaque visite : rendu/mobilier.js)
  const module = cfg.salle.module;
  const sol = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] === 1;
  const dedans = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] >= 1; // (sol ou meuble : pas un mur)
  // Les cases des meubles déjà là (fauteuil et établi du repos, table du
  // croupier, cartons des trésors : posés à la boîte, pas dans le masque),
  // et une case autour
  const pris = new Set();
  const prendre = (x0, y0, x1, y1) => {
    for (let r = Math.floor(y0 / T) - 1; r <= Math.floor(y1 / T) + 1; r++) for (let c = Math.floor(x0 / T) - 1; c <= Math.floor(x1 / T) + 1; c++) pris.add(r * M.nx + c);
  };
  for (const K of s.meubles ?? []) {
    if (K.bloc) prendre(...K.bloc);
    else if (K.x != null && K.y != null) prendre(K.x - 16, K.y - 24, K.x + 16, K.y + 8);
  }
  const libre = (c, r) => sol(c, r) && !pris.has(r * M.nx + c) && !reservee(M, module, c, r);
  const poses = [];
  // (pas plus de `parModele` fois le même, ni deux pareils trop près)
  const permis = (nom, x, y) => {
    const memes = poses.filter((o) => o.modele === nom);
    return memes.length < C.parModele && memes.every((o) => Math.hypot(o.x - x, o.y - y) >= C.ecart * T);
  };
  const poser = (nom, c0, r0, [nc, nr]) => {
    for (let r = r0; r < r0 + nr; r++) for (let c = c0; c < c0 + nc; c++) M.sol[r * M.nx + c] = 2;
    const x = (c0 + nc / 2) * T;
    const y = (r0 + nr) * T;
    poses.push({
      sorte: 'obstacle',
      pack: 'interieurs',
      modele: nom,
      x,
      y,
      cases: [c0, r0, nc, nr],
      pied: [c0 * T + 1, r0 * T + 2, (c0 + nc) * T - 1, y - 1],
      tri: y - 0.5,
    });
  };
  const retirer = (o) => {
    const [c0, r0, nc, nr] = o.cases;
    for (let r = r0; r < r0 + nr; r++) for (let c = c0; c < c0 + nc; c++) M.sol[r * M.nx + c] = 1;
    poses.splice(poses.indexOf(o), 1);
  };

  // Contre les murs : `mur` [min, max] meubles par module de large
  const largeur = s.l ?? Math.max(1, Math.round(M.nx / module[0]));
  const nMur = Math.round(largeur * (C.mur[0] + Math.random() * (C.mur[1] - C.mur[0])));
  for (let k = 0, essais = 0; k < nMur && essais < 200; essais++) {
    const nom = tirer(Z.mur);
    const E = C.pieces[nom];
    if (!E) continue;
    const [nc, nr] = E;
    const c0 = 1 + Math.floor(Math.random() * (M.nx - nc - 1));
    // la première rangée où tout est du sol, avec un mur juste au-dessus
    let r0 = -1;
    for (let r = 0; r < M.ny - nr && r0 < 0; r++) {
      let ok = true;
      for (let c = c0; c < c0 + nc && ok; c++) if (!sol(c, r) || dedans(c, r - 1)) ok = false;
      if (ok) r0 = r;
    }
    if (r0 < 0) continue;
    let ok = permis(nom, (c0 + nc / 2) * T, (r0 + nr) * T);
    // son emprise libre et pas réservée, une case libre à gauche et à droite
    for (let r = r0; r < r0 + nr && ok; r++)
      for (let c = c0 - 1; c <= c0 + nc && ok; c++) {
        const dedans = c >= c0 && c < c0 + nc;
        if (dedans ? !libre(c, r) : M.sol[r * M.nx + c] === 2) ok = false;
      }
    // et une rangée libre devant (on passe entre lui et le reste)
    for (let c = c0; c < c0 + nc && ok; c++) if (!sol(c, r0 + nr)) ok = false;
    if (!ok) continue;
    poser(nom, c0, r0, E);
    k++;
  }

  // Au milieu : `milieu` meubles pour 1000 cases de sol, `marge` cases libres autour
  if (!MILIEU_NU.has(s.type) && Z.milieu) {
    let cases = 0;
    for (let i = 0; i < M.nx * M.ny; i++) if (M.sol[i] === 1) cases++;
    const n = Math.round((cases / 1000) * C.milieu * (0.75 + Math.random() * 0.5));
    const g = C.marge;
    for (let k = 0, essais = 0; k < n && essais < 300; essais++) {
      const nom = tirer(Z.milieu);
      const E = C.pieces[nom];
      if (!E) continue;
      const [nc, nr] = E;
      const c0 = g + Math.floor(Math.random() * (M.nx - nc - 2 * g));
      const r0 = g + 1 + Math.floor(Math.random() * (M.ny - nr - 2 * g - 1));
      let ok = permis(nom, (c0 + nc / 2) * T, (r0 + nr) * T);
      for (let r = r0 - g; r < r0 + nr + g && ok; r++)
        for (let c = c0 - g; c < c0 + nc + g && ok; c++) {
          if (!sol(c, r)) ok = false;
          else if (pris.has(r * M.nx + c)) ok = false;
          else if (r >= r0 && r < r0 + nr && c >= c0 && c < c0 + nc && reservee(M, module, c, r)) ok = false;
        }
      if (!ok) continue;
      poser(nom, c0, r0, E);
      // (il ne doit ni boucher une porte ni couper la salle en deux)
      if (!masqueValide(M, s.portes ?? [])) retirer(poses[poses.length - 1]);
      else k++;
    }
  }

  if (poses.length) M.obstacles = true;
  (s.meubles ??= []).push(...poses);
}

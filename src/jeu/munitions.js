// Munitions limitées (CONFIG.munitions) : chaque arme de la mallette porte sa
// réserve (o.reserve : balles hors chargeur ; absente = pleine). La recharge
// y puise ; l'arme de départ (rang 0) n'en manque jamais. Les caisses au sol
// (objets { sorte: 'munitions' | 'munitionsDemi' }) la remplissent.

import { nombre, particule } from './particules.js';

// Réserve pleine de l'arme `ref` (Infinity : l'arme de départ)
export function reserveMax(cfg, ref) {
  const A = cfg.armes[ref];
  if (!A || !A.rang) return Infinity;
  if (A.reserve != null) return A.reserve;
  const M = cfg.munitions;
  // (les effets du trait comptent : une balle qui explose vaut plus)
  const T = cfg.traits?.[A.nom] ?? {};
  const k = 1 + (T.explose?.part ?? 0) + (T.colle?.part ?? 0) + (T.eclate ? T.eclate.n * T.eclate.part : 0) + (T.feu ? T.feu.part * T.feu.duree * 0.5 : 0) + (T.chaine ? T.chaine.n * T.chaine.part : 0) + (T.jumelle ? 1 : 0) + (T.grenade ? T.grenade.part / T.grenade.tous : 0);
  const parBalle = Math.max(1, A.degats * (A.plombs ?? 1) * k);
  const n = (M.budget / parBalle) * (1 + M.parRang * (A.rang - 1));
  return Math.max(A.chargeur * M.min, Math.round(n));
}

// L'objet « arme » `ref` de la mallette (ou null)
const objetArme = (m, ref) => m.mallette?.objets.find((o) => o.sorte === 'arme' && o.ref === ref) ?? null;

// Balles en réserve de l'arme `ref` (Infinity : arme de départ ; une arme
// hors de la mallette, essayée à la planque : pleine)
export function reserve(m, ref) {
  const max = reserveMax(m.cfg, ref);
  if (max === Infinity) return Infinity;
  const o = objetArme(m, ref);
  return o?.reserve ?? max;
}

// Prend jusqu'à `n` balles de la réserve de `ref` : rend ce qui a été pris
export function puiser(m, ref, n) {
  const max = reserveMax(m.cfg, ref);
  if (max === Infinity) return n;
  const o = objetArme(m, ref);
  if (!o) return n; // (arme d'essai : sans compter)
  const r = o.reserve ?? max;
  const pris = Math.max(0, Math.min(n, r));
  o.reserve = r - pris;
  return pris;
}

// L'arme `ref` est à sec : chargeur et réserve vides
export const aSec = (m, ref) => (m.arme?.chargeurs[ref] ?? 0) <= 0 && reserve(m, ref) <= 0;

// Part de munitions qui reste à l'arme `ref` (chargeur compris), de 0 à 1
export function partMunitions(m, ref) {
  const max = reserveMax(m.cfg, ref);
  if (max === Infinity) return 1;
  return Math.min(1, ((m.arme?.chargeurs[ref] ?? 0) + reserve(m, ref)) / (max + m.cfg.armes[ref].chargeur));
}

// Remplit la réserve de l'objet arme `o` de `part` (1 : pleine) ; rend les balles ajoutées
function remplir(cfg, o, part) {
  const max = reserveMax(cfg, o.ref);
  if (max === Infinity) return 0;
  const r = o.reserve ?? max;
  const n = Math.min(max - r, Math.ceil(max * part));
  o.reserve = r + n;
  return n;
}

// Calibre de l'arme A (CONFIG.munitions.noms : la boîte qui la recharge)
export function calibreDe(A) {
  if (!A) return 'poing';
  if (A.calibre) return A.calibre;
  if (A.son === 'plasma') return 'plasma';
  if ((A.plombs ?? 1) > 1) return 'chevrotine';
  if (A.sniper || (A.famille === 'fusil' && A.son === 'lourd')) return 'gros';
  if (A.famille === 'pm') return 'pm';
  if (A.famille === 'fusil') return 'fusil';
  return 'poing';
}

// Armes de la mallette qui ont une réserve (ni l'arme de départ ni celles à énergie)
const armesAReserve = (m) => m.mallette.objets.filter((p) => p.sorte === 'arme' && reserveMax(m.cfg, p.ref) !== Infinity);
const manque = (m, p) => 1 - (p.reserve ?? reserveMax(m.cfg, p.ref)) / reserveMax(m.cfg, p.ref);

// Calibre d'une caisse pleine qui tombe : celui de l'arme en main si elle
// en manque, sinon de celle qui en manque le plus, sinon d'une arme de la
// mallette au hasard ; null (rien à recharger) : celui de l'arme en main
// au moment de la ramasser
export function calibreVoulu(m) {
  const armes = armesAReserve(m);
  if (!armes.length) return null;
  const cal = (p) => calibreDe(m.cfg.armes[p.ref]);
  const enMain = armes.find((p) => p.ref === m.arme?.choix && manque(m, p) > 0);
  if (enMain) return cal(enMain);
  const pire = armes.filter((p) => manque(m, p) > 0).sort((a, b) => manque(m, b) - manque(m, a))[0];
  return cal(pire ?? armes[Math.floor(Math.random() * armes.length)]);
}

// Boîte dessinée d'une caisse (rendu/dessin.js, rendu/planque.js) : son
// calibre, sinon celui de l'arme en main ; `toutes` pour la demi-caisse
export const calibreCaisse = (m, o) => (o.sorte === 'munitionsDemi' ? 'toutes' : o.ref ?? calibreDe(m.cfg.armes[m.arme?.choix]));

// Ramasse une caisse : rend [texte, couleur] (ou null : personne n'en a besoin, on la laisse)
export function ramasserMunitions(m, o) {
  const armes = armesAReserve(m);
  const C = m.cfg.munitions.couleur;
  if (o.sorte === 'munitionsDemi') {
    if (!armes.some((p) => manque(m, p) > 0)) return null;
    for (const p of armes) remplir(m.cfg, p, m.cfg.munitions.demi.part);
    return ['+MUNITIONS (TOUTES)', C];
  }
  // Caisse d'un calibre : toutes les armes de ce calibre qui en manquent
  if (o.ref) {
    const cibles = armes.filter((p) => calibreDe(m.cfg.armes[p.ref]) === o.ref && manque(m, p) > 0);
    if (!cibles.length) return null;
    for (const p of cibles) remplir(m.cfg, p, 1);
    return [`+${m.cfg.munitions.noms?.[o.ref] ?? 'MUNITIONS'}`, C];
  }
  // Caisse sans calibre : l'arme en main, sinon celle qui en a le plus besoin
  const enMain = armes.find((p) => p.ref === m.arme.choix && manque(m, p) > 0);
  const cible = enMain ?? armes.filter((p) => manque(m, p) > 0).sort((a, b) => manque(m, b) - manque(m, a))[0];
  if (!cible) return null;
  remplir(m.cfg, cible, 1);
  return [`${m.cfg.armes[cible.ref].nom.toUpperCase()} : PLEIN`, C];
}

// Une caisse de munitions posée en (x, y) dans la salle actuelle (demi : une
// demi-caisse ; pleine : du calibre qu'il faut, cf. calibreVoulu)
export function poserCaisse(m, x, y, demi = false) {
  const S = m.salle;
  const d = S.descr;
  const o = { sorte: demi ? 'munitionsDemi' : 'munitions', ref: demi ? null : calibreVoulu(m), x, y, dx: x - S.W / 2, dy: y - S.H / 2, t: Math.random() * 3 };
  d.objets.push(o);
  m.objets = d.objets;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    particule(m, { x, y: y - 6, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50 - 20, vie: 0.4, couleur: k % 2 ? m.cfg.munitions.couleur : '#ffffff', frein: 4 });
  }
  return o;
}

// Salle de combat vidée : une caisse au hasard (la chance monte à chaque
// salle sans caisse). Rend true si une caisse tombe.
export function tirerCaisse(m) {
  const M = m.cfg.munitions;
  const sans = m.etage.sansCaisse ?? 0;
  if (Math.random() >= M.chance + M.manque * sans) {
    m.etage.sansCaisse = sans + 1;
    return null;
  }
  m.etage.sansCaisse = 0;
  return Math.random() < M.demiPart ? 'demi' : 'pleine';
}

// Arme à sec : on passe à la suivante qui a des balles (rend son ref, ou null)
export function armeSuivanteChargee(m, portees, choix) {
  const k = portees.indexOf(choix);
  for (let i = 1; i <= portees.length; i++) {
    const ref = portees[(k + i) % portees.length];
    if (ref !== choix && !aSec(m, ref)) return ref;
  }
  return null;
}

export function direASec(m) {
  const j = m.joueur;
  nombre(m, j.x, j.y - 34, 'A SEC', '#ff4d5e');
}

// La mallette (CONFIG.mallette) : l'inventaire du héros, façon attaché-case.
// Une grille de l × h cases ; chaque objet y occupe un rectangle (sa `place`,
// tournée d'un quart de tour ou non). Les armes portées sont celles de la
// mallette, dans l'ordre de lecture (touches 1 à 9) ; les soins s'utilisent
// depuis la mallette.
//
// m.mallette = { l, h, objets: [{ sorte: 'arme' | 'soin', ref, x, y, tourne }] }
// (ref : numéro de l'arme dans CONFIG.armes, ou clé de CONFIG.soins)
//
// Mallette ouverte (le jeu est figé) : état E = { tenu, curseur, dehors,
// message, sol } — `tenu` : l'objet qu'on déplace ({ o, source: 'sol' |
// 'mallette', ox, oy (case saisie dans l'objet), origine, objetSol }) ;
// `curseur` : la case visée ; `dehors` : le curseur est hors de la mallette
// (y lâcher un objet le pose au sol). Les fonctions d'action rendent le nom
// du son à jouer.

import { particule, nombre } from './particules.js';
import { statsAtouts, prendreAtout } from './atouts.js';

export function creerMallette(cfg) {
  const M = cfg.mallette;
  const mal = { l: M.colonnes, h: M.rangees, objets: [] };
  for (const nom of M.depart) {
    const i = cfg.armes.findIndex((A) => A.nom === nom);
    if (i >= 0) ranger(cfg, mal, { sorte: 'arme', ref: i });
  }
  return mal;
}

export const fiche = (cfg, o) => (o.sorte === 'arme' ? cfg.armes[o.ref] : o.sorte === 'accessoire' ? cfg.accessoires[o.ref] : cfg.soins[o.ref]);

// Accessoires montés sur l'arme `ref` (celle de la mallette, ou celle tenue) :
// { emplacement: ref de l'accessoire }
export function accessoiresArme(m, ref, E = null) {
  const o = m.mallette.objets.find((p) => p.sorte === 'arme' && p.ref === ref) ?? (E?.tenu?.o.sorte === 'arme' && E.tenu.o.ref === ref ? E.tenu.o : null);
  return o?.accessoires ?? {};
}

// L'objet « arme » `ref` de la mallette (ou celui qu'on tient), ou null
const objetArme = (m, ref, E) => m.mallette.objets.find((p) => p.sorte === 'arme' && p.ref === ref) ?? (E?.tenu?.o.sorte === 'arme' && E.tenu.o.ref === ref ? E.tenu.o : null);
export const niveauArme = (m, ref, E = null) => objetArme(m, ref, E)?.niveau ?? 1;

// Fiche de l'arme `ref` avec ses accessoires montés, son niveau (l'établi :
// CONFIG.etabli) et les atouts de l'équipe (jeu/atouts.js) ; une copie si besoin
const FACTEURS = ['dispersion', 'cadence', 'maintenu', 'recharge', 'chargeur', 'vitesseBalle', 'portee', 'degats', 'secousse', 'recul'];
export function statsArme(m, ref, E = null) {
  const A = m.cfg.armes[ref];
  const acc = Object.values(accessoiresArme(m, ref, E));
  const niv = niveauArme(m, ref, E) - 1;
  let S = A;
  if (acc.length || niv > 0) {
    S = { ...A };
    for (const r of acc) {
      const F = m.cfg.accessoires[r];
      for (const k of FACTEURS) if (F[k] != null) S[k] *= F[k];
    }
    // Niveau de l'arme : chaque niveau au-dessus du 1er (CONFIG.etabli.parNiveau)
    if (niv > 0) {
      const N = m.cfg.etabli.parNiveau;
      S.degats *= 1 + N.degats * niv;
      S.cadence /= 1 + N.cadence * niv;
      S.maintenu /= 1 + N.cadence * niv;
      S.chargeur *= 1 + N.chargeur * niv;
      S.recharge /= 1 + N.recharge * niv;
    }
    S.chargeur = Math.ceil(S.chargeur);
  }
  return statsAtouts(m, S);
}

// Un accessoire au hasard (selon leurs `poids`)
export function accessoireAuHasard(cfg) {
  const L = Object.entries(cfg.accessoires);
  let r = Math.random() * L.reduce((t, [, F]) => t + (F.poids ?? 1), 0);
  for (const [ref, F] of L) if ((r -= F.poids ?? 1) < 0) return ref;
  return L[0][0];
}

// Raison pour laquelle l'accessoire `ref` ne se monte pas sur l'arme (ou null)
export const refusAccessoire = (cfg, ref, arme) => (cfg.accessoires[ref].pasSniper && cfg.armes[arme].sniper ? 'PAS SUR UN SNIPER' : null);

// Largeur et hauteur (en cases) de l'objet, tourné ou non
export function dims(cfg, o, tourne = o.tourne) {
  const p = fiche(cfg, o).place;
  return tourne ? [p[1], p[0]] : [p[0], p[1]];
}

// Objets de la mallette qui chevauchent le rectangle (x, y, l, h)
function sous(cfg, mal, x, y, l, h, sauf) {
  return mal.objets.filter((p) => {
    if (p === sauf) return false;
    const [pl, ph] = dims(cfg, p);
    return p.x < x + l && x < p.x + pl && p.y < y + h && y < p.y + ph;
  });
}

const dedans = (mal, x, y, l, h) => x >= 0 && y >= 0 && x + l <= mal.l && y + h <= mal.h;

export function peutPoser(cfg, mal, o, x, y, tourne = o.tourne) {
  const [l, h] = dims(cfg, o, tourne);
  return dedans(mal, x, y, l, h) && !sous(cfg, mal, x, y, l, h, o).length;
}

// Range l'objet à la première place libre (dans l'ordre de lecture, droit puis tourné)
export function ranger(cfg, mal, o) {
  for (const tourne of [false, true])
    for (let y = 0; y < mal.h; y++)
      for (let x = 0; x < mal.l; x++)
        if (peutPoser(cfg, mal, o, x, y, tourne)) {
          Object.assign(o, { x, y, tourne });
          mal.objets.push(o);
          return true;
        }
  return false;
}

// Première place où l'objet tiendrait (sans le ranger) : [x, y, tourne] ou null
export function placeLibre(cfg, mal, o) {
  for (const tourne of [false, true])
    for (let y = 0; y < mal.h; y++) for (let x = 0; x < mal.l; x++) if (peutPoser(cfg, mal, o, x, y, tourne)) return [x, y, tourne];
  return null;
}

export function objetEn(cfg, mal, cx, cy) {
  return mal.objets.find((p) => {
    const [l, h] = dims(cfg, p);
    return cx >= p.x && cx < p.x + l && cy >= p.y && cy < p.y + h;
  });
}

// Armes portées (numéros dans CONFIG.armes), dans l'ordre de lecture
export const armesDe = (m) =>
  m.mallette.objets
    .filter((o) => o.sorte === 'arme')
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((o) => o.ref);

export const casesPrises = (cfg, mal) => mal.objets.reduce((n, o) => n + dims(cfg, o)[0] * dims(cfg, o)[1], 0);

// Extension : les cases de CONFIG.mallette.agrandir, à tour de rôle (des
// colonnes, puis une rangée…), jusqu'au maximum. Rend false si elle est au maximum.
export function agrandir(cfg, mal) {
  const M = cfg.mallette;
  const [ml, mh] = M.max;
  mal.extensions ??= 0;
  for (let essai = 0; essai < M.agrandir.length; essai++) {
    const [dl, dh] = M.agrandir[(mal.extensions + essai) % M.agrandir.length];
    const l = Math.min(ml, mal.l + dl);
    const h = Math.min(mh, mal.h + dh);
    if (l !== mal.l || h !== mal.h) {
      mal.l = l;
      mal.h = h;
      mal.extensions += essai + 1;
      return true;
    }
  }
  return false;
}

// Modèle de la mallette selon sa largeur (CONFIG.mallette.modeles)
export const modele = (cfg, mal) => cfg.mallette.modeles.filter((M) => mal.l >= M.colonnes).at(-1);

// Pose un objet au sol, aux pieds du héros (il reste dans la salle)
function deposer(m, o) {
  const j = m.joueur;
  const S = m.salle;
  const n = S.descr.objets.length;
  const a = n * 2.4;
  const ob = { sorte: o.sorte, ref: o.ref, dx: j.x - S.W / 2 + Math.cos(a) * 6, dy: j.y - S.H / 2 + 4 + Math.sin(a) * 3, t: Math.random() * 3 };
  if (o.niveau > 1) ob.niveau = o.niveau; // (l'arme garde son niveau, et ses accessoires)
  if (o.accessoires) ob.accessoires = o.accessoires;
  ob.x = S.W / 2 + ob.dx;
  ob.y = S.H / 2 + ob.dy;
  S.descr.objets.push(ob);
  m.objets = S.descr.objets;
}

const dire = (E, texte, couleur = '#ff4d5e') => (E.message = { texte, couleur, t: 1.6 });

// Dernière arme : on ne peut pas s'en séparer
const derniereArme = (m, o) => o.sorte === 'arme' && m.mallette.objets.filter((p) => p.sorte === 'arme' && p !== o).length === 0;

// Ouvre la mallette ; `sol` : l'objet posé au sol qu'on prend (ou null).
// L'objet ramassé est tenu, le curseur sur la première place où il tient.
export function ouvrirMallette(m, sol = null) {
  if (sol?.sorte === 'atout') sol = null; // (une carte ne va pas dans la mallette)
  const E = { tenu: null, curseur: [0, 0], dehors: false, message: null, sol };
  const cfg = m.cfg;
  if (sol) {
    const o = { sorte: sol.sorte, ref: sol.ref, x: 0, y: 0, tourne: false };
    if (sol.niveau > 1) o.niveau = sol.niveau;
    if (sol.accessoires) o.accessoires = sol.accessoires;
    const p = placeLibre(cfg, m.mallette, o);
    if (p) o.tourne = p[2];
    const [l, h] = dims(cfg, o);
    E.tenu = { o, source: 'sol', ox: Math.floor((l - 1) / 2), oy: Math.floor((h - 1) / 2), objetSol: sol };
    E.curseur = p ? [p[0] + E.tenu.ox, p[1] + E.tenu.oy] : [0, 0];
    if (!p) dire(E, 'PAS DE PLACE : FAIS DU VIDE', '#f4d58d');
  } else {
    const ici = m.mallette.objets.find((o) => o.sorte === 'arme' && o.ref === m.arme.choix);
    if (ici) E.curseur = [ici.x, ici.y];
  }
  return E;
}

// Coin haut-gauche de l'objet tenu, d'après le curseur
export const coinTenu = (E) => [E.curseur[0] - E.tenu.ox, E.curseur[1] - E.tenu.oy];

// Mélange de deux herbes (CONFIG.melanges, dans un sens ou dans l'autre), ou null
export function melange(cfg, a, b) {
  if (a?.sorte !== 'soin' || b?.sorte !== 'soin') return null;
  const M = cfg.melanges.find(([x, y]) => (x === a.ref && y === b.ref) || (x === b.ref && y === a.ref));
  return M ? M[2] : null;
}

// Ce que ferait un clic : 'poser', 'echanger' (avec `autre`), 'combiner'
// (avec `autre`, en `resultat`), 'jeter', 'bloque', 'prendre', null
export function apercu(m, E) {
  const cfg = m.cfg;
  const mal = m.mallette;
  if (!E.tenu) {
    if (E.dehors) return { action: null };
    const o = objetEn(cfg, mal, E.curseur[0], E.curseur[1]);
    return { action: o ? 'prendre' : null, objet: o };
  }
  if (E.dehors) return { action: E.tenu.source === 'sol' ? 'laisser' : derniereArme(m, E.tenu.o) ? 'bloque' : 'jeter' };
  const o = E.tenu.o;
  const [x, y] = coinTenu(E);
  const [l, h] = dims(cfg, o);
  if (!dedans(mal, x, y, l, h)) return { action: 'bloque', x, y };
  const gene = sous(cfg, mal, x, y, l, h, o);
  if (!gene.length) return { action: 'poser', x, y };
  if (gene.length === 1) {
    const r = melange(cfg, o, gene[0]);
    if (r) return { action: 'combiner', x, y, autre: gene[0], resultat: r };
    if (o.sorte === 'accessoire' && gene[0].sorte === 'arme') {
      const raison = refusAccessoire(cfg, o.ref, gene[0].ref);
      return raison ? { action: 'bloque', x, y, raison } : { action: 'combiner', x, y, autre: gene[0], monter: true };
    }
    return { action: 'echanger', x, y, autre: gene[0] };
  }
  return { action: 'bloque', x, y };
}

function poserTenu(m, E, x, y) {
  const T = E.tenu;
  Object.assign(T.o, { x, y });
  m.mallette.objets.push(T.o);
  if (T.source === 'sol') {
    // Pris pour de bon : il quitte le sol de la salle
    const d = m.salle.descr;
    d.objets = d.objets.filter((p) => p !== T.objetSol);
    m.objets = d.objets;
    E.sol = null;
    if (T.o.sorte === 'arme') dire(E, `${fiche(m.cfg, T.o).nom} : ARME ${armesDe(m).indexOf(T.o.ref) + 1}`, m.cfg.interface.vert);
  }
  E.tenu = null;
}

// Clic gauche / Entrée
export function actionMallette(m, E) {
  const cfg = m.cfg;
  const A = apercu(m, E);
  switch (A.action) {
    case 'prendre': {
      const o = A.objet;
      m.mallette.objets = m.mallette.objets.filter((p) => p !== o);
      E.tenu = { o, source: 'mallette', ox: E.curseur[0] - o.x, oy: E.curseur[1] - o.y, origine: { x: o.x, y: o.y, tourne: o.tourne } };
      return 'menu';
    }
    case 'poser':
      poserTenu(m, E, A.x, A.y);
      return 'ramasse';
    case 'echanger': {
      const autre = A.autre;
      m.mallette.objets = m.mallette.objets.filter((p) => p !== autre);
      poserTenu(m, E, A.x, A.y);
      const [l, h] = dims(cfg, autre);
      E.tenu = { o: autre, source: 'mallette', ox: Math.min(l - 1, Math.max(0, E.curseur[0] - autre.x)), oy: Math.min(h - 1, Math.max(0, E.curseur[1] - autre.y)), origine: { x: autre.x, y: autre.y, tourne: autre.tourne } };
      return 'ramasse';
    }
    case 'combiner': {
      // Les deux herbes deviennent le mélange, à la place de celle du dessous
      // (ou ailleurs s'il n'y tient pas, ou au sol)
      const autre = A.autre;
      const T = E.tenu;
      if (T.source === 'sol') {
        const d = m.salle.descr;
        d.objets = d.objets.filter((p) => p !== T.objetSol);
        m.objets = d.objets;
        E.sol = null;
      }
      if (A.monter) {
        // L'accessoire se monte sur l'arme ; celui qui y était déjà revient en main
        const F = cfg.accessoires[T.o.ref];
        autre.accessoires = { ...autre.accessoires };
        const ancien = autre.accessoires[F.emplacement];
        autre.accessoires[F.emplacement] = T.o.ref;
        E.tenu = ancien ? { o: { sorte: 'accessoire', ref: ancien }, source: 'mallette', ox: 0, oy: 0, origine: { x: autre.x, y: autre.y, tourne: false } } : null;
        dire(E, `${F.nom.toUpperCase()} MONTE SUR ${fiche(cfg, autre).nom.toUpperCase()}`, cfg.interface.vert);
        return 'combiner';
      }
      m.mallette.objets = m.mallette.objets.filter((p) => p !== autre);
      const r = { sorte: 'soin', ref: A.resultat, x: autre.x, y: autre.y, tourne: autre.tourne };
      if (peutPoser(cfg, m.mallette, r, r.x, r.y, r.tourne)) m.mallette.objets.push(r);
      else if (peutPoser(cfg, m.mallette, r, r.x, r.y, !r.tourne)) m.mallette.objets.push({ ...r, tourne: !r.tourne });
      else if (!ranger(cfg, m.mallette, r)) deposer(m, r);
      E.tenu = null;
      dire(E, `${fiche(cfg, r).nom.toUpperCase()} !`, cfg.interface.vert);
      return 'combiner';
    }
    case 'laisser':
      E.tenu = null; // il reste au sol
      return 'menu';
    case 'jeter':
      deposer(m, E.tenu.o);
      dire(E, `${fiche(cfg, E.tenu.o).nom} POSE AU SOL`, '#f4d58d');
      E.tenu = null;
      return 'jeter';
    case 'bloque':
      if (E.dehors) dire(E, 'IL TE FAUT AU MOINS UNE ARME');
      else if (A.raison) dire(E, A.raison);
      return 'vide';
  }
  return null;
}

// Quart de tour de l'objet tenu (autour de la case saisie)
export function tournerTenu(m, E) {
  const T = E.tenu;
  if (!T) return null;
  const [l, h] = dims(m.cfg, T.o);
  // Tourné = un quart de tour à gauche (le canon vers le haut) ; la case
  // saisie suit l'objet et reste sous le curseur
  if (!T.o.tourne) [T.ox, T.oy] = [T.oy, l - 1 - T.ox];
  else [T.ox, T.oy] = [h - 1 - T.oy, T.ox];
  T.o.tourne = !T.o.tourne;
  return 'menu';
}

// R sur une arme (rien en main) : son accessoire revient en main
export function retirerAccessoire(m, E) {
  if (E.tenu || E.dehors) return null;
  const o = objetEn(m.cfg, m.mallette, E.curseur[0], E.curseur[1]);
  const acc = o?.sorte === 'arme' && o.accessoires ? Object.entries(o.accessoires) : [];
  if (!acc.length) return 'vide';
  const [emplacement, ref] = acc[0];
  o.accessoires = { ...o.accessoires };
  delete o.accessoires[emplacement];
  E.tenu = { o: { sorte: 'accessoire', ref }, source: 'mallette', ox: 0, oy: 0, origine: { x: o.x, y: o.y, tourne: false } };
  dire(E, `${m.cfg.accessoires[ref].nom.toUpperCase()} RETIRE`, '#f4d58d');
  return 'menu';
}

// Utiliser l'objet visé (soin) ou le prendre en main (arme) ; clic droit sans objet tenu, ou E
export function utiliserMallette(m, E, prendreEnMain) {
  const cfg = m.cfg;
  if (E.tenu || E.dehors) return null;
  const o = objetEn(cfg, m.mallette, E.curseur[0], E.curseur[1]);
  if (!o) return null;
  if (o.sorte === 'arme') {
    if (m.arme.choix === o.ref) return 'vide';
    prendreEnMain(m, o.ref);
    dire(E, `EN MAIN : ${fiche(cfg, o).nom}`, cfg.interface.vert);
    return 'valider'; // (le son du changement d'arme suit, à la fermeture)
  }
  if (o.sorte === 'accessoire') {
    dire(E, 'POSE-LE SUR UNE ARME', '#f4d58d');
    return 'vide';
  }
  const S = fiche(cfg, o);
  const j = m.joueur;
  // Ce qu'il ferait : soin (si la LIFE n'est pas pleine), jauge du dé, LIFE max
  const soigne = S.soin && j.pv < j.pvMax;
  const jauge = S.jauge && m.charge < cfg.de.charge;
  if (!soigne && !jauge && !S.pvMax && !S.vitesse) {
    dire(E, S.soin || S.jauge ? (S.soin ? 'LIFE DEJA PLEINE' : 'JAUGE DEJA PLEINE') : 'A COMBINER AVEC UNE AUTRE HERBE', '#f4d58d');
    return 'vide';
  }
  const avant = j.pv;
  const effets = [];
  if (S.pvMax) {
    j.pvMax += S.pvMax;
    j.pv += S.pvMax;
    effets.push(`LIFE MAX +${S.pvMax}`);
  }
  if (soigne) {
    j.pv = Math.min(j.pvMax, j.pv + S.soin);
    effets.push(`LIFE +${j.pv - avant - (S.pvMax ?? 0)}`);
  }
  if (jauge) {
    m.charge = Math.min(cfg.de.charge, m.charge + cfg.de.charge * S.jauge);
    effets.push(m.charge >= cfg.de.charge ? 'JAUGE PLEINE' : 'JAUGE +');
  }
  if (S.vitesse) {
    j.piqure = { t: S.vitesse.duree, fois: S.vitesse.fois };
    effets.push(`MARCHE +${Math.round((S.vitesse.fois - 1) * 100)} %`);
  }
  m.mallette.objets = m.mallette.objets.filter((p) => p !== o);
  dire(E, effets.join(' · '), cfg.interface.vert);
  if (j.pv > avant) nombre(m, j.x, j.y - 30, `+${j.pv - avant}`, cfg.interface.vert);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    particule(m, { x: j.x, y: j.y - 12, vx: Math.cos(a) * 50, vy: Math.sin(a) * 40 - 25, vie: 0.5, couleur: i % 2 ? cfg.interface.vert : '#ffffff', frein: 4 });
  }
  return 'soin';
}

// Jeter l'objet visé ou tenu (X / Suppr)
export function jeterMallette(m, E) {
  const cfg = m.cfg;
  if (E.tenu) {
    if (E.tenu.source === 'sol') {
      E.tenu = null;
      return 'menu';
    }
    if (derniereArme(m, E.tenu.o)) {
      dire(E, 'IL TE FAUT AU MOINS UNE ARME');
      return 'vide';
    }
    deposer(m, E.tenu.o);
    dire(E, `${fiche(cfg, E.tenu.o).nom} POSE AU SOL`, '#f4d58d');
    E.tenu = null;
    return 'jeter';
  }
  const o = objetEn(cfg, m.mallette, E.curseur[0], E.curseur[1]);
  if (!o || E.dehors) return null;
  if (derniereArme(m, o)) {
    dire(E, 'IL TE FAUT AU MOINS UNE ARME');
    return 'vide';
  }
  m.mallette.objets = m.mallette.objets.filter((p) => p !== o);
  deposer(m, o);
  dire(E, `${fiche(cfg, o).nom} POSE AU SOL`, '#f4d58d');
  return 'jeter';
}

// Fermer : l'objet tenu retourne d'où il vient (sa place, une autre place
// libre, ou le sol). Rend false si c'est impossible (dernière arme sans place).
export function fermerMallette(m, E) {
  const T = E.tenu;
  if (!T || T.source === 'sol') {
    E.tenu = null;
    return true;
  }
  const o = T.o;
  const g = T.origine;
  if (peutPoser(m.cfg, m.mallette, o, g.x, g.y, g.tourne)) {
    Object.assign(o, g);
    m.mallette.objets.push(o);
  } else if (!ranger(m.cfg, m.mallette, o)) {
    if (derniereArme(m, o)) {
      dire(E, "RANGE D'ABORD L'ARME TENUE");
      return false;
    }
    deposer(m, o);
  }
  E.tenu = null;
  return true;
}

// Prendre l'objet au sol `sol` sans ouvrir la mallette : il se range tout
// seul à la première place libre (on le réagence plus tard si on veut).
// Rend le nom du son, ou null s'il n'y tient pas (la mallette s'ouvre alors).
export function rangerDuSol(m, sol) {
  const cfg = m.cfg;
  const d = m.salle.descr;
  if (!d.objets.includes(sol)) return null; // (déjà pris : en ligne, par un autre)
  if (sol.sorte === 'atout') return prendreAtout(m, sol);
  const o = { sorte: sol.sorte, ref: sol.ref, x: 0, y: 0, tourne: false };
  if (sol.niveau > 1) o.niveau = sol.niveau;
  if (sol.accessoires) o.accessoires = sol.accessoires;
  if (!ranger(cfg, m.mallette, o)) return null;
  d.objets = d.objets.filter((p) => p !== sol);
  m.objets = d.objets;
  const F = fiche(cfg, o);
  const j = m.joueur;
  nombre(m, j.x, j.y - 34, o.sorte === 'arme' ? `${F.nom} : arme ${armesDe(m).indexOf(o.ref) + 1}` : F.nom, cfg.interface.vert);
  return 'ramasse';
}

// Se soigner sans ouvrir la mallette (touche SOIN) : prend le plus petit
// soin qui remonte la LIFE au max, sinon le plus gros. Rend le nom du son.
export function soinRapide(m) {
  const cfg = m.cfg;
  const j = m.joueur;
  const refus = (texte) => {
    nombre(m, j.x, j.y - 34, texte, '#f4d58d');
    return 'vide';
  };
  const soins = m.mallette.objets.filter((o) => o.sorte === 'soin' && fiche(cfg, o).soin);
  if (!soins.length) return refus('Pas de soin');
  const manque = j.pvMax - j.pv;
  if (manque <= 0) return refus('Life pleine');
  const v = (o) => fiche(cfg, o).soin;
  const assez = soins.filter((o) => v(o) >= manque).sort((a, b) => v(a) - v(b));
  const o = assez[0] ?? soins.sort((a, b) => v(b) - v(a))[0];
  // (comme s'il était utilisé depuis la mallette ouverte)
  return utiliserMallette(m, { tenu: null, dehors: false, curseur: [o.x, o.y] }, () => {});
}

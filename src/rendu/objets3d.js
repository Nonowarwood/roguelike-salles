// Les petits objets à ramasser, en volumes (rendu/volumes3d.js, atelier) et
// dessinés par le moteur des cartons (rendu/modele3d.js) :
//  - le cœur (un soin) : un cœur épais, rouge, ses deux lobes et sa pointe,
//    un reflet sur un lobe ; le même en or (moteur métal, la rampe des
//    cartons dorés), moins penché (de face, son reflet le blanchirait),
//    pour le cœur max. Le cœur rouge bat aussi dans le HUD ;
//  - la recharge du dé : un dé blanc comme celui du jeu, ses points noirs ;
//  - l'extension de mallette : une petite mallette debout, sa poignée, ses
//    fermoirs et une croix verte ;
//  - le billet : une coupure plate, imprimée (bordure claire, médaillon
//    sombre, coins), qui tournoie en tombant puis reste à plat.
// creerObjets3D() → { coeur(pose), coeurVert(pose), coeurOr(pose), de(pose), extension(pose),
// billet(pose), couteau(pose, casse) } : { image, ox, oy } (ox, oy : milieu
// de la base).

import { creerModele3D } from './modele3d.js';
import { atelier } from './volumes3d.js';
import { RAMPE_OR } from './carton.js';

const B = 16; // px par bloc

// Un prisme droit : le polygone convexe `pts` ([x, y] dans le plan de face)
// épaissi de z0 à z1 ; faces de devant, de derrière et des côtés
function prisme(face, pts, z0, z1, devant, cote, derriere = cote) {
  face(pts.map(([x, y]) => [x, y, z1]), devant);
  face(pts.map(([x, y]) => [x, y, z0]), derriere);
  for (let k = 0; k < pts.length; k++) {
    const [a, b] = [pts[k], pts[(k + 1) % pts.length]];
    face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], cote);
  }
}
const cercle = (cx, cy, r, n) => Array.from({ length: n }, (_, k) => [cx + Math.cos((k / n) * Math.PI * 2) * r, cy + Math.sin((k / n) * Math.PI * 2) * r]);
// Un pavé de (x0, y0, z0) à (x1, y1, z1) ; teintes : [dessus, côtés, devant]
function pave(face, [x0, y0, z0], [x1, y1, z1], [dessus, cotes, devant = cotes]) {
  prisme(face, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, devant, cotes);
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], dessus);
}

// ---- Le cœur (12 × 11 px, 4 d'épaisseur), penché en arrière de `pente`
// (rad) vers la caméra : vu d'en haut, debout, le dessus de ses lobes
// comblerait le creux du milieu et il ne serait plus qu'une tache ; à 0,84,
// il est vu bien de face. (Il se balance sans faire de tour complet : de
// profil, penché, il ne ressemble plus à rien) ----
const ROUGE = { face: '#e0566c', cote: '#9e2a40', reflet: '#ffc2cf' };
const VERT = { face: '#3dff7f', cote: '#0f8a45', reflet: '#e0ffea' }; // (le cœur du HUD, vert néon)
function coeur(pente, C = ROUGE) {
  const { face, fin } = atelier();
  const e = 2;
  const [c, s] = [Math.cos(pente), Math.sin(pente)];
  // (bascule autour de la pointe, en bas)
  const f = (pts, coul) => face(pts.map(([x, y, z]) => [x, y * c + z * s, z * c - y * s]), coul);
  const prismeP = (pts, devant, cote) => prisme(f, pts, -e, e, devant, cote, devant); // (le dos aussi rouge vif : il tourne sur lui-même)
  prismeP(cercle(-3, 7.6, 3.2, 12), C.face, C.cote);
  prismeP(cercle(3, 7.6, 3.2, 12), C.face, C.cote);
  prismeP([[-6.15, 7.3], [6.15, 7.3], [0, 0]], C.face, C.cote);
  // Le reflet, sur le lobe de gauche
  f([[-4.6, 8.2, e + 0.05], [-3.3, 8.2, e + 0.05], [-3.3, 9.5, e + 0.05], [-4.6, 9.5, e + 0.05]], C.reflet);
  return fin([12.5 / B, 11 / B, (2 * e) / B]);
}

// ---- La recharge du dé : un cube de 12 px, blanc comme le dé du jeu, ses
// points bien noirs et gros (plus petits, de biais, ils s'émiettent) : les
// trois faces qu'on voit (le lacet le tourne vers la droite) portent 1
// (dessus), 2 (gauche, -x) et 3 (droite, +z), comme au coin d'un vrai dé ----
function de() {
  const { face, fin } = atelier();
  const s = 6;
  const D = { face: '#f3ead8', point: '#1a1320' };
  pave(face, [-s, 0, -s], [s, 2 * s, s], [D.face, D.face, D.face]);
  const ep = 0.06;
  const carre = (a, b, p) => [[a - p, b - p], [a + p, b - p], [a + p, b + p], [a - p, b + p]];
  face(carre(0, 0, 1.7).map(([x, z]) => [x, 2 * s + ep, z]), D.point);
  for (const [z, y] of [[-3, s + 3], [3, s - 3]]) face(carre(z, y, 1.3).map(([zz, yy]) => [-s - ep, yy, zz]), D.point);
  for (const [x, y] of [[-3.3, s + 3.3], [0, s], [3.3, s - 3.3]]) face(carre(x, y, 1.3).map(([xx, yy]) => [xx, yy, s + ep]), D.point);
  return fin([(2 * s) / B, (2 * s) / B, (2 * s) / B]);
}

// ---- L'extension de mallette : une petite mallette debout (12 × 9 px) ----
function extension() {
  const { face, fin } = atelier();
  const M = { corps: '#5a6b63', cote: '#3c4944', dessus: '#76877f', poignee: '#1d2421', metal: '#c9d0dc', plus: '#3dff7f' };
  const [l, h, e] = [6, 9, 2.2];
  pave(face, [-l, 0, -e], [l, h, e], [M.dessus, M.cote, M.corps]);
  // La jointure du couvercle, les fermoirs
  face([[-l, h - 2.6, e + 0.05], [l, h - 2.6, e + 0.05], [l, h - 2.1, e + 0.05], [-l, h - 2.1, e + 0.05]], M.cote);
  for (const x of [-4, 3]) face([[x, h - 3.2, e + 0.08], [x + 1, h - 3.2, e + 0.08], [x + 1, h - 1.6, e + 0.08], [x, h - 1.6, e + 0.08]], M.metal);
  // La poignée : deux pieds et la barre
  pave(face, [-2.6, h, -0.6], [-1.6, h + 1.8, 0.6], [M.poignee, M.poignee]);
  pave(face, [1.6, h, -0.6], [2.6, h + 1.8, 0.6], [M.poignee, M.poignee]);
  pave(face, [-2.6, h + 1.8, -0.6], [2.6, h + 2.6, 0.6], [M.poignee, M.poignee]);
  // La croix verte
  face([[-0.7, 1.2, e + 0.08], [0.7, 1.2, e + 0.08], [0.7, 5.8, e + 0.08], [-0.7, 5.8, e + 0.08]], M.plus);
  face([[-2.3, 2.8, e + 0.08], [2.3, 2.8, e + 0.08], [2.3, 4.2, e + 0.08], [-2.3, 4.2, e + 0.08]], M.plus);
  return fin([(2 * l) / B, (h + 2.6) / B, (2 * e) / B]);
}

// ---- Le couteau du HUD (jeu/couteau.js) : debout face à la caméra et
// penché vers elle comme le cœur, la lame vers la droite (20 px de long) :
// lame d'acier (fil clair, gouttière), garde, manche noir bagué, pommeau.
// cassé : la lame s'arrête net, en biseau ----
function couteau(casse) {
  const { face, fin } = atelier();
  const pente = 0.84;
  const [c, s] = [Math.cos(pente), Math.sin(pente)];
  const f = (pts, coul) => face(pts.map(([x, y, z]) => [x - 2.6, y * c + z * s, z * c - y * s]), coul);
  const P = (pts, z0, z1, devant, cote) => prisme(f, pts, z0, z1, devant, cote, devant);
  const A = { lame: '#d8dee8', tranche: '#6b7385', fil: '#ffffff', gouttiere: '#9aa3b5', garde: '#3a3442', manche: '#2a2230', bague: '#4a4256', pommeau: '#5e566a' };
  const lame = casse ? [[0, 0.3], [4.5, 0.3], [5.4, 1.8], [4.6, 3], [0, 3]] : [[0, 0.3], [8, 0.3], [11, 1.2], [12.5, 2.8], [0, 3]];
  P(lame, -0.35, 0.35, A.lame, A.tranche);
  const bout = casse ? 4.3 : 8;
  f([[0.4, 0.3, 0.4], [bout, 0.3, 0.4], [bout, 0.9, 0.4], [0.4, 0.9, 0.4]], A.fil);
  f([[1, 1.8, 0.4], [Math.min(7, bout - 0.5), 1.8, 0.4], [Math.min(7, bout - 0.5), 2.3, 0.4], [1, 2.3, 0.4]], A.gouttiere);
  P([[-1.2, -0.8], [0, -0.8], [0, 4.1], [-1.2, 4.1]], -1.1, 1.1, A.garde, A.garde);
  P([[-6.5, 0.5], [-1.2, 0.5], [-1.2, 2.8], [-6.5, 2.8]], -0.8, 0.8, A.manche, A.manche);
  for (const x of [-5, -3]) P([[x, 0.35], [x + 0.6, 0.35], [x + 0.6, 2.95], [x, 2.95]], -0.9, 0.9, A.bague, A.bague);
  P([[-7.4, 0.2], [-6.5, 0.2], [-6.5, 3.1], [-7.4, 3.1]], -1, 1, A.pommeau, A.pommeau);
  return fin([20 / B, 5 / B, 2.2 / B]);
}

// ---- Le billet : une coupure plate de 14 × 7 px, imprimée dessus ----
const BILLET = [
  'LLLLLLLLLLLLLL',
  'LvVVVVVVVVVVvL',
  'LVVdVVddVVdVVL',
  'LVddVdLLdVddVL',
  'LVVdVVddVVdVVL',
  'LvVVVVVVVVVVvL',
  'LLLLLLLLLLLLLL',
  'ssssssssssssss', // (la tranche)
];
function billet() {
  const coul = { L: '#bfffd6', v: '#8affb8', V: '#2fb86a', d: '#145c33', s: '#1c7a45' };
  const tex = document.createElement('canvas');
  tex.width = BILLET[0].length;
  tex.height = BILLET.length;
  const g = tex.getContext('2d');
  BILLET.forEach((l, y) => [...l].forEach((c, x) => {
    g.fillStyle = coul[c];
    g.fillRect(x, y, 1, 1);
  }));
  const [l, h, e] = [7, 0.6, 3.5];
  const vt = 7 / BILLET.length; // (le bas de l'impression dans la texture)
  const vs = 7.5 / BILLET.length; // (la tranche)
  const faces = [
    // Dessus imprimé
    [[-l, h, -e, 0, 0], [l, h, -e, 1, 0], [l, h, e, 1, vt], [-l, h, e, 0, vt]],
    // Dessous, et les quatre tranches
    [[-l, 0, -e, 0.5, vs], [l, 0, -e, 0.5, vs], [l, 0, e, 0.5, vs], [-l, 0, e, 0.5, vs]],
    [[-l, 0, e, 0.5, vs], [l, 0, e, 0.5, vs], [l, h, e, 0.5, vs], [-l, h, e, 0.5, vs]],
    [[-l, 0, -e, 0.5, vs], [l, 0, -e, 0.5, vs], [l, h, -e, 0.5, vs], [-l, h, -e, 0.5, vs]],
    [[-l, 0, -e, 0.5, vs], [-l, 0, e, 0.5, vs], [-l, h, e, 0.5, vs], [-l, h, -e, 0.5, vs]],
    [[l, 0, -e, 0.5, vs], [l, 0, e, 0.5, vs], [l, h, e, 0.5, vs], [l, h, -e, 0.5, vs]],
  ].map((f) => f.map(([x, y, z, u, v]) => [x / B, y / B, z / B, u, v]));
  return { faces, texture: tex };
}

// ---- Caisse de munitions (jeu/munitions.js) : une boîte olive (14 × 8 px,
// 7 de profondeur), sa bande jaune, et des balles de laiton debout dessus
// (pointe de cuivre) ; la demi-caisse est plus basse, avec deux balles ----
function caisseMunitions(demi) {
  const { face, fin } = atelier();
  const M = { corps: '#4b5a2f', cote: '#2c351b', dessus: '#6d7f45', bande: '#f4d58d', laiton: '#ffc533', laitonC: '#c99526', pointe: '#c96a1e' };
  const [l, h, e] = demi ? [5.5, 5, 3] : [7, 7, 3.5];
  pave(face, [-l, 0, -e], [l, h, e], [M.dessus, M.cote, M.corps]);
  face([[-l, h * 0.5, e + 0.05], [l, h * 0.5, e + 0.05], [l, h * 0.5 + 1.4, e + 0.05], [-l, h * 0.5 + 1.4, e + 0.05]], M.bande);
  const xs = demi ? [-2.2, 2.2] : [-4.5, -1.5, 1.5, 4.5];
  for (const x of xs) {
    pave(face, [x - 0.9, h, -0.9], [x + 0.9, h + 3.6, 0.9], [M.laiton, M.laitonC, M.laiton]);
    pave(face, [x - 0.6, h + 3.6, -0.6], [x + 0.6, h + 4.8, 0.6], [M.pointe, M.pointe]);
  }
  return fin([(2 * l) / B, (h + 4.8) / B, (2 * e) / B]);
}

export function creerObjets3D() {
  const C = coeur(0.84);
  const CV = coeur(0.84, VERT);
  const CO = coeur(0.4); // (l'or)
  const D = de();
  const E = extension();
  const Bi = billet();
  const K = couteau(false);
  const KC = couteau(true);
  const rouge = creerModele3D(C.texture);
  const vert = creerModele3D(CV.texture);
  const or = creerModele3D(CO.texture, { metal: RAMPE_OR });
  const mDe = creerModele3D(D.texture); // (pas en métal : ses points s'y perdraient)
  const mExt = creerModele3D(E.texture);
  const mBillet = creerModele3D(Bi.texture);
  const mCouteau = creerModele3D(K.texture);
  const mCasse = creerModele3D(KC.texture);
  const Mu = caisseMunitions(false);
  const MuD = caisseMunitions(true);
  const mMun = creerModele3D(Mu.texture);
  const mMunD = creerModele3D(MuD.texture);
  return {
    coeur: (pose) => rouge.image(C.faces, 'coeur', pose),
    coeurVert: (pose) => vert.image(CV.faces, 'coeurVert', pose),
    coeurOr: (pose) => or.image(CO.faces, 'coeurOr', pose),
    de: (pose) => mDe.image(D.faces, 'de', pose),
    extension: (pose) => mExt.image(E.faces, 'extension', pose),
    billet: (pose) => mBillet.image(Bi.faces, 'billet', { contour: true, ...pose }),
    munitions: (pose, demi = false) => (demi ? mMunD.image(MuD.faces, 'munitionsDemi', pose) : mMun.image(Mu.faces, 'munitions', pose)),
    couteau: (pose, casse = false) => (casse ? mCasse.image(KC.faces, 'couteauCasse', pose) : mCouteau.image(K.faces, 'couteau', pose)),
  };
}

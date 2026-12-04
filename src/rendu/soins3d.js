// Les soins en 3D, dessinés par rendu/modele3d.js : posés au sol dans le
// monde (sans flotter : ils sont vraiment posés), et leurs icônes de la
// mallette, rendues une fois à la taille de leurs cases.
//  - mélanges, spray, trousse : modèles du pack « Retro PSX Horror Healing
//    Items » (scripts/extraire-soins-re.py) ;
//  - herbes en pot et seringue : construites en volumes (rendu/volumes3d.js).

import { creerModele3D } from './modele3d.js';
import { plante, seringue } from './volumes3d.js';

// Lacet de chaque objet au sol et en icône (de trois quarts, jamais de face)
const LACET = { trousse: -0.55, spray: 0.4, seringue: -0.45, herbeVerte: 0.2, herbeRouge: 0.2, herbeBleue: 0.2 };
const lacet = (ref) => LACET[ref] ?? 0.5;

const HERBES = { herbeVerte: 'verte', herbeRouge: 'rouge', herbeBleue: 'bleue' };
// Pose de l'icône quand elle diffère (les herbes, larges, un peu resserrées
// pour leur case haute ; la seringue presque à plat pour sa case longue)
const ICONE = { herbeVerte: { etire: 0.8 }, herbeRouge: { etire: 0.8 }, herbeBleue: { etire: 0.8 }, seringue: { lacet: -0.12 } };

// donnees : soins.json ; textures : { ref: Image }
export function creerSoins3D(donnees, textures) {
  const modeles = { ...donnees.modeles };
  const moteurs = {};
  for (const ref of Object.keys(modeles)) moteurs[ref] = creerModele3D(textures[ref]);
  const construits = { seringue: seringue() };
  for (const [ref, couleur] of Object.entries(HERBES)) construits[ref] = plante(couleur);
  for (const [ref, P] of Object.entries(construits)) {
    modeles[ref] = P;
    moteurs[ref] = creerModele3D(P.texture);
  }
  const a = (ref) => !!moteurs[ref];

  // Au sol : { image, ox, oy } (ox, oy : milieu de la base dans l'image)
  function sol(ref) {
    return moteurs[ref].image(modeles[ref].faces, ref, { lacet: lacet(ref) });
  }

  // Icône de la mallette : le modèle réduit pour tenir dans l x h px
  function icone(ref, l, h) {
    const M = modeles[ref];
    const pose = { lacet: lacet(ref), ...ICONE[ref] };
    const plein = moteurs[ref].image(M.faces, ref + 'i', pose);
    // (les feuilles des herbes peuvent déborder un peu sur les côtés)
    const k = Math.min(1.2, (l + 3) / (plein.image.width - 2), (h - 1) / (plein.image.height - 2));
    return moteurs[ref].image(M.faces, ref + 'i', { ...pose, echelle: k }).image;
  }

  // Demi-largeur au sol (ombre, contour)
  const rayon = (ref) => (Math.max(modeles[ref].taille[0], modeles[ref].taille[2]) * 16) / 2;

  return { a, sol, icone, rayon };
}

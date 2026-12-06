// Décor « ville en ruine » (« PSX Post-Apocalypse Asset & Building Pack »,
// converti par scripts/extraire-ruine.py) : les modèles des obstacles et du
// décor des salles, texturés par un atlas (public/sprites/ruine/atlas.png).
//
// modeles.json garde chaque modèle compact (sommets [x, y, z, u, v], puis
// triangles avec le numéro de leur texture dans l'atlas) ; on le déplie ici
// en faces pour rendu/modele3d.js, chacune portant sa case de l'atlas (ses
// UV s'y replient).

import { creerModele3D } from './modele3d.js';

// (même format : les meubles de bureau, scripts/extraire-bureau3d.py ;
// creerRenduRuine(img.bureau3d, 'bureau3d'))
export function creerRenduRuine(R, prefixe = 'ruine') {
  const moteur = creerModele3D(R.atlas);
  const modeles = {};
  for (const [nom, M] of Object.entries(R.donnees.modeles)) {
    const s = M.s;
    const faces = [];
    for (let k = 0; k < M.f.length; k += 4) {
      const f = [0, 1, 2].map((j) => s.slice(M.f[k + j] * 5, M.f[k + j] * 5 + 5));
      f.cel = R.donnees.cases[M.f[k + 3]];
      faces.push(f);
    }
    modeles[nom] = { faces, taille: M.taille };
  }
  // nom : modèle de modeles.json ; pose : voir modele3d.js
  const image = (nom, pose = {}) => moteur.image(modeles[nom].faces, `${prefixe}:${nom}`, pose);
  return { image, modeles };
}

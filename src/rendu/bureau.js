// Le bureau de la planque (meubles et murs : « Detective Office » d'Aleksand
// Cazal ; sol : « Worn Beige Floor » d'Assetalchemist ; scripts/
// extraire-bureau.py) : à la place du pré et des murs de brique,
//  - le sol : des dalles beiges de 64 px, surtout propres, usées ou sales,
//    parfois tachées ou fêlées (toujours les mêmes pour une graine) ;
//  - les murs : le mur du haut est fait des panneaux 3D du pack (mur, fenêtre,
//    porte), avec cadres et panneau de liège accrochés dessus ; les côtés et
//    le bas sont le dessus des murs, vu d'en haut ;
//  - les meubles (jeu/planque.js, sorte « decor ») : modèles 3D posés au sol,
//    rendus par rendu/modele3d.js comme les cartons.
// Même forme de résultat que construireMurs (rendu/murs.js) et creerSolSalle.

import { creerModele3D } from './modele3d.js';
import { PLAN } from '../jeu/planque.js';
import { dehors } from '../jeu/forme.js';

const hacher = (i, j, s) => {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function creerRenduBureau(cfg, img) {
  const B = img.bureau;
  const moteur = creerModele3D(B.palette);
  const modeles = B.donnees.modeles;
  // Couleurs de la palette (3 × 3 aplats) : case (colonne, rangée)
  const pc = document.createElement('canvas');
  pc.width = B.palette.width;
  pc.height = B.palette.height;
  const pg = pc.getContext('2d', { willReadFrequently: true });
  pg.drawImage(B.palette, 0, 0);
  const couleur = (col, rang, k = 1) => {
    const d = pg.getImageData(Math.floor(((col + 0.5) * pc.width) / 3), Math.floor(((rang + 0.5) * pc.height) / 3), 1, 1).data;
    return `rgb(${Math.round(d[0] * k)},${Math.round(d[1] * k)},${Math.round(d[2] * k)})`;
  };
  const DESSUS = couleur(1, 0); // dessus des murs : le bleu nuit
  const ARETE = couleur(1, 2, 0.9); // leur bord : le prune du lambris

  // nom : modèle de bureau.json ; pose : voir modele3d.js
  const image = (nom, pose = {}) => moteur.image(modeles[nom].faces, nom, pose);

  // Le sol : une toile de la salle, carrelée (`dalles` : celles d'un service
  // de la tour, img.bureau3d ; `masque` : une salle d'étage, de n'importe
  // quelle forme : hors du sol, le fond, ou rien dehors)
  function sol(nx, ny, T, graine, dalles = B.dalles, masque = null) {
    const c = document.createElement('canvas');
    c.width = nx * T;
    c.height = ny * T;
    const g = c.getContext('2d');
    const D = dalles;
    const s = (graine.x * 31 + graine.y * 17) | 0;
    for (let j = 0; j * D.taille < c.height; j++)
      for (let i = 0; i * D.taille < c.width; i++) {
        const r = hacher(i, j, s);
        const sorte = r < 0.05 ? 'stained' : r < 0.1 ? 'cracked' : r < 0.45 ? 'clean' : r < 0.8 ? 'worn' : 'dirty';
        g.drawImage(D[sorte], i * D.taille, j * D.taille);
      }
    if (masque) {
      const horsSalle = dehors(masque);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          if (masque.sol[j * nx + i] >= 1) continue;
          if (horsSalle[j * nx + i]) g.clearRect(i * T, j * T, T, T);
          else {
            g.fillStyle = cfg.ecran.fond; // (bloc de mur à l'intérieur)
            g.fillRect(i * T, j * T, T, T);
          }
        }
    }
    return { fond: c, dessinerHerbe() {}, prairie: null };
  }

  // Les murs d'une salle rectangulaire (la planque) : { toile, x, y } comme
  // construireMurs. `haut` : hauteur du mur du haut (dessus + face).
  function murs(masque) {
    const T = cfg.salle.tuile;
    const M = cfg.murs;
    const W = masque.nx * T;
    const H = masque.ny * T;
    const [cg, cd] = M.cotes;
    const haut = M.bandes.reduce((n, [a, b]) => n + b - a, 0);
    const bas = M.bas[1] - M.bas[0];
    const c = document.createElement('canvas');
    c.width = cg + W + cd;
    c.height = haut + H + bas;
    const g = c.getContext('2d');
    const X = (x) => cg + x;
    const Y = (y) => haut + y;

    // Ombres des murs sur le sol (lumière venant d'en haut)
    g.fillStyle = 'rgba(15,10,25,0.38)';
    g.fillRect(X(0), Y(0), W, 4);
    g.fillRect(X(0), Y(0), 3, H);
    g.fillRect(X(W - 3), Y(0), 3, H);
    g.fillStyle = 'rgba(15,10,25,0.18)';
    g.fillRect(X(0), Y(4), W, 6);
    g.fillRect(X(3), Y(0), 3, H);
    g.fillRect(X(W - 6), Y(0), 3, H);

    // Dessus des murs : côtés, bas, et la bande au-dessus de la face du haut
    g.fillStyle = DESSUS;
    g.fillRect(0, 0, c.width, haut);
    g.fillRect(0, 0, cg, c.height);
    g.fillRect(c.width - cd, 0, cd, c.height);
    g.fillRect(0, Y(H), c.width, bas);
    // Arête intérieure (un pixel) le long du sol
    g.fillStyle = ARETE;
    g.fillRect(cg - 1, Y(0), 1, H + 1);
    g.fillRect(X(W), Y(0), 1, H + 1);
    g.fillRect(cg - 1, Y(H), W + 2, 1);

    // Face du haut : les panneaux du pack côte à côte, posés sur le sol ; le
    // dessus du mur les rogne à la hauteur du plus bas (leurs tranches du
    // haut n'ont pas toutes la même couleur), puis les décorations accrochées
    const P = PLAN.murs;
    const decos = [];
    let x = 0;
    let basse = Infinity;
    for (const [nom, deco] of P.panneaux) {
      const R = image(nom, { contour: false });
      const l = modeles[nom].taille[0] * 16;
      g.drawImage(R.image, Math.round(X(x + l / 2) - R.ox), Math.round(Y(0) - R.oy));
      basse = Math.min(basse, R.oy);
      // [modèle, dx (px depuis le milieu du panneau), hauteur du bas (px)]
      for (const [d, dx, h] of deco ?? []) decos.push([d, x + l / 2 + dx, h]);
      x += l;
    }
    const haute = Math.round(basse) - 2;
    g.fillStyle = DESSUS;
    g.fillRect(X(0), 0, W, Y(0) - haute);
    g.fillStyle = ARETE;
    g.fillRect(cg - 1, Y(0) - haute, W + 2, 1);
    for (const [d, dx, h] of decos) {
      const D = image(d);
      g.drawImage(D.image, Math.round(X(dx) - D.ox), Math.round(Y(-h) - D.oy));
    }
    return { toile: c, x: -cg, y: -haut };
  }

  // La porte du mur du haut qui s'ouvre (jeu/intro.js) : le battant du
  // modèle murPorte (ses faces 16 à 90 : panneaux, store, poignées ; avant,
  // le chambranle) pivote sur ses gonds (à gauche, x = −0.68 bloc) vers la
  // pièce. Rend { image, ox, oy } (le même point d'ancrage que le panneau du
  // mur : le milieu de sa base) et `trou` [x0, y0, x1, y1] : l'embrasure, en
  // px depuis ce point, à peindre dans le noir sous le battant.
  const BATTANT = [16, 91];
  const GOND = -0.68;
  const facesPorte = new Map();
  function porte(angle) {
    const q = Math.round(angle * 24);
    if (!facesPorte.has(q)) {
      const a = q / 24;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // (vers la pièce : +z, vers la caméra)
      const faces = modeles.murPorte.faces.slice(...BATTANT).map((f) => {
        const g = f.map(([x, y, z, u, v]) => [GOND + (x - GOND) * c - z * s, y, (x - GOND) * s + z * c, u, v]);
        g.cel = f.cel;
        return g;
      });
      facesPorte.set(q, faces);
    }
    const R = moteur.image(facesPorte.get(q), `porte${q}`, { contour: q > 1 });
    const SOL = Math.sin(0.84);
    const HAUT = Math.cos(0.84);
    const sy = (Y) => (0.12 * SOL - Y * HAUT) * 16;
    return { ...R, trou: [Math.floor(-0.68 * 16), Math.floor(sy(3.46)), Math.ceil(0.68 * 16), Math.ceil(sy(0.16))] };
  }

  return { sol, murs, image, porte };
}

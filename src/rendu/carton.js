// Les cartons en 3D (pack « Cardboard Boxes » de T4Kum, modèles et texture :
// scripts/extraire-cartons.py), dessinés par le moteur de rendu/modele3d.js.
// donnees.modeles[n] = { ferme, ouvert, taille }.
//
// Deux défauts du pack sont réparés au chargement :
//  - ses cartons ouverts 3, 5 et 7 ne suivent pas l'ordre des fermés (le
//    fermé 3 s'ouvrait en un autre carton) : OUVERT_DE les remet en face ;
//  - ses ouverts 0, 2 et 4 n'ont que les rabats entrouverts : vus d'en haut,
//    ils ont l'air fermés. On les ouvre nous-mêmes (rabats rabattus sur les
//    côtés, comme le modèle 1), à partir du carton fermé.

import { creerModele3D } from './modele3d.js';

// Carton fermé n → numéro de son modèle ouvert dans le pack
const OUVERT_DE = [0, 1, 2, 7, 4, 3, 6, 5];
const A_OUVRIR = new Set([0, 2, 4]);
// Texture d'un rabat (celle des rabats du modèle 1) : [u0, v0, u1, v1] pour un
// rabat d'un bloc de large sur un demi-bloc de long
const RABAT = [0.0018, 0.6031, 0.119, 0.6618];

// Centre le carton ouvert sur son fond (le pack l'a centré rabats compris)
function centrer(faces) {
  const fond = faces.find((f) => f.every((s) => Math.abs(s[1]) < 1e-3));
  if (!fond) return faces;
  const cx = (Math.min(...fond.map((s) => s[0])) + Math.max(...fond.map((s) => s[0]))) / 2;
  const cz = (Math.min(...fond.map((s) => s[2])) + Math.max(...fond.map((s) => s[2]))) / 2;
  return faces.map((f) => f.map(([x, y, z, u, v]) => [x - cx, y, z - cz, u, v]));
}

// Le fermé sans son couvercle, et un rabat qui pend dehors sur chaque bord
function ouvrir(ferme) {
  const h = Math.max(...ferme.flat().map((s) => s[1]));
  const corps = ferme.filter((f) => !f.every((s) => Math.abs(s[1] - h) < 1e-3));
  const xs = ferme.flat().map((s) => s[0]);
  const zs = ferme.flat().map((s) => s[2]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const a = 0.45; // (rad : écart du rabat à la verticale)
  const rabats = [];
  // Bord de (ax, az) à (bx, bz), dehors vers (nx, nz) ; long : longueur du rabat
  const rabat = (ax, az, bx, bz, nx, nz, long) => {
    const large = Math.hypot(bx - ax, bz - az);
    const ox = nx * long * Math.sin(a);
    const oz = nz * long * Math.sin(a);
    const y = h - long * Math.cos(a);
    const du = (RABAT[2] - RABAT[0]) * Math.min(1, large);
    const dv = (RABAT[3] - RABAT[1]) * Math.min(1, long / 0.5);
    const [u0, v1] = [RABAT[0], RABAT[3]];
    rabats.push([[ax, h, az, u0, v1], [bx, h, bz, u0 + du, v1], [bx + ox, y, bz + oz, u0 + du, v1 - dv], [ax + ox, y, az + oz, u0, v1 - dv]]);
  };
  const lx = Math.min(0.5, (x1 - x0) / 2);
  const lz = Math.min(0.5, (z1 - z0) / 2);
  rabat(x0, z1, x1, z1, 0, 1, lx); // (devant)
  rabat(x0, z0, x1, z0, 0, -1, lx); // (derrière)
  rabat(x0, z0, x0, z1, -1, 0, lz);
  rabat(x1, z0, x1, z1, 1, 0, lz);
  return [...rabats, ...corps];
}

// La texture dorée : les cartons à récompense, qu'on ne confond pas avec les
// cartons bruns des couvertures (jeu/couverture.js). La clarté du carton
// devient un dégradé d'or (ombres cuivrées, reflets presque blancs).
const OR = [[0, [46, 22, 8]], [0.35, [150, 88, 22]], [0.62, [232, 168, 48]], [0.82, [255, 214, 92]], [1, [255, 246, 196]]];
function texteDoree(texture) {
  const c = document.createElement('canvas');
  c.width = texture.width;
  c.height = texture.height;
  const g = c.getContext('2d');
  g.drawImage(texture, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = Math.min(1, ((0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255) * 1.12);
    let k = 1;
    while (k < OR.length - 1 && OR[k][0] < l) k++;
    const [t0, c0] = OR[k - 1];
    const [t1, c1] = OR[k];
    const u = Math.max(0, Math.min(1, (l - t0) / (t1 - t0)));
    for (let j = 0; j < 3; j++) p[i + j] = c0[j] + (c1[j] - c0[j]) * u;
  }
  g.putImageData(d, 0, 0);
  return c;
}

export function creerRenduCarton(texture, donnees) {
  const moteur = creerModele3D(texture);
  const moteurDore = creerModele3D(texteDoree(texture));
  const modeles = donnees.modeles.map((M, n) => ({
    ferme: M.ferme,
    ouvert: A_OUVRIR.has(n) ? ouvrir(M.ferme) : centrer(donnees.modeles[OUVERT_DE[n]].ouvert),
  }));
  // n : numéro du modèle ; etat : 'ferme' ou 'ouvert' ; pose : voir modele3d.js
  // (pose.dore : la version dorée, des cartons à récompense)
  const image = (n, etat, pose) => (pose?.dore ? moteurDore : moteur).image(modeles[n][etat], `${n}${etat}`, pose);
  return { image };
}

// Des soins construits en volumes, là où les modèles du pack ne rendent rien
// une fois en pixels, et dessinés par le même moteur que les cartons
// (rendu/modele3d.js) : ombrés par face, arêtes assombries, contour sombre.
// Chaque face a une teinte unie (une case de la petite texture-palette).
//
// - Les herbes en pot (les feuilles du pack sont des plans plats, sans aucun
// relief) : un pot de terre à huit pans avec son rebord et sa terre, une tige, et des
// feuilles cambrées : chacune a une nervure relevée (deux pentes, donc deux
// teintes au soleil), un dessous plus sombre et une épaisseur.
// - La seringue (le pack n'a qu'un fin tube de métal, illisible) : couchée,
// un corps de verre plein d'un liquide vert vif, son piston et son aiguille.
//
// plante(couleur), seringue() → { faces, texture (canvas), taille (blocs) }

const B = 16; // px par bloc (les mesures ci-dessous sont en px du jeu)

const POT = { terre: '#2e1d12', pot: '#b8673c', potSombre: '#94502d', rebord: '#cf8150' };

const TEINTES = {
  verte: { tige: '#3d6a26', feuilles: [['#7cc24a', '#5fa338'], ['#6ab53f', '#4f9230'], ['#8bd157', '#6aae40']], dessous: '#2f5a1e', bord: '#24461a' },
  rouge: { tige: '#5b3524', feuilles: [['#e0533e', '#bd3a2e'], ['#cf4436', '#a92f28'], ['#ee6a4c', '#c84634']], dessous: '#7a2422', bord: '#5a1a1a' },
  bleue: { tige: '#2c4a66', feuilles: [['#5d9ae8', '#3f78c8'], ['#4d88da', '#3466b4'], ['#74aef0', '#5288d8']], dessous: '#244a80', bord: '#1a355e' },
};

// Hasard fixe (la même plante à chaque partie)
function hasard(graine) {
  let s = graine;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

// L'atelier : les faces d'un modèle, et sa palette (une case par teinte)
export function atelier() {
  // Palette : une case de texture par teinte
  const noms = [];
  const cases = {};
  const teinte = (c) => {
    if (!(c in cases)) {
      cases[c] = noms.length;
      noms.push(c);
    }
    return cases[c];
  };
  const faces = [];
  // Ajoute une face (sommets en px [x, y, z]) d'une teinte
  const face = (pts, c) => {
    const i = teinte(c);
    faces.push(pts.map(([x, y, z]) => [x / B, y / B, z / B, i, 0.5]));
  };
  // Le modèle fini : la texture-palette, et u au milieu de chaque case
  const fin = (taille) => {
    const tex = document.createElement('canvas');
    tex.width = noms.length;
    tex.height = 1;
    const g = tex.getContext('2d');
    noms.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(i, 0, 1, 1);
    });
    for (const f of faces) for (const p of f) p[3] = (p[3] + 0.5) / noms.length;
    return { faces, texture: tex, taille };
  };
  return { face, faces, fin };
}

// Un anneau de n sommets autour de l'axe y (rayon r, hauteur y)
const anneau = (n, r, y) => Array.from({ length: n }, (_, k) => {
  const a = ((k + 0.5) / n) * Math.PI * 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

export function plante(couleur) {
  const T = TEINTES[couleur] ?? TEINTES.verte;
  const { face, faces, fin } = atelier();

  // ---- Le pot : huit pans, évasé, avec un rebord ----
  const N = 8;
  const rond = (r, y) => anneau(N, r, y);
  const pans = (bas, haut, c1, c2) => {
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      face([bas[k], bas[k2], haut[k2], haut[k]], k % 2 ? c1 : c2);
    }
  };
  const fond = rond(3.4, 0);
  const col = rond(4.4, 7);
  pans(fond, col, POT.pot, POT.potSombre);
  face(fond, POT.potSombre);
  // Rebord : un anneau plus large
  const r0 = rond(5.1, 7);
  const r1 = rond(5.1, 9.5);
  const dedans = rond(4.1, 9.5);
  pans(r0, r1, POT.rebord, POT.pot);
  for (let k = 0; k < N; k++) {
    const k2 = (k + 1) % N;
    face([r0[k], r0[k2], col[k2], col[k]], POT.potSombre); // dessous du rebord
    face([r1[k], r1[k2], dedans[k2], dedans[k]], POT.rebord); // dessus du rebord
  }
  // La terre, un peu en retrait
  face(rond(4.1, 8.6), POT.terre);

  // ---- La tige : un petit prisme carré ----
  const tige = (x, z, y0, y1, e) => {
    const b = [[x - e, y0, z - e], [x + e, y0, z - e], [x + e, y0, z + e], [x - e, y0, z + e]];
    const h = b.map(([a, , c]) => [a, y1, c]);
    for (let k = 0; k < 4; k++) face([b[k], b[(k + 1) % 4], h[(k + 1) % 4], h[k]], T.tige);
    face(h, T.tige);
  };
  tige(0, 0, 8, 17, 0.8);

  // ---- Les feuilles ----
  // depuis (0, y0, 0), dans la direction a (lacet), longueur L, largeur W ;
  // monte puis retombe (cambre), nervure relevée de `pli`
  const feuille = (a, y0, L, W, montee, retombe, teintes) => {
    const h = [Math.cos(a), Math.sin(a)];
    const s = [-Math.sin(a), Math.cos(a)];
    const E = 0.9; // épaisseur
    const pli = 0.35 * W;
    const ts = [0, 0.22, 0.48, 0.74, 1];
    const ws = [0.25, 0.8, 1, 0.72, 0];
    const centre = [];
    const gauche = [];
    const droite = [];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const r = 1.2 + L * t;
      const y = y0 + L * (montee * t - (montee + retombe) * t * t);
      const w = (W / 2) * ws[i];
      const x = h[0] * r;
      const z = h[1] * r;
      centre.push([x, y, z]);
      const p = pli * ws[i] * 0.5;
      gauche.push([x + s[0] * w, y - p, z + s[1] * w]);
      droite.push([x - s[0] * w, y - p, z - s[1] * w]);
    }
    const bas = (p) => [p[0], p[1] - E, p[2]];
    for (let i = 0; i < ts.length - 1; i++) {
      const j = i + 1;
      // Dessus : deux pentes, deux teintes
      face([centre[i], centre[j], gauche[j], gauche[i]], teintes[0]);
      face([centre[i], droite[i], droite[j], centre[j]], teintes[1]);
      // Dessous, plus sombre
      face([bas(centre[i]), bas(gauche[i]), bas(gauche[j]), bas(centre[j])], T.dessous);
      face([bas(centre[i]), bas(centre[j]), bas(droite[j]), bas(droite[i])], T.dessous);
      // Tranches (l'épaisseur)
      face([gauche[i], gauche[j], bas(gauche[j]), bas(gauche[i])], T.bord);
      face([droite[i], bas(droite[i]), bas(droite[j]), droite[j]], T.bord);
    }
    // Le bout de la tige à la base de la feuille
    face([centre[0], bas(centre[0]), [0, y0 - E, 0], [0, y0, 0]], T.tige);
  };

  const R = hasard(couleur === 'rouge' ? 7 : couleur === 'bleue' ? 23 : 3);
  const OR = 2.39996; // angle d'or : les feuilles ne se cachent pas les unes les autres
  // Une couronne basse de grandes feuilles qui débordent du pot, puis des
  // feuilles plus courtes et plus dressées vers le haut
  const n = 8;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const a = i * OR + R() * 0.3;
    const y0 = 9.5 + u * 7.5;
    const L = 10.5 - u * 4.5 + R() * 1.2;
    const W = 5.2 - u * 1.4;
    feuille(a, y0, L, W, 0.75 + u * 0.9, 0.55 - u * 0.25, T.feuilles[i % 3]);
  }

  // Taille (blocs) : celle du pot pour l'ombre et le contour au sol
  let ymax = 0;
  for (const f of faces) for (const p of f) ymax = Math.max(ymax, p[1]);
  const taille = [(5.1 * 2) / B, ymax, (5.1 * 2) / B];
  return fin(taille);
}

// ---- La seringue, couchée le long de x (pointe vers +x) ----
const VERRE = { liquide: '#62f07f', liquideSombre: '#38c45c', graduation: '#1f7a3a', metal: '#d9dee8', metalSombre: '#9aa3b4', piston: '#f2f4f8', joint: '#3a3f4a', aiguille: '#f8fbff' };

export function seringue() {
  const { face, fin } = atelier();
  // Un cylindre à n pans le long de x, de x0 à x1, de rayon r, centré à hauteur h
  const tube = (x0, x1, r, h, n, teintes, fonds = true) => {
    const cercle = (x) => Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2 + Math.PI / n;
      return [x, h + Math.cos(a) * r, Math.sin(a) * r];
    });
    const A = cercle(x0);
    const Bc = cercle(x1);
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      face([A[k], A[k2], Bc[k2], Bc[k]], teintes[k % teintes.length]);
    }
    if (fonds) {
      face(A, teintes[0]);
      face(Bc, teintes[0]);
    }
  };
  const h = 3.2; // hauteur de l'axe (la collerette touche le sol)
  // Le corps : du liquide vert, avec des graduations
  const x0 = -7;
  const x1 = 5;
  for (let x = x0; x < x1; x += 3) {
    tube(x, Math.min(x1, x + 2.4), 2.3, h, 8, [VERRE.liquide, VERRE.liquideSombre]);
    if (x + 2.4 < x1) tube(x + 2.4, x + 3, 2.3, h, 8, [VERRE.graduation]);
  }
  // Collerette (les appuis des doigts) : une plaque large et fine
  tube(x0 - 1, x0, 3.2, h, 6, [VERRE.metal, VERRE.metalSombre]);
  // Piston : la tige et l'appui du pouce
  tube(x0 - 5.5, x0 - 1, 0.9, h, 4, [VERRE.metal, VERRE.metalSombre]);
  tube(x0 - 6.5, x0 - 5.5, 2.6, h, 8, [VERRE.piston, VERRE.metal]);
  // Embout, puis l'aiguille
  tube(x1, x1 + 1.6, 1.3, h, 6, [VERRE.joint, VERRE.metalSombre]);
  tube(x1 + 1.6, x1 + 8, 0.45, h, 4, [VERRE.aiguille, VERRE.metal]);
  // Recentrée en x (de x0 - 6.5 à x1 + 8)
  const dx = (x0 - 6.5 + x1 + 8) / 2;
  const { faces, ...reste } = fin([(x1 + 8 - (x0 - 6.5)) / B, (h + 3.2) / B, 6.4 / B]);
  for (const f of faces) for (const p of f) p[0] -= dx / B;
  return { faces, ...reste };
}

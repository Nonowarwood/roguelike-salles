// Les accessoires d'arme qu'on voit (CONFIG.accessoires) : leurs pièces en
// pixels, et la planche de l'arme en main recomposée avec elles.
//
// Une pièce est une petite grille de caractères : n = contour sombre,
// g / k = métal clair / sombre, G = verre, b = bleu, r = rouge, '.' = rien.
// Le laser et la poignée vont sous le canon, le silencieux au bout, la
// lunette et le holo dessus. Crosses et chargeurs ne se voient pas (ils
// iraient sur la crosse et le chargeur d'origine, dessinés avec l'arme).

export const PIECES = {
  laser: ['nnnnnn', 'nGggrn', 'nkkkkn', 'nnnnnn'],
  poignee: ['nnnn', 'nggn', 'nkgn', 'nkgn', 'nnnn'],
  silencieux: ['nnnnnnn', 'ggggggn', 'kkkkkkn', 'nnnnnnn'],
  lunette: ['.nnnnnnnnn.', 'nGgggggggkn', '.nnnnnnnnn.', '...n...n...'],
  holo: ['nnnnn', 'nbrbn', 'nnnnn'],
};
export const COUL_PIECES = { n: [10, 7, 13], g: [58, 63, 74], k: [37, 42, 51], G: [159, 216, 255], b: [47, 111, 154], r: [255, 42, 58] };

// Pièces visibles d'un jeu d'accessoires ({ emplacement: ref }), dans l'ordre de pose
export const piecesVisibles = (acc) => ['dessous', 'bouche', 'dessus'].map((e) => acc?.[e]).filter((r) => r && PIECES[r]);

// Longueur dont le silencieux prolonge le canon (px de la planche) : la balle part de son bout
export const ALLONGE_SILENCIEUX = 6;

// Marge ajoutée autour de chaque case de la planche recomposée
const MARGE = { gauche: 0, haut: 7, droite: 9, bas: 7 };

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// La planche de l'arme A (img.armes[i] : cases de A.case, réduites de
// A.taille autour du pivot, contour clair autour) avec ses accessoires
// visibles, collés au pixel sur chaque image. `sombre` : couleur du
// contour sombre des armes ; `clair` : celle du liseré extérieur.
// Rend { image, cl, ch, dx, dy } (dx, dy : où tombe le coin de l'ancienne
// case dans la nouvelle), ou null s'il n'y a rien à voir.
const cache = new WeakMap();
export function plancheAvecPieces(planche, A, acc, sombre, clair) {
  const voit = piecesVisibles(acc);
  if (!voit.length) return null;
  const cle = voit.join('+');
  const parPlanche = cache.get(planche) ?? new Map();
  cache.set(planche, parPlanche);
  if (parPlanche.has(cle)) return parPlanche.get(cle);

  const [cl0, ch0] = A.case;
  const cl = cl0 + MARGE.gauche + MARGE.droite;
  const ch = ch0 + MARGE.haut + MARGE.bas;
  const nx = Math.round(planche.width / cl0);
  const ny = Math.round(planche.height / ch0);
  const c = document.createElement('canvas');
  c.width = nx * cl;
  c.height = ny * ch;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g.drawImage(planche, i * cl0, j * ch0, cl0, ch0, i * cl + MARGE.gauche, j * ch + MARGE.haut, cl0, ch0);
  const D = g.getImageData(0, 0, c.width, c.height);
  const d = D.data;
  const L = c.width;
  const couleurs = { ...COUL_PIECES, n: hexRgb(sombre) };
  const blanc = hexRgb(clair);

  // Bouche et pivot dans la case réduite (A.taille), décalés de la marge
  const k = A.taille ?? 1;
  const [px, py] = A.pivot;
  const bx = Math.round(px + (A.bouche[0] - px) * k) + MARGE.gauche;
  const by = Math.round(py + (A.bouche[1] - py) * k) + MARGE.haut;
  const pivX = px + MARGE.gauche;

  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const ox = i * cl;
      const oy = j * ch;
      const plein = (x, y) => x >= 0 && y >= 0 && x < cl && y < ch && d[((oy + y) * L + ox + x) * 4 + 3] > 0;
      const collees = [];
      const coller = (lignes, x, y) =>
        lignes.forEach((l, dy) =>
          [...l].forEach((car, dx) => {
            const X = x + dx;
            const Y = y + dy;
            if (car === '.' || X < 0 || Y < 0 || X >= cl || Y >= ch) return;
            const q = ((oy + Y) * L + ox + X) * 4;
            const rgb = couleurs[car];
            d[q] = rgb[0];
            d[q + 1] = rgb[1];
            d[q + 2] = rgb[2];
            d[q + 3] = 255;
            collees.push([X, Y]);
          }),
        );
      // Bout du canon : le pixel plein le plus à droite près de la ligne de la bouche
      let bout = -1;
      let ligne = by;
      for (const dy of [0, -1, 1, -2, 2]) {
        for (let x = cl - 1; x >= bx - 8; x--)
          if (plein(x, by + dy)) {
            if (x > bout) {
              bout = x;
              ligne = by + dy;
            }
            break;
          }
        if (bout >= 0 && dy === 0) break;
      }
      if (bout < 0) continue; // (image vide, ou arme ailleurs pendant l'animation)
      const long = Math.max(8, bout - pivX); // longueur du pivot au bout
      const dessus = (x) => {
        let y = 0;
        while (y < ch && !plein(x, y)) y++;
        return y < ch ? y : -1;
      };
      const dessous = (x, depuis) => {
        let y = Math.max(0, depuis);
        while (y < ch && !plein(x, y)) y++; // (descend jusqu'à l'arme…)
        if (y >= ch) return -1;
        while (y < ch && plein(x, y)) y++; // (… puis la traverse)
        return y; // premier pixel vide sous l'arme
      };
      for (const r of voit) {
        const P = PIECES[r];
        if (r === 'silencieux') {
          // Sur le liseré sombre du bout, centré sur la bouche
          coller(P, bout - 1, ligne - 1);
        } else if (r === 'laser' || r === 'poignee') {
          // Sous le canon : le laser vers l'avant, la poignée plus en arrière
          const x = Math.round(bout - long * (r === 'laser' ? 0.22 : 0.42)) - (P[0].length >> 1);
          const y = dessous(x + (P[0].length >> 1), ligne - 2);
          if (y > 0) coller(P, x, y - 1);
        } else {
          // Lunette / holo : sur le dessus, entre la poignée et le bout
          const xc = Math.round(bout - long * (r === 'lunette' ? 0.5 : 0.42));
          const y = dessus(xc);
          if (y >= 0) coller(P, xc - (P[0].length >> 1), y - P.length + 1);
        }
      }
      // Liseré clair autour des pièces, là où il n'y a rien
      for (const [x, y] of collees)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= cl || Y >= ch || plein(X, Y)) continue;
          const q = ((oy + Y) * L + ox + X) * 4;
          d[q] = blanc[0];
          d[q + 1] = blanc[1];
          d[q + 2] = blanc[2];
          d[q + 3] = 255;
        }
    }
  g.putImageData(D, 0, 0);
  const res = { image: c, cl, ch, dx: MARGE.gauche, dy: MARGE.haut };
  parPlanche.set(cle, res);
  return res;
}

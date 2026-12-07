// Formes en biais de l'interface (la carte de l'arme, le bloc en haut à
// gauche, l'annonce) : des parallélogrammes en marches d'un pixel.

// Parallélogramme de l × h px : chaque rangée décalée de `pente` px par
// rangée en remontant (pente > 0 : le haut part vers la droite, < 0 : vers
// la gauche)
export function biais(g, x, y, l, h, pente, couleur) {
  g.fillStyle = couleur;
  for (let r = 0; r < h; r++) g.fillRect(Math.round(x + (h - 1 - r) * pente), y + r, l, 1);
}

// Une plaque de carte : son ombre de couleur décalée (`ombre` [dx, dy],
// `accent`), le noir rayé d'une ligne sur deux, et un filet d'un pixel tout
// autour (couleur `filet`)
export function plaque(g, x, y, l, h, pente, { accent, filet, ombre = [4, 4], encre = '#0a070d', ligne = '#10171a' }) {
  biais(g, x + ombre[0], y + ombre[1], l, h, pente, accent);
  biais(g, x, y, l, h, pente, encre);
  g.fillStyle = ligne;
  for (let r = 1; r < h - 1; r += 2) g.fillRect(Math.round(x + (h - 1 - r) * pente) + 1, y + r, l - 2, 1);
  g.fillStyle = filet;
  for (let r = 0; r < h; r++) {
    const rx = Math.round(x + (h - 1 - r) * pente);
    if (r === 0 || r === h - 1) g.fillRect(rx, y + r, l, 1);
    else {
      g.fillRect(rx, y + r, 1, 1);
      g.fillRect(rx + l - 1, y + r, 1, 1);
    }
  }
}

// La boîte des pixels pleins d'une image : [milieu x, milieu y, largeur,
// hauteur] (gardée : une image ne change pas)
const boites = new WeakMap();
export function boiteOpaque(im) {
  const deja = boites.get(im);
  if (deja) return deja;
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let [x0, y0, x1, y1] = [c.width, c.height, -1, -1];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const b = x1 < 0 ? [c.width / 2, c.height / 2, 0, 0] : [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, x1 - x0 + 1, y1 - y0 + 1];
  boites.set(im, b);
  return b;
}

// Un fond en biais de l × h px centré sur (cx, cy) : sous un objet en 3D de
// l'interface, pour qu'on le voie sur le noir des cartes
export function socle(g, cx, cy, l, h, pente, couleur = '#26332f') {
  biais(g, Math.round(cx - l / 2 - ((h - 1) * pente) / 2), Math.round(cy - h / 2), l, h, pente, couleur);
}

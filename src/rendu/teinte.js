// Remplace des couleurs exactes dans une image (au pixel près, sans
// tolérance) et rend une toile utilisable comme une image. Sert à peindre les
// mains des armes de la couleur du héros (CONFIG.maniement.couleurs).

const enRVB = (h) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function remplacerCouleurs(image, de, vers) {
  const c = document.createElement('canvas');
  c.width = image.naturalWidth || image.width;
  c.height = image.naturalHeight || image.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  if (!de?.length) return c;
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const table = new Map(de.map((h, i) => [enRVB(h).join(','), enRVB(vers[Math.min(i, vers.length - 1)])]));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const v = table.get(`${d[i]},${d[i + 1]},${d[i + 2]}`);
    if (!v) continue;
    d[i] = v[0];
    d[i + 1] = v[1];
    d[i + 2] = v[2];
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Réduit (ou agrandit) chaque case d'une planche de `k`, autour du point
// `pivot` de la case (qui ne bouge pas), au pixel le plus proche.
export function retaillerCases(image, [cl, ch], [px, py], k) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  if (k === 1) {
    c.getContext('2d').drawImage(image, 0, 0);
    return c;
  }
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < c.height; y += ch) {
    for (let x = 0; x < c.width; x += cl) {
      g.save();
      g.beginPath();
      g.rect(x, y, cl, ch);
      g.clip();
      g.translate(x + px, y + py);
      g.scale(k, k);
      g.drawImage(image, x, y, cl, ch, -px, -py, cl, ch);
      g.restore();
    }
  }
  return c;
}

// Contour extérieur d'un pixel (les 4 voisins, comme celui de Dicehead) autour
// de tout ce qui n'est pas transparent, sans déborder d'une case à l'autre.
export function contourCases(image, [cl, ch], couleur) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  if (!couleur) return c;
  const W = c.width;
  const H = c.height;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const plein = (x, y) => d[(y * W + x) * 4 + 3] > 0;
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  const ajout = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (plein(x, y)) continue;
      const cx = x % cl;
      const cy = y % ch;
      if ((cx > 0 && plein(x - 1, y)) || (cx < cl - 1 && plein(x + 1, y)) || (cy > 0 && plein(x, y - 1)) || (cy < ch - 1 && plein(x, y + 1))) ajout.push(y * W + x);
    }
  }
  for (const i of ajout) {
    d[i * 4] = r;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// L'anneau blanc des sprites du pack Dicehead (héros, jeton, bouteille),
// repeint de `couleur` : chaque pixel blanc au bord du sprite (un voisin
// transparent, ou le bord de sa case) — à l'intérieur, rien ne change.
export function noircirAnneau(image, [cl, ch], couleur) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const W = c.width;
  const H = c.height;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const vide = (x, y) => d[(y * W + x) * 4 + 3] === 0;
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  const bord = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (d[o + 3] === 0 || d[o] < 235 || d[o + 1] < 235 || d[o + 2] < 235) continue;
      const cx = x % cl;
      const cy = y % ch;
      if (cx === 0 || cy === 0 || cx === cl - 1 || cy === ch - 1 || vide(x - 1, y) || vide(x + 1, y) || vide(x, y - 1) || vide(x, y + 1)) bord.push(o);
    }
  for (const o of bord) {
    d[o] = r;
    d[o + 1] = v;
    d[o + 2] = b;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Silhouette : chaque pixel plein prend la couleur donnée (flash quand on est touché).
export function silhouette(image, couleur) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = couleur;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

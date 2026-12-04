// La prairie « shader » : par-dessus les tuiles d'herbe, des milliers de
// petits brins (2 à 3 pixels) un ton plus clair que le sol, groupés en
// touffes plus ou moins denses, qui se penchent avec le vent (vent.js : les
// rafales les couchent et les éclaircissent, les pieds les écartent). Puis de
// grandes ombres de nuages glissent sur le pré, bord tramé pixel par pixel.
//
// Tout est calculé pixel par pixel dans un tampon de la taille de la salle,
// recopié dans une toile à chaque image (comme un shader, mais en JS).
// Réglages : CONFIG.sol.brins et CONFIG.sol.nuages.

import { hacher } from './sol.js';

// Bruit doux (valeurs 0..1) sur une grille de pas `e`, qui se répète tous les
// `periode` pixels si on la donne (pour les nuages qui défilent sans fin).
function bruit(x, y, e, sel, periode = 0) {
  if (periode) e = periode / Math.max(1, Math.round(periode / e)); // une maille entière par période : pas de couture
  const fx = x / e;
  const fy = y / e;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const u = fx - ix;
  const v = fy - iy;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const n = periode ? Math.round(periode / e) : 0;
  const h = (a, b) => hacher(n ? ((a % n) + n) % n : a, n ? ((b % n) + n) % n : b, sel);
  const a = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * su;
  const b = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * su;
  return a + (b - a) * sv;
}

// Trame de Bayer 4×4 (0..1) : le bord des ombres en damier, comme en pixel art.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const rgba = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
const melanger = (c, d, t) => [0, 1, 2].map((i) => Math.round(c[i] + (d[i] - c[i]) * t));

export function creerPrairie(s, fond, vent, graine) {
  const B = s.brins;
  const N = s.nuages;
  const W = fond.width;
  const H = fond.height;
  const px = fond.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const herbe = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const i = (y * W + x) * 4;
    return px[i + 3] > 0 && px[i + 1] >= px[i] && px[i + 1] > px[i + 2];
  };

  // Semis des brins : une grille resserrée, chaque case garde (ou non) un brin
  // selon la densité des touffes à cet endroit.
  const brins = [];
  const gx = graine.x * 16;
  const gy = graine.y * 16;
  const p = B.pas;
  for (let cy = 0; cy < H; cy += p) {
    for (let cx = 0; cx < W; cx += p) {
      const X = gx + cx;
      const Y = gy + cy;
      const x = cx + Math.floor(hacher(X, Y, 61) * p);
      const y = cy + Math.floor(hacher(X, Y, 62) * p);
      if (y < B.marge || !herbe(x, y) || !herbe(x, y - 2)) continue;
      const touffe = bruit(X, Y, B.touffes.echelle, 63) * 0.7 + bruit(X, Y, B.touffes.echelle / 3, 64) * 0.3;
      const densite = Math.max(0, (touffe - B.touffes.seuil) / (1 - B.touffes.seuil));
      if (hacher(X, Y, 65) > densite * B.densite) continue;
      const i = (y * W + x) * 4;
      const sol = [px[i], px[i + 1], px[i + 2]];
      const ton = B.clair * (0.75 + 0.5 * hacher(X, Y, 66));
      const corps = melanger(sol, B.couleur, ton);
      const pointe = melanger(sol, B.couleur, Math.min(1, ton + B.pointe));
      const vif = melanger(sol, B.couleur, Math.min(1, ton + B.pointe + B.rafale));
      brins.push({
        x,
        y,
        h: hacher(X, Y, 67) < 0.5 ? 2 : 3,
        sens: hacher(X, Y, 68) < 0.5 ? -1 : 1, // brin penché d'origine d'un côté ou de l'autre
        corps: rgba(...corps),
        pointe: rgba(...pointe),
        vif: rgba(...vif),
      });
    }
  }

  // Champ de nuages précalculé, qui se répète tous les `periode` pixels.
  const P = N.periode;
  const nuages = new Float32Array(P * P);
  for (let y = 0; y < P; y++) {
    for (let x = 0; x < P; x++) {
      nuages[y * P + x] = bruit(x, y, N.echelle, 71, P) * 0.65 + bruit(x, y, N.echelle / 2.5, 72, P) * 0.35;
    }
  }
  const ombre = rgba(...N.couleur, Math.round(N.opacite * 255));

  const toile = document.createElement('canvas');
  toile.width = W;
  toile.height = H;
  const g = toile.getContext('2d');
  const image = g.createImageData(W, H);
  const tampon = new Uint32Array(image.data.buffer);
  const toileNuages = document.createElement('canvas');
  toileNuages.width = W;
  toileNuages.height = H;
  const gn = toileNuages.getContext('2d');
  const imageNuages = gn.createImageData(W, H);
  const tamponNuages = new Uint32Array(imageNuages.data.buffer);
  let tempsNuages = -1;

  const poser = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < W && y < H) tampon[y * W + x] = c;
  };

  // Les brins, penchés par le vent et les pieds ([x, y, rayon] à la suite).
  function dessinerBrins(ctx, ox, oy, temps, pieds) {
    tampon.fill(0);
    const M = B.penchee;
    for (const b of brins) {
      const { penche, lumiere } = vent.pencher(b.x, b.y, temps, pieds);
      const l = Math.max(-M, Math.min(M, Math.round(penche * B.souplesse + b.sens * 0.3)));
      poser(b.x, b.y, b.corps);
      if (b.h === 3) poser(b.x + Math.round(l * 0.5), b.y - 1, b.corps);
      poser(b.x + l, b.y - b.h + 1, lumiere ? b.vif : b.pointe);
    }
    g.putImageData(image, 0, 0);
    ctx.drawImage(toile, ox, oy);
  }

  // Les ombres de nuages, recalculées seulement quand elles ont bougé d'un pixel.
  function dessinerNuages(ctx, ox, oy, temps) {
    const dx = Math.floor(temps * N.vitesse[0]);
    const dy = Math.floor(temps * N.vitesse[1]);
    const cle = dx * 100003 + dy;
    if (cle !== tempsNuages) {
      tempsNuages = cle;
      const sx = (((graine.x * 16 - dx) % P) + P) % P;
      const sy = (((graine.y * 16 - dy) % P) + P) % P;
      for (let y = 0; y < H; y++) {
        const ly = ((y + sy) % P) * P;
        const by = (y & 3) * 4;
        const o = y * W;
        for (let x = 0; x < W; x++) {
          const v = nuages[ly + ((x + sx) % P)];
          tamponNuages[o + x] = v > N.couverture + (BAYER[by + (x & 3)] - 0.5) * N.fondu ? ombre : 0;
        }
      }
      gn.putImageData(imageNuages, 0, 0);
    }
    ctx.drawImage(toileNuages, ox, oy);
  }

  return { dessinerBrins, dessinerNuages, nombre: brins.length };
}

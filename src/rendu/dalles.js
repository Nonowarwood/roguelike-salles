// Les dalles de la ruine : le vieux sol de pierre que l'herbe a recouvert.
// Une toile de la taille de la salle, posée sous l'herbe là où le générateur
// (sol.js) mettait de la terre battue : rangées de dalles de tailles inégales,
// joints sombres, arête claire en haut et à gauche (le soleil vient de là),
// ombre en bas et à droite, grain, fissures, mousse dans les joints. Quelques
// dalles manquent : on y voit la terre (laissées transparentes).
//
// Tout vient d'un hasard fixé par la graine de la salle. Réglages :
// CONFIG.sol.dalles (palette, tailles, parts de fissures, de mousse, de trous).

import { hacher } from './sol.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lisse = (t) => t * t * (3 - 2 * t);
function bruit(x, y, sel) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = lisse(x - xi);
  const fy = lisse(y - yi);
  const a = hacher(xi, yi, sel);
  const b = hacher(xi + 1, yi, sel);
  const c = hacher(xi, yi + 1, sel);
  const d = hacher(xi + 1, yi + 1, sel);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function creerDalles(D, W, H, graine) {
  const g = (graine.x * 7919 + graine.y * 104729) | 0;
  const h = (a, b, c) => hacher(a + g, b - g, c);
  const P = {
    pierres: D.pierres.map(hex), // tons de base (une dalle en prend un)
    clair: hex(D.clair),
    sombre: hex(D.sombre),
    joint: hex(D.joint),
    mousse: hex(D.vert),
    mousseClair: hex(D.vertClair),
  };
  const toile = document.createElement('canvas');
  toile.width = W;
  toile.height = H;
  const ctx = toile.getContext('2d');
  const im = ctx.createImageData(W, H);
  const px = im.data;
  const poser = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4;
    px[o] = c[0];
    px[o + 1] = c[1];
    px[o + 2] = c[2];
    px[o + 3] = a;
  };
  const melange = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // Rangées de hauteurs inégales ; dans chaque rangée, des dalles de
  // largeurs inégales (joints décalés d'une rangée à l'autre)
  const dalles = [];
  let y = D.origine ?? -Math.floor(h(0, 0, 1) * 10); // (`origine` : où commence la première rangée)
  for (let r = 0; y < H; r++) {
    const hr = D.hauteurs[Math.floor(h(r, 0, 2) * D.hauteurs.length)];
    let x = -Math.floor(h(r, 1, 3) * 24);
    for (let k = 0; x < W; k++) {
      const l = D.largeurs[Math.floor(h(r, k, 4) * D.largeurs.length)];
      dalles.push({ x0: x, y0: y, x1: x + l, y1: y + hr, r, k });
      x += l;
    }
    y += hr;
  }

  for (const d of dalles) {
    const { x0, y0, x1, y1, r, k } = d;
    const trou = h(r, k, 5) < D.trous;
    // Joint : la première colonne et la première rangée de la dalle
    for (let x = x0; x < x1; x++) poser(x, y0, P.joint);
    for (let yy = y0; yy < y1; yy++) poser(x0, yy, P.joint);
    if (trou) {
      // dalle arrachée : de la terre (transparent), bord ébréché
      for (let x = x0 + 1; x < x1; x++) for (let yy = y0 + 1; yy < y1; yy++) poser(x, yy, P.joint, 0);
      for (let x = x0 + 1; x < x1; x++) if (h(x, y0, 6) < 0.5) poser(x, y0 + 1, P.sombre);
      continue;
    }
    const base = P.pierres[Math.floor(h(r, k, 7) * P.pierres.length)];
    const use = h(r, k, 8); // usure : plus claire et plus lisse au milieu des passages
    const fissure = h(r, k, 9) < D.fissures;
    for (let x = x0 + 1; x < x1; x++) {
      for (let yy = y0 + 1; yy < y1; yy++) {
        // coins arrondis : le pixel du coin reste joint
        const coin = (x === x0 + 1 || x === x1 - 1) && (yy === y0 + 1 || yy === y1 - 1);
        if (coin) {
          poser(x, yy, P.joint);
          continue;
        }
        let c = base;
        if (yy === y0 + 1 || x === x0 + 1) c = melange(base, P.clair, 0.55);
        else if (yy === y1 - 1 || x === x1 - 1) c = melange(base, P.sombre, 0.6);
        else {
          // grain : taches douces + points isolés
          const n = bruit(x / 4, yy / 4, 13 + g);
          if (n > 0.72) c = melange(base, P.sombre, 0.28);
          else if (n < 0.22 && use > 0.4) c = melange(base, P.clair, 0.2);
          const p = h(x, yy, 10);
          if (p < 0.035) c = melange(base, P.sombre, 0.45);
          else if (p > 0.985) c = melange(base, P.clair, 0.45);
        }
        poser(x, yy, c);
      }
    }
    // Fissure : un trait sombre qui part d'un bord, éclairé dessous
    if (fissure) {
      let fx = x0 + 2 + Math.floor(h(r, k, 11) * (x1 - x0 - 4));
      let fy = y0 + 1;
      const pas = 3 + Math.floor(h(r, k, 12) * (y1 - y0 - 3));
      for (let s = 0; s < pas; s++) {
        poser(fx, fy, P.joint);
        if (h(fx, fy, 14) < 0.5) poser(fx + 1, fy, melange(base, P.clair, 0.35));
        fy++;
        const v = h(fx, fy, 15);
        if (v < 0.3) fx--;
        else if (v > 0.7) fx++;
        if (fx <= x0 + 1 || fx >= x1 - 1) break;
      }
    }
  }

  // Mousse : par taches (bruit à grande échelle), d'abord dans les joints,
  // puis qui déborde un peu sur la pierre autour
  for (let yy = 0; yy < H; yy++) {
    for (let x = 0; x < W; x++) {
      const o = (yy * W + x) * 4;
      if (!px[o + 3]) continue;
      const m = bruit(x / D.mousseEchelle, yy / D.mousseEchelle, 21 + g) + (h(x, yy, 22) - 0.5) * 0.18;
      if (m < 1 - D.mousse) continue;
      const estJoint = px[o] === P.joint[0] && px[o + 1] === P.joint[1] && px[o + 2] === P.joint[2];
      const fort = (m - (1 - D.mousse)) / D.mousse;
      if (estJoint) poser(x, yy, h(x, yy, 23) < 0.3 ? P.mousseClair : P.mousse);
      else if (fort > 0.35 && h(x, yy, 24) < fort * 0.7) poser(x, yy, h(x, yy, 25) < 0.4 ? P.mousseClair : melange([px[o], px[o + 1], px[o + 2]], P.mousse, 0.6));
    }
  }
  ctx.putImageData(im, 0, 0);
  return toile;
}

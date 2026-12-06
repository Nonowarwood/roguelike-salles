// Vieillir les murs de la ruine : sur la toile des murs déjà assemblée
// (rendu/murs.js), chaque face de mur reçoit, au hasard fixé par la graine de
// la salle :
// - des éboulements : le haut du mur effondré par endroits (bords en marches
//   de briques, la corniche du mur restant au fond, le dehors sombre derrière) ;
// - des pilastres : des piliers en saillie qui rythment les grands murs ;
// - des briques manquantes (un creux sombre) ou d'une autre teinte ;
// - des fissures, des coulures d'eau sous la corniche ;
// - du lierre qui pend du haut du mur, de la mousse sur le dessus.
// Une face : { x0, x1, y0, haut, bord } en px de la toile (y0 : le haut du
// mur ; `bord` : un mur du tour de la salle, où sont les portes). Sur la face :
// le dessus (16 px), la corniche (16 px), puis les rangées de briques (8 px).
// Réglages : CONFIG.murs.details.

import { hacher } from './sol.js';

const DESSUS = 16;
const CORNICHE = 32;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function detaillerMurs(D, g, L, H, faces, portes, graine, X) {
  const im = g.getImageData(0, 0, L, H);
  const px = im.data;
  const sel = (graine.x * 7919 + graine.y * 104729) | 0;
  let n = 0;
  const h = (a, b = 0) => hacher(sel + a, b, n);
  const dans = (x, y) => x >= 0 && y >= 0 && x < L && y < H;
  const lire = (x, y) => {
    const o = (y * L + x) * 4;
    return [px[o], px[o + 1], px[o + 2], px[o + 3]];
  };
  const ecrire = (x, y, c) => {
    if (!dans(x, y)) return;
    const o = (y * L + x) * 4;
    px[o] = c[0];
    px[o + 1] = c[1];
    px[o + 2] = c[2];
    px[o + 3] = 255;
  };
  const fois = (x, y, f) => {
    if (!dans(x, y)) return;
    const o = (y * L + x) * 4;
    if (!px[o + 3]) return;
    px[o] = Math.min(255, px[o] * f);
    px[o + 1] = Math.min(255, px[o + 1] * f);
    px[o + 2] = Math.min(255, px[o + 2] * f);
  };
  const vers = (x, y, c, t) => {
    if (!dans(x, y)) return;
    const o = (y * L + x) * 4;
    if (!px[o + 3]) return;
    px[o] += (c[0] - px[o]) * t;
    px[o + 1] += (c[1] - px[o + 1]) * t;
    px[o + 2] += (c[2] - px[o + 2]) * t;
  };
  const luma = (x, y) => {
    const o = (y * L + x) * 4;
    return px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114;
  };
  const portesX = (portes ?? []).filter((p) => p.cote === 'haut').map((p) => X(p.pos));
  const libre = (f, a, b) => !f.bord || !portesX.some((p) => b > p - D.porte && a < p + D.porte);
  // Places le long d'une face, tous les ~`ecart` px (dont `part` gardées)
  let occupe = []; // (pilastres et éboulements ne se chevauchent pas)
  const places = (f, ecart, part, largeur, fn, reserver = false) => {
    let x = f.x0 + 6 + h(1, f.x0) * ecart * 0.7;
    for (let i = 0; x < f.x1 - 6; i++) {
      n++;
      const w = Math.round(largeur[0] + h(2, i) * (largeur[1] - largeur[0]));
      if (x + w < f.x1 - 6 && h(3, i) < part && libre(f, x, x + w) && (!reserver || !occupe.some(([a, b]) => x + w > a && x < b))) {
        fn(Math.round(x), w, i);
        if (reserver) occupe.push([x - 4, x + w + 4]);
      }
      x += w + ecart * (0.5 + h(4, i));
    }
  };
  // Une brique : les pixels clairs autour de (x, y), bornés par les joints
  // sombres ; null si ce n'est pas une brique (trop grande, ou un joint)
  const brique = (x, y, fy0, fy1) => {
    const seuil = luma(x, y) * 0.78;
    if (luma(x, y) < 90) return null;
    const vu = new Set([y * L + x]);
    const pile = [[x, y]];
    const res = [];
    while (pile.length) {
      const [a, b] = pile.pop();
      res.push([a, b]);
      if (res.length > 200) return null;
      for (const [u, v] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
        if (u < 0 || u >= L || v < fy0 || v >= fy1 || vu.has(v * L + u)) continue;
        vu.add(v * L + u);
        if (luma(u, v) >= seuil) pile.push([u, v]);
      }
    }
    return res.length >= 12 ? res : null;
  };

  const E = D.eboulements;
  const dehors = hex(D.dehors);
  const [cDessus, cArete, cOmbre] = E.tons.map(hex);
  const lierre = D.lierre.tons.map(hex);
  const pierres = D.pilastres.tons.map(hex);
  const melange = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  for (const f of faces) {
    occupe = [];
    const fy0 = f.y0 + CORNICHE;
    const fy1 = f.y0 + f.haut - 6; // (pas dans l'herbe du pied)
    const long = f.x1 - f.x0;

    // Pilastres : une colonne de gros blocs de pierre en saillie (joints
    // tous les `bloc` px), arête éclairée à gauche, ombre à droite et sur le
    // mur ; chapiteau plus large en haut, socle en bas
    places(f, D.pilastres.ecart, D.pilastres.part, [D.pilastres.largeur, D.pilastres.largeur], (x, w, i) => {
      const P = D.pilastres;
      const y0 = f.y0 + DESSUS;
      const y1 = f.y0 + f.haut;
      for (let y = y0; y < y1; y++) {
        const k = Math.floor((y - y0) / P.bloc);
        const joint = (y - y0) % P.bloc === 0;
        const ton = pierres[Math.floor(h(80 + k, i) * pierres.length)];
        for (let u = 0; u < w; u++) {
          let c = ton;
          if (joint) c = cOmbre;
          else if (u === 0) c = melange(ton, [255, 250, 230], 0.35);
          else if (u === w - 1) c = melange(ton, cOmbre, 0.55);
          else if ((y - y0) % P.bloc === 1) c = melange(ton, [255, 250, 230], 0.18);
          else if (h(90, (y * 31 + u) | 0) < 0.06) c = melange(ton, cOmbre, 0.3);
          ecrire(x + u, y, c);
        }
        fois(x + w, y, 0.62);
        fois(x + w + 1, y, 0.78);
        fois(x + w + 2, y, 0.9);
      }
      for (const [ya, yb, deb] of [[y0 - 3, y0 + 2, 2], [y1 - 6, y1, 1]]) {
        for (let y = ya; y < yb; y++) for (let u = -deb; u < w + deb; u++) ecrire(x + u, y, y === ya ? cArete : y === yb - 1 ? cOmbre : cDessus);
      }
    }, true);

    // Briques d'une autre teinte (plus sombre, plus claire, moussue)
    for (let i = 0, nb = Math.round(long * D.teintes); i < nb; i++) {
      n++;
      const x = Math.floor(f.x0 + h(10, i) * long);
      const y = Math.floor(fy0 + h(11, i) * (fy1 - fy0));
      const b = brique(x, y, fy0, fy1);
      if (!b) continue;
      const t = h(12, i);
      for (const [a, c] of b) {
        if (t < 0.4) fois(a, c, 0.86);
        else if (t < 0.7) fois(a, c, 1.08);
        else vers(a, c, lierre[1], 0.32);
      }
    }

    // Coulures d'eau : sous la corniche, une traînée plus sombre qui s'efface
    for (let i = 0, nb = Math.round(long * D.coulures); i < nb; i++) {
      n++;
      const x = Math.floor(f.x0 + h(20, i) * long);
      const w = 2 + Math.floor(h(21, i) * 5);
      const len = 12 + h(22, i) * (f.haut - CORNICHE);
      for (let y = f.y0 + CORNICHE - 4; y < f.y0 + CORNICHE - 4 + len && y < f.y0 + f.haut; y++) {
        const t = (y - (f.y0 + CORNICHE - 4)) / len;
        const bord = Math.round((h(23, y) - 0.5) * 2);
        for (let u = bord; u < w - (h(24, y) < 0.3 ? 1 : 0); u++) fois(x + u, y, 0.88 + 0.12 * t);
      }
    }

    // Briques manquantes : un creux sombre, ombré en haut, un liseré clair en bas
    for (let i = 0, nb = Math.round(long * D.manquantes); i < nb; i++) {
      n++;
      const x = Math.floor(f.x0 + h(30, i) * long);
      const y = Math.floor(fy0 + h(31, i) * (fy1 - fy0));
      const b = brique(x, y, fy0, fy1);
      if (!b) continue;
      let haut = Infinity;
      let bas = -Infinity;
      for (const [, c] of b) {
        haut = Math.min(haut, c);
        bas = Math.max(bas, c);
      }
      for (const [a, c] of b) {
        if (c === bas) fois(a, c, 0.75);
        else {
          ecrire(a, c, c <= haut + 1 ? [38, 27, 30] : [62, 46, 44]);
          if (h(32, a * 7 + c) < 0.12) ecrire(a, c, [86, 66, 58]); // (un éclat)
        }
      }
    }

    // Fissures : un trait sombre qui serpente vers le bas, éclairé à droite
    for (let i = 0, nb = Math.round(long * D.fissures); i < nb; i++) {
      n++;
      let x = Math.floor(f.x0 + 4 + h(40, i) * (long - 8));
      let y = Math.floor(f.y0 + DESSUS + h(41, i) * 20);
      const len = 8 + h(42, i) * 28;
      for (let s = 0; s < len && y < fy1; s++) {
        if (luma(x, y) > 70) {
          ecrire(x, y, [64, 36, 38]);
          fois(x + 1, y, 1.15);
        }
        y++;
        const v = h(43, s + i * 31);
        if (v < 0.28) x--;
        else if (v > 0.72) x++;
      }
    }

    // Éboulements : un pan du haut du mur s'est effondré. Le mur y est plus
    // bas : derrière, le dehors sombre ; dessous, le dessus du mur restant
    // (la bande du dessus recopiée plus bas), puis la face reprend. Bords en
    // marches de briques, assombris.
    places(f, E.ecart, E.part, E.largeur, (x, w, i) => {
      const dep = Math.round(E.profondeur[0] + h(50, i) * (E.profondeur[1] - E.profondeur[0]));
      const mid = Math.round(x + w / 2);
      const bas = new Map(); // colonne → de combien elle est abaissée
      for (let y = 0; y < dep; y += 4) {
        const u = y / dep;
        const m = y / 4;
        const base = (w / 2) * (1 - Math.pow(u, 2));
        const dg = Math.round((base + (h(51, m) - 0.5) * 8) / 4) * 4;
        const dd = Math.round((base + (h(52, m) - 0.5) * 8) / 4) * 4;
        for (let a = mid - dg; a < mid + dd; a++) if (a >= f.x0 && a < f.x1) bas.set(a, Math.min(dep, y + 4));
      }
      // (copie de la bande du dessus d'origine, avant d'écrire)
      const dessus = new Map();
      for (const a of bas.keys()) {
        const col = [];
        for (let y = 0; y < DESSUS; y++) col.push(lire(a, f.y0 + y));
        dessus.set(a, col);
      }
      for (const [a, d] of bas) {
        for (let y = 0; y < d; y++) ecrire(a, f.y0 + y, dehors);
        const col = dessus.get(a);
        for (let y = 0; y < DESSUS; y++) ecrire(a, f.y0 + d + y, col[y]);
        ecrire(a, f.y0 + d, cArete);
        fois(a, f.y0 + d + DESSUS, 0.55);
      }
      // bords cassés : le côté du mur resté debout, dans l'ombre
      for (const [a, d] of bas) {
        for (const u of [a - 1, a + 1]) {
          const du = bas.get(u) ?? 0;
          for (let y = du; y < d + DESSUS; y++) if (!bas.has(u) || y >= du + DESSUS) fois(u, f.y0 + y, u < a ? 0.82 : 0.6);
        }
      }
      // quelques blocs tombés au pied du mur, sur le sol
      for (let k = 0; k < 2 + w / 8; k++) {
        const bx = Math.round(x - 3 + h(53, k) * (w + 6));
        const by = Math.round(f.y0 + f.haut + 1 + h(54, k) * 7);
        const bl = 2 + Math.floor(h(55, k) * 3);
        for (let u = 0; u < bl; u++) {
          for (let v = 0; v < 2; v++) ecrire(bx + u, by + v, v === 0 ? cArete : cDessus);
          fois(bx + u + 1, by + 2, 0.55);
        }
      }
    }, true);

    // Lierre : un rideau de tiges qui pendent du haut du mur, couvertes de
    // feuilles (petits losanges de trois tons), plus touffu en haut ; une
    // touffe de mousse sur le dessus autour
    places(f, D.lierre.ecart, D.lierre.part, [1, 1], (x0, w, i) => {
      const brins = 2 + Math.floor(h(60, i) * 5);
      const feuille = (x, y, t) => {
        ecrire(x, y, t);
        ecrire(x + 1, y, t);
        ecrire(x, y + 1, melange(t, lierre[0], 0.5));
        if (h(76, x * 13 + y) < 0.5) ecrire(x - 1, y, melange(t, lierre[0], 0.3));
        ecrire(x + 1, y - 1, lierre[3]);
      };
      for (let k = 0; k < brins; k++) {
        n++;
        let x = x0 + Math.round((h(61, k) - 0.5) * 12);
        const len = D.lierre.longueur[0] + Math.pow(h(62, k), 1.4) * (D.lierre.longueur[1] - D.lierre.longueur[0]);
        const debut = f.y0 + DESSUS - 3 - Math.floor(h(63, k) * 6);
        for (let s = 0; s < len; s++) {
          const y = debut + s;
          if (y >= f.y0 + f.haut - 2) break;
          ecrire(x, y, lierre[0]);
          const dens = 0.75 - 0.45 * (s / len);
          if (h(64, s) < dens) {
            const c = h(65, s) < 0.5 ? -2 : 1;
            feuille(x + c, y, lierre[1 + Math.floor(h(66, s) * 3)]);
          }
          if (h(69, s) < 0.15) x += h(70, s) < 0.5 ? -1 : 1;
        }
      }
      // touffe en haut : feuilles serrées sur le dessus et la corniche
      for (let k = 0; k < 14 + h(71, i) * 14; k++) {
        const a = x0 + Math.round((h(72, k) - 0.5) * 18);
        const b = f.y0 + DESSUS - 8 + Math.floor(Math.pow(h(73, k), 1.5) * 14);
        feuille(a, b, lierre[1 + Math.floor(h(74, k) * 3)]);
      }
    });
  }
  g.putImageData(im, 0, 0);
}

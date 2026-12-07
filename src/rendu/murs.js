// Les murs d'une salle, assemblés à son entrée à partir du gabarit de salle
// du pack « Resurrected RPG » (public/sprites/murs/salle.png, CONFIG.murs) :
// le gabarit est découpé en tranches (coins, côtés, mur du haut, rebord du
// bas) que l'on pose le long du bord du sol, quelle que soit la forme de la
// salle (jeu/forme.js) : une face de mur au-dessus de chaque bout de sol qui
// a un mur au nord, un rebord en dessous de chaque bout de sol qui a un mur
// au sud, un côté à gauche et à droite. Les coins ne sont posés qu'aux
// angles saillants (un angle rentrant n'a pas de coin dans le gabarit).
// L'intérieur des blocs de mur est peint de la couleur du fond, et l'ombre
// des murs tombe sur l'herbe. Résultat : une toile posée en (x, y) par
// rapport au coin haut-gauche du sol.

import { dehors } from '../jeu/forme.js';
import { detaillerMurs } from './murs-details.js';
import { creerDalles } from './dalles.js';

// `details` (facultatif) : { graine, portes } pour vieillir les murs
// (rendu/murs-details.js : éboulements, pilastres, lierre…)
export function construireMurs(cfg, gabarit, masque, details = null) {
  const M = cfg.murs;
  const T = cfg.salle.tuile;
  const { nx, ny } = masque;
  const W = nx * T;
  const H = ny * T;
  const [cg, cd] = M.cotes;
  const [i0, i1] = M.interieur;
  const periode = i1 - i0;
  const haut = M.bandes.reduce((n, [a, b]) => n + b - a, 0);
  const [b0, b1] = M.bas;
  const [l0, l1] = M.longCote;
  const gw = gabarit.width;
  // (une case d'obstacle, 2 : du sol pour les murs, jeu/ruine.js)
  const sol = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && masque.sol[r * nx + c] >= 1;

  const c = document.createElement('canvas');
  c.width = cg + W + cd;
  c.height = haut + H + (b1 - b0);
  const g = c.getContext('2d');
  // Coordonnées du sol → toile
  const X = (x) => cg + x;
  const Y = (y) => haut + y;
  const poser = (sx, sy, l, h, dx, dy) => g.drawImage(gabarit, sx, sy, l, h, X(dx), Y(dy), l, h);
  // Bande horizontale de xa à xb (px du sol), avec ou sans ses coins
  const rangee = (sy, h, dy, xa, xb, coinG, coinD) => {
    if (coinG) poser(0, sy, cg, h, xa - cg, dy);
    if (coinD) poser(gw - cd, sy, cd, h, xb, dy);
    for (let x = xa; x < xb; x += periode) poser(i0, sy, Math.min(periode, xb - x), h, x, dy);
  };
  // Bouts de sol consécutifs d'une rangée r dont la case voisine (dr) est un mur
  const bouts = (r, dr) => {
    const liste = [];
    let a = -1;
    for (let k = 0; k <= nx; k++) {
      const ok = k < nx && sol(k, r) && !sol(k, r + dr);
      if (ok && a < 0) a = k;
      if (!ok && a >= 0) {
        liste.push([a, k - 1]);
        a = -1;
      }
    }
    return liste;
  };

  // Intérieur des blocs de mur (pas le dehors : on y voit le vide)
  g.fillStyle = cfg.ecran.fond;
  const horsSalle = dehors(masque);
  for (let r = 0; r < ny; r++) for (let k = 0; k < nx; k++) if (!sol(k, r) && !horsSalle[r * nx + k]) g.fillRect(X(k * T), Y(r * T), T, T);

  // Ombres sur l'herbe (lumière venant d'en haut)
  for (let r = 0; r < ny; r++)
    for (let k = 0; k < nx; k++) {
      if (!sol(k, r)) continue;
      const x = X(k * T);
      const y = Y(r * T);
      if (!sol(k, r - 1)) {
        g.fillStyle = 'rgba(15,10,25,0.35)';
        g.fillRect(x, y, T, 3);
        g.fillStyle = 'rgba(15,10,25,0.18)';
        g.fillRect(x, y + 3, T, 4);
      }
      for (const [dk, x1, x2] of [[-1, x, x + 2], [1, x + T - 2, x + T - 4]]) {
        if (sol(k + dk, r)) continue;
        g.fillStyle = 'rgba(15,10,25,0.35)';
        g.fillRect(x1, y, 2, T);
        g.fillStyle = 'rgba(15,10,25,0.18)';
        g.fillRect(x2, y, 2, T);
      }
    }

  // Côtés le long du sol
  for (let k = 0; k < nx; k++) {
    for (const [dk, sx, l, dx] of [[-1, 0, cg, -cg], [1, gw - cd, cd, T]]) {
      let r = 0;
      while (r < ny) {
        if (!(sol(k, r) && !sol(k + dk, r))) {
          r++;
          continue;
        }
        let r2 = r;
        while (r2 + 1 < ny && sol(k, r2 + 1) && !sol(k + dk, r2 + 1)) r2++;
        const y0 = r * T;
        const y1 = (r2 + 1) * T;
        for (let y = y0; y < y1; y += l1 - l0) poser(sx, l0, l, Math.min(l1 - l0, y1 - y), k * T + dx, y);
        r = r2 + 1;
      }
    }
  }
  // Rebords du bas (sol avec un mur au sud)
  for (let r = 0; r < ny; r++)
    for (const [a, b] of bouts(r, 1)) rangee(b0, b1 - b0, (r + 1) * T, a * T, (b + 1) * T, !sol(a - 1, r), !sol(b + 1, r));
  // Faces de mur (sol avec un mur au nord), par-dessus le reste
  for (let r = 0; r < ny; r++)
    for (const [a, b] of bouts(r, -1)) {
      let y = r * T - haut;
      for (const [sa, sb] of M.bandes) {
        rangee(sa, sb - sa, y, a * T, (b + 1) * T, !sol(a - 1, r), !sol(b + 1, r));
        y += sb - sa;
      }
    }
  if (details) {
    // les faces de mur (sol avec un mur au nord) : où les vieillir
    const faces = [];
    for (let r = 0; r < ny; r++) for (const [a, b] of bouts(r, -1)) faces.push({ x0: X(a * T), x1: X((b + 1) * T), y0: Y(r * T) - haut, haut, bord: r === 0 });
    habillerDePierre(cfg, g, c.width, c.height, faces, details.graine);
    detaillerMurs(cfg.murs.details, g, c.width, c.height, faces, details.portes, details.graine, X);
  }
  if (cfg.trait) tracerMurs(cfg.trait, g, c.width, c.height, masque, T, X, Y, sol);
  return { toile: c, x: -cg, y: -haut };
}

// La direction assumée (CONFIG.trait) : un contour noir épais autour des
// murs (`contour` : épaisseur, couleur), puis leur ombre portée sur le sol,
// franche et tramée (`ombre` : le pied de chaque bloc de mur balayé de
// [dx, dy] px, un damier de deux opacités), sous les murs.
function tracerMurs(Tr, g, L, H, masque, T, X, Y, sol) {
  const { nx, ny } = masque;
  if (Tr.contour?.epaisseur > 0) {
    const im = g.getImageData(0, 0, L, H);
    const d = im.data;
    let plein = new Uint8Array(L * H);
    for (let i = 0; i < L * H; i++) plein[i] = d[i * 4 + 3] > 200 ? 1 : 0;
    const coul = [1, 3, 5].map((k) => parseInt(Tr.contour.couleur.slice(k, k + 2), 16));
    for (let n = 0; n < Tr.contour.epaisseur; n++) {
      const suite = plein.slice();
      for (let y = 0; y < H; y++)
        for (let x = 0; x < L; x++) {
          const i = y * L + x;
          if (plein[i]) continue;
          if ((x > 0 && plein[i - 1]) || (x < L - 1 && plein[i + 1]) || (y > 0 && plein[i - L]) || (y < H - 1 && plein[i + L])) {
            suite[i] = 1;
            d[i * 4] = coul[0];
            d[i * 4 + 1] = coul[1];
            d[i * 4 + 2] = coul[2];
            d[i * 4 + 3] = 255;
          }
        }
      plein = suite;
    }
    g.putImageData(im, 0, 0);
  }
  const O = Tr.ombre;
  if (!O) return;
  const [dx, dy] = O.balayage;
  const s = document.createElement('canvas');
  s.width = L;
  s.height = H;
  const gs = s.getContext('2d');
  gs.fillStyle = '#000';
  // le pied de chaque bloc de mur, balayé dans le sens de la lumière
  gs.beginPath();
  for (let r = -1; r <= ny; r++)
    for (let k = -1; k <= nx; k++) {
      if (sol(k, r)) continue;
      const x0 = X(k * T);
      const y0 = Y(r * T);
      const x1 = x0 + T;
      const y1 = y0 + T;
      gs.moveTo(x0, y0);
      gs.lineTo(x1, y0);
      gs.lineTo(x1 + dx, y0 + dy);
      gs.lineTo(x1 + dx, y1 + dy);
      gs.lineTo(x0 + dx, y1 + dy);
      gs.lineTo(x0, y1);
      gs.closePath();
    }
  gs.fill();
  // seulement sur le sol
  gs.globalCompositeOperation = 'destination-in';
  gs.beginPath();
  for (let r = 0; r < ny; r++) for (let k = 0; k < nx; k++) if (sol(k, r)) gs.rect(X(k * T), Y(r * T), T, T);
  gs.fill();
  // le damier : deux opacités en quinconce
  const motif = document.createElement('canvas');
  motif.width = motif.height = 2;
  const gm = motif.getContext('2d');
  gm.fillStyle = O.couleur;
  gm.globalAlpha = O.clair;
  gm.fillRect(0, 0, 2, 2);
  gm.globalAlpha = 1;
  gm.clearRect(0, 0, 1, 1);
  gm.clearRect(1, 1, 1, 1);
  gm.globalAlpha = O.fonce;
  gm.fillRect(0, 0, 1, 1);
  gm.fillRect(1, 1, 1, 1);
  gs.globalCompositeOperation = 'source-in';
  gs.fillStyle = gs.createPattern(motif, 'repeat');
  gs.fillRect(0, 0, L, H);
  g.save();
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(s, 0, 0);
  g.restore();
}

// La ruine : les murs dans la même pierre que les dalles du sol (rendu/
// dalles.js, mêmes tons, grain, joints et mousse) — des briques de 8 px de
// haut sur la face (plus sombres vers le bas), de grandes dalles sur le
// dessus des murs (côtés, rebord du bas, haut des faces). On garde du
// gabarit la corniche, l'herbe au pied, l'ombre sur le sol et l'intérieur
// des blocs. CONFIG.murs.pierre.
function habillerDePierre(cfg, g, L, H, faces, graine) {
  const P = cfg.murs.pierre;
  const D = cfg.sol.dalles;
  const briques = creerDalles({ ...D, ...P.briques, origine: 0 }, L, H, graine).getContext('2d').getImageData(0, 0, L, H).data;
  const dessus = creerDalles({ ...D, ...P.dessus, origine: 0 }, L, H, { x: graine.x + 17, y: graine.y - 5 }).getContext('2d').getImageData(0, 0, L, H).data;
  const im = g.getImageData(0, 0, L, H);
  const px = im.data;
  const fond = [1, 3, 5].map((i) => parseInt(cfg.ecran.fond.slice(i, i + 2), 16));
  // ce que chaque rangée de pixels est : 1 dessus, 2 corniche, 3 face (v : rangée dans la face)
  const zone = new Uint8Array(L * H);
  const rang = new Float32Array(L * H);
  for (const f of faces) {
    for (let y = f.y0; y < f.y0 + f.haut && y < H; y++) {
      const dy = y - f.y0;
      const z = dy < 16 ? 1 : dy < 24 ? 2 : 3;
      for (let x = f.x0; x < f.x1; x++) {
        zone[y * L + x] = z;
        rang[y * L + x] = (dy - 24) / (f.haut - 24);
      }
    }
  }
  for (let k = 0; k < L * H; k++) {
    const o = k * 4;
    if (px[o + 3] < 255) continue; // (l'ombre des murs sur le sol, le vide)
    const r = px[o];
    const v = px[o + 1];
    const b = px[o + 2];
    if (r === fond[0] && v === fond[1] && b === fond[2]) continue; // (intérieur d'un bloc)
    if (v > r + 6) continue; // (l'herbe et la mousse du gabarit)
    const z = zone[k];
    if (z === 2) continue;
    const src = z === 3 ? briques : dessus;
    if (!src[o + 3]) continue;
    const f = z === 3 ? P.face[0] + (P.face[1] - P.face[0]) * rang[k] : P.clarteDessus;
    px[o] = Math.min(255, src[o] * f);
    px[o + 1] = Math.min(255, src[o + 1] * f);
    px[o + 2] = Math.min(255, src[o + 2] * f);
  }
  g.putImageData(im, 0, 0);
}

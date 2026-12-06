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
    detaillerMurs(cfg.murs.details, g, c.width, c.height, faces, details.portes, details.graine, X);
  }
  return { toile: c, x: -cg, y: -haut };
}

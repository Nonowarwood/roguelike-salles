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
import { hacher } from './sol.js';

// Brèches des murs du haut et de gauche (CONFIG.murs.breches) : là où la
// ruine s'est effondrée, le soleil entre (les rayons de rendu/lumiere.js
// partent de là). [{ cote: 'haut' | 'gauche', a, b, phase }] : a, b en px le
// long du mur, depuis le coin haut-gauche du sol. Fixées par la graine de la
// salle (la même chez tous les joueurs d'une partie en ligne), jamais devant
// une porte.
export function choisirBreches(cfg, masque, portes, graine) {
  const B = cfg.murs.breches;
  const T = cfg.salle.tuile;
  const { nx, ny } = masque;
  const sol = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && masque.sol[r * nx + c] >= 1;
  const g = (graine.x * 7919 + graine.y * 104729) | 0;
  const res = [];
  const libre = (cote, a, b) => !(portes ?? []).some((p) => p.cote === cote && b > p.pos - B.porte && a < p.pos + B.porte);
  const longer = (cote, sel, L, ok) => {
    let x = B.marge + hacher(g, 1, sel) * B.ecart * 0.6;
    for (let i = 0; x < L - B.marge; i++) {
      const w = B.largeur[0] + hacher(g, i, sel + 1) * (B.largeur[1] - B.largeur[0]);
      const a = Math.round(x);
      const b = Math.round(x + w);
      if (b < L - B.marge && hacher(g, i, sel + 2) < B.part && libre(cote, a, b) && ok(a) && ok(b)) res.push({ cote, a, b, phase: hacher(g, i, sel + 3), prof: B.profondeur[0] + hacher(g, i, sel + 4) * (B.profondeur[1] - B.profondeur[0]) });
      x += w + B.ecart * (0.5 + hacher(g, i, sel + 5));
    }
  };
  longer('haut', 10, nx * T, (x) => sol(Math.floor(x / T), 0));
  longer('gauche', 20, ny * T, (y) => sol(0, Math.floor(y / T)));
  return res.slice(0, 16);
}

export function construireMurs(cfg, gabarit, masque, breches = []) {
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
  const lumiere = breches.length ? ouvrirBreches(cfg, g, c.width, c.height, breches, X, Y, haut, cg) : null;
  return { toile: c, x: -cg, y: -haut, lumiere };
}

// Les brèches dans la toile des murs : une entaille déchiquetée depuis le
// haut du mur (rangées de briques arrachées), bords assombris ; le trou est
// rendu transparent et noté dans une seconde toile (`lumiere`, blanche :
// dessin.js la teinte de la couleur des rayons de l'étage). Au pied, sur le
// sol, quelques gravats tombés du mur.
function ouvrirBreches(cfg, g, L, Hc, breches, X, Y, haut, cg) {
  const B = cfg.murs.breches;
  const im = g.getImageData(0, 0, L, Hc);
  const px = im.data;
  const lum = document.createElement('canvas');
  lum.width = L;
  lum.height = Hc;
  const gl = lum.getContext('2d');
  const li = gl.createImageData(L, Hc);
  const lp = li.data;
  const trou = new Uint8Array(L * Hc);
  const dehorsC = [1, 3, 5].map((i) => parseInt(B.dehors.slice(i, i + 2), 16));
  const percer = (x, y, a) => {
    if (x < 0 || y < 0 || x >= L || y >= Hc) return;
    const k = y * L + x;
    trou[k] = 1;
    // (le dehors : opaque, sinon le shader y verrait le vide et sa lisière)
    px[k * 4] = dehorsC[0];
    px[k * 4 + 1] = dehorsC[1];
    px[k * 4 + 2] = dehorsC[2];
    px[k * 4 + 3] = 255;
    lp[k * 4] = lp[k * 4 + 1] = lp[k * 4 + 2] = 255;
    lp[k * 4 + 3] = Math.round(255 * a);
  };
  breches.forEach((Br, n) => {
    const w = Br.b - Br.a;
    if (Br.cote === 'haut') {
      // de haut en bas : un pan effondré, large presque jusqu'en bas puis
      // qui se referme ; bords en marches de briques (pas de `brique` px)
      const dep = Math.round(haut * Br.prof);
      const mid = Math.round(X(Br.a + w / 2));
      const pas = B.brique;
      for (let y = 0; y < dep; y++) {
        const u = y / dep;
        const marche = Math.floor(y / pas[1]);
        const base = (w / 2 + 1) * (1 - Math.pow(u, 6)) + B.evasement * (w / 2 + 3) * Math.pow(1 - u, 1.3);
        const dg = Math.round((base + (hacher(n, marche, 3) - 0.5) * pas[0]) / (pas[0] / 2)) * (pas[0] / 2);
        const dd = Math.round((base + (hacher(n, marche, 4) - 0.5) * pas[0]) / (pas[0] / 2)) * (pas[0] / 2);
        // (le dehors, sombre, en haut ; le jour qui entre, en bas)
        for (let x = mid - dg; x < mid + dd; x++) percer(x, y, B.lueur[0] + (B.lueur[1] - B.lueur[0]) * Math.pow(u, 1.4));
      }
    } else {
      // le côté de gauche : une coupure franche dans le montant, bouts irréguliers
      for (let x = 0; x < cg; x++) {
        const y0 = Math.round(Y(Br.a)) + Math.round((hacher(n, x >> 2, 5) - 0.5) * 6);
        const y1 = Math.round(Y(Br.b)) + Math.round((hacher(n, x >> 2, 6) - 0.5) * 6);
        for (let y = y0; y < y1; y++) percer(x, y, B.lueur[0] + (B.lueur[1] - B.lueur[0]) * (x / cg));
      }
    }
  });
  // L'épaisseur du mur : sous chaque colonne du trou, le dessus de ce qui
  // reste du mur (une corniche claire de `corniche` px, arête vive en haut,
  // ombre en dessous)
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [cC, cV, cO] = [hx(B.cornicheTons[0]), hx(B.cornicheTons[1]), hx(B.cornicheTons[2])];
  const peindre = (x, y, c) => {
    const k = y * L + x;
    if (y >= Hc || trou[k] || !px[k * 4 + 3]) return;
    px[k * 4] = c[0];
    px[k * 4 + 1] = c[1];
    px[k * 4 + 2] = c[2];
  };
  for (let x = 0; x < L; x++) {
    for (let y = Hc - 2; y >= 0; y--) {
      if (!trou[y * L + x] || trou[(y + 1) * L + x] || x < cg) continue;
      for (let e = 1; e <= B.corniche; e++) peindre(x, y + e, e === 1 ? cV : cC);
      peindre(x, y + B.corniche + 1, cO);
      break;
    }
  }
  // Bords cassés : les pixels de mur qui touchent un trou, assombris
  for (let y = 0; y < Hc; y++) {
    for (let x = 0; x < L; x++) {
      const k = y * L + x;
      if (trou[k] || !px[k * 4 + 3]) continue;
      const voisin = (x > 0 && trou[k - 1]) || (x < L - 1 && trou[k + 1]) || (y > 0 && trou[k - L]) || (y < Hc - 1 && trou[k + L]);
      if (!voisin) continue;
      const f = y > 0 && trou[k - L] ? 0.55 : 0.7;
      px[k * 4] *= f;
      px[k * 4 + 1] *= f;
      px[k * 4 + 2] *= f;
    }
  }
  g.putImageData(im, 0, 0);
  gl.putImageData(li, 0, 0);
  // Gravats au pied de chaque brèche
  const tons = B.gravats.tons;
  breches.forEach((Br, n) => {
    const nb = B.gravats.nombre + Math.floor((Br.b - Br.a) / 6);
    for (let i = 0; i < nb; i++) {
      const le = 2 + Math.floor(hacher(n, i, 11) * 3);
      const he = 2 + Math.floor(hacher(n, i, 12) * 2);
      const long = Br.a - 4 + hacher(n, i, 13) * (Br.b - Br.a + 8);
      const prof = 1 + Math.pow(hacher(n, i, 14), 1.5) * B.gravats.portee;
      const x = Math.round(X(Br.cote === 'haut' ? long : prof));
      const y = Math.round(Y(Br.cote === 'haut' ? prof : long));
      g.fillStyle = 'rgba(20,12,18,0.45)';
      g.fillRect(x + 1, y + 1, le, he);
      g.fillStyle = tons[Math.floor(hacher(n, i, 15) * tons.length)];
      g.fillRect(x, y, le, he);
      g.fillStyle = 'rgba(255,248,220,0.35)';
      g.fillRect(x, y, le, 1);
    }
  });
  return lum;
}

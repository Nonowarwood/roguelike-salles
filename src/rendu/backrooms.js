// Les Backrooms (étage secret, F2 › HÉROS › BACKROOMS pour l'instant) : tout
// est peint ici, sans image :
// - les murs : un gabarit de la même forme que celui des murs de la ruine
//   (CONFIG.murs : bandes, côtés, rebord), pour rendu/murs.js — le dessus
//   des murs beige jaunâtre, la face en moquette murale moutarde (grain,
//   côtes, marbrure), auréoles d'humidité, plinthe de carreaux de terre cuite ;
// - le sol : des carreaux de moquette moutarde de 64 px qui se raccordent
//   sans couture (grain, trame), propres, usés, sales, tachés d'une auréole
//   ou d'une flaque humide — au format des dalles de rendu/bureau.js.
// Les néons du plafond : des lumières posées en grille (rendu/dessin.js).
// Réglages : CONFIG.backrooms.

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mel = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const fois = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function hacher(a, b, c = 0) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function toile(l, h, peindre) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  const g = c.getContext('2d');
  const im = g.createImageData(l, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const p = peindre(x, y);
      if (!p) continue;
      const o = (y * l + x) * 4;
      im.data[o] = p[0];
      im.data[o + 1] = p[1];
      im.data[o + 2] = p[2];
      im.data[o + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return c;
}

export function creerDecorBackrooms(cfg) {
  const B = cfg.backrooms;
  const M = cfg.murs;
  const [cg, cd] = M.cotes;
  const [i0, i1] = M.interieur;
  const periode = i1 - i0;
  const L = cg + periode + cd;
  const H = M.bas[1];
  const [[, b0], [b1a, b1b], [b2a, b2b]] = M.bandes;
  const face = b1b - b1a + (b2b - b2a); // hauteur visible de la face
  const P = {
    dessus: hex(B.murs.dessus),
    papier: hex(B.murs.papier),
    fibre: hex(B.murs.fibre),
    clair: hex(B.murs.clair),
    aureole: hex(B.murs.aureole),
    carreau: hex(B.murs.carreau),
    joint: hex(B.murs.joint),
    ombre: hex(B.murs.ombre),
  };

  // Le dessus d'un mur, vu d'en haut : un aplat beige à peine granuleux,
  // une arête plus claire côté salle (`bord` : distance à elle)
  const dessus = (x, y) => {
    const k = 0.97 + 0.06 * hacher(x, y, 1);
    return fois(P.dessus, k);
  };
  // Auréoles d'humidité sur le papier peint (loin des bords du motif, qui se répète)
  const aureoles = [];
  for (let k = 0; k < B.murs.aureoles; k++) aureoles.push({ x: 20 + hacher(k, 1, 7) * (periode - 40), l: 6 + hacher(k, 2, 7) * 16, h: 10 + hacher(k, 3, 7) * (face - 20) });
  // Marbrure de la moquette murale : un bruit doux qui se répète sur la
  // largeur du motif (pas de couture d'un module à l'autre)
  const ME = 20;
  const MN = Math.max(1, Math.round(periode / ME));
  const lisseM = (t) => t * t * (3 - 2 * t);
  const marbre = (xp, v) => {
    const fx = xp / (periode / MN);
    const xi = Math.floor(fx);
    const yi = Math.floor(v / 12);
    const u = lisseM(fx - xi);
    const w = lisseM(v / 12 - yi);
    const q = (i, j) => hacher(((i % MN) + MN) % MN, j, 31);
    const a = q(xi, yi);
    const b = q(xi + 1, yi);
    return a + (b - a) * u + (q(xi, yi + 1) - a) * w + (a - b - q(xi, yi + 1) + q(xi + 1, yi + 1)) * u * w;
  };
  // La face : v = rangée depuis le haut de la face visible, xp = colonne dans
  // le motif. Une moquette murale moutarde (grain serré, fines côtes
  // verticales, marbrure, fibres sombres et claires), une plinthe de
  // carreaux de terre cuite en bas.
  const papier = (xp, v) => {
    const bas = face - B.murs.hautPlinthe;
    if (v < 2) return fois(P.ombre, v === 0 ? 0.8 : 1);
    if (v >= bas) {
      const lc = B.murs.largeurCarreau;
      const joint = xp % lc === 0;
      if (v === bas) return fois(P.joint, 0.8); // le joint sous la moquette
      if (joint || v === face - 1) return P.joint;
      if (v === bas + 1) return mel(P.carreau, [255, 230, 205], 0.35); // l'arête vernie qui accroche la lumière
      if (xp % lc === 1) return mel(P.carreau, [255, 230, 205], 0.15);
      // un carreau un peu plus clair ou plus sombre que l'autre, reflet en biais
      const k = Math.floor(xp / lc);
      let c = fois(P.carreau, 0.9 + 0.16 * hacher(k, 5, 6) + 0.03 * hacher(xp, v, 2));
      if ((xp % lc) - (v - bas) * 2 === 6) c = mel(c, [255, 230, 205], 0.12);
      return c;
    }
    let c = mel(P.papier, P.fibre, 0.32 * marbre(xp, v));
    // côtes verticales, grain
    if (xp % 2 === 0) c = fois(c, 0.97);
    const g = hacher(xp, v, 3);
    if (g < 0.09) c = mel(c, P.fibre, 0.45);
    else if (g > 0.95) c = mel(c, P.clair, 0.5);
    // la moquette qui s'assombrit vers le bas (la crasse, l'humidité)
    c = fois(c, 0.98 + 0.04 * hacher(xp, v, 8) - 0.07 * Math.pow(v / bas, 2));
    for (const A of aureoles) {
      const dx = Math.abs(xp - A.x) / A.l;
      const t = (bas - v) / A.h; // les auréoles montent depuis la plinthe
      if (dx < 1 && t > 0 && t < 1) {
        const f = (1 - dx * dx) * (1 - t * t);
        const bord = f < 0.12 ? 0.5 : 0.25; // (le liseré plus sombre de l'auréole)
        if (f > 0.04 + 0.05 * hacher(xp, v, 4)) c = mel(c, P.aureole, bord * Math.min(1, f * 3));
      }
    }
    return c;
  };
  const murs = toile(L, H, (x, y) => {
    const cote = x < cg || x >= L - cd;
    if (y < b0 || y >= M.bas[0] || cote) return dessus(x, y);
    // bandes de la face (celles qu'on ne voit pas : peintes quand même)
    const v = y < b1b ? Math.max(0, y - b1a) : y < b2a ? b1b - b1a : b1b - b1a + (y - b2a);
    return papier((x - i0 + periode) % periode, Math.min(face - 1, v));
  });

  // Moquette : carreaux de `taille` px qui se raccordent (rien de large
  // échelle sauf dans le carreau, en fondu avant ses bords)
  const S = B.sol;
  const T = S.taille;
  const base = hex(S.moquette);
  const sombre = hex(S.tache);
  // (même teinte pour tous les carreaux : seules les taches les distinguent)
  const lisse = (t) => t * t * (3 - 2 * t);
  const bruitC = (x, y, e, sel) => {
    const xi = Math.floor(x / e);
    const yi = Math.floor(y / e);
    const u = lisse(x / e - xi);
    const v = lisse(y / e - yi);
    const a = hacher(xi, yi, sel);
    const b = hacher(xi + 1, yi, sel);
    const c = hacher(xi, yi + 1, sel);
    const d = hacher(xi + 1, yi + 1, sel);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const tapis = (sorte, sel) =>
    toile(T, T, (x, y) => {
      let c = fois(base, 0.95 + 0.08 * hacher(x, y, sel) + ((x + y) % 2 ? 0.012 : -0.012) + (y % 3 === 0 ? -0.015 : 0));
      if (sorte === 'dirty' && hacher(x, y, sel + 1) < 0.025) c = mel(c, sombre, 0.35);
      if (sorte === 'worn' && hacher(x, y, sel + 2) < 0.04) c = fois(c, 1.06);
      if (sorte === 'stained' || sorte === 'cracked') {
        // une auréole (liseré plus sombre) ou une flaque humide (sombre au
        // milieu), bord irrégulier (bruit), toujours loin des bords du carreau
        const cx = T / 2 + (hacher(1, 2, sel) - 0.5) * 8;
        const cy = T / 2 + (hacher(3, 4, sel) - 0.5) * 8;
        const r = (sorte === 'stained' ? 15 : 20) * (0.75 + 0.5 * bruitC(x, y, 7, sel + 5));
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) c = mel(c, sombre, sorte === 'stained' ? (d > 0.86 ? 0.4 : 0.12 + 0.08 * bruitC(x, y, 4, sel)) : 0.42 * (1 - d * d) * (0.7 + 0.3 * bruitC(x, y, 3, sel + 9)));
      }
      return c;
    });
  const dalles = { taille: T, clean: tapis('clean', 11), worn: tapis('worn', 12), dirty: tapis('dirty', 13), stained: tapis('stained', 14), cracked: tapis('cracked', 15) };
  return { murs, dalles };
}

// Les néons du plafond : une grille de lumières sur la salle ; quelques-uns
// grésillent (s'éteignent par à-coups). ajouter(x, y, rayon, couleur, force)
export function neonsBackrooms(cfg, m, ajouter) {
  const N = cfg.backrooms.neons;
  const W = m.salle.W;
  const H = m.salle.H;
  const nx = Math.max(1, Math.round(W / N.ecart[0]));
  const ny = Math.max(1, Math.round(H / N.ecart[1]));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = ((i + 0.5) * W) / nx;
      const y = ((j + 0.5) * H) / ny;
      const h = hacher(i, j, 77 + ((W * 7 + H) | 0));
      if (h < N.eteints) continue;
      let f = N.force;
      if (h > 1 - N.gresillent) {
        const t = m.temps * 9 + h * 50;
        const coupe = Math.sin(t) + Math.sin(t * 2.7) + Math.sin(t * 0.43) > 1.6;
        f *= coupe ? 0.15 : 1;
      }
      ajouter(x, y, N.rayon, N.couleur, f);
    }
}

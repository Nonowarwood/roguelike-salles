// Le casino (direction stylisée, F2 › HÉROS › CASINO) : des aplats, de
// grandes formes, peu de détails ; la lisibilité d'abord. Réglages : CONFIG.casino.
// - le sol : un tapis d'arlequin, de grands losanges de deux tons ; dans un
//   losange sombre sur deux ou presque, une figure de carte (pique, cœur,
//   trèfle, jeton) tirée du tapis du pack de HungryGator, au hasard ; le
//   double filet orange du pack le long des murs ; un reflet qui balaie
//   lentement le tapis en diagonale (dessinerHerbe, à chaque image) ;
// - les murs : un gabarit de la même forme que celui de la ruine (CONFIG.murs,
//   pour rendu/murs.js) : le dessus uni et sombre, une arête claire côté
//   salle ; la face : corniche dorée, papier peint violet à croisillons,
//   cimaise dorée, lambris de bois à panneaux ; des appliques allumées ;
// - la lumière : une salle tamisée, des nappes chaudes sous les lustres et
//   autour des appliques (lumieresCasino) ;
// - le tapis vert, puis le rouge à l'étage suivant (CONFIG.casino.tapis).

import { dehors } from '../jeu/forme.js';
import { hacher } from './sol.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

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

export function creerDecorCasino(cfg, planche) {
  const C = cfg.casino;
  const M = cfg.murs;
  const [cg, cd] = M.cotes;
  const [i0, i1] = M.interieur;
  const periode = i1 - i0;
  const L = cg + periode + cd;
  const H = M.bas[1];
  const [[, b0], [b1a, b1b], [b2a, b2b]] = M.bandes;
  const face = b1b - b1a + (b2b - b2a);
  const Mu = Object.fromEntries(Object.entries(C.murs).map(([k, v]) => [k, Array.isArray(v) ? v.map((e) => (typeof e === 'string' ? hex(e) : e)) : typeof v === 'string' ? hex(v) : v]));

  // Le dessus : uni, une arête claire le long de la salle (le bas de la bande
  // du haut, le haut du rebord du bas, le bord intérieur des côtés)
  const dessus = (x, y) => (y === b0 - 1 || y === M.bas[0] || x === cg - 1 || x === L - cd ? Mu.arete : Mu.dessus);
  // La face, de haut en bas : corniche dorée, papier peint à croisillons
  // (de petits losanges, un point doré à chaque croisement), cimaise dorée,
  // lambris de bois sombre à panneaux, plinthe. v = rangée depuis le haut
  // (0 → face - 1), xp = colonne dans le motif (il se répète tous les 160 px)
  const Z = Mu.zones; // [fin de la corniche, fin du papier, fin de la cimaise, fin du lambris]
  const papier = (xp, v) => {
    if (v < Z[0]) return Mu.corniche[Math.min(v, Mu.corniche.length - 1)];
    if (v < Z[1]) {
      const w = v - Z[0];
      const k = Mu.croisillon;
      const a = ((xp + w) % k + k) % k;
      const b = ((xp - w) % k + k) % k;
      if (a === 0 && b === 0) return Mu.point;
      let c = a === 0 || b === 0 ? Mu.trame : Mu.papier;
      if (w >= Z[1] - Z[0] - 2) c = Mu.ombrePapier; // (l'ombre sous la cimaise)
      return c;
    }
    if (v < Z[2]) return Mu.cimaise[Math.min(v - Z[1], Mu.cimaise.length - 1)];
    if (v < Z[3]) {
      // panneaux de 32 px : un cadre clair en relief (haut et gauche), sombre (bas et droite)
      const u = xp % 32;
      const w = v - Z[2];
      const h = Z[3] - Z[2];
      if (u < 3 || u > 28 || w < 2 || w > h - 3) return Mu.bois;
      if (u === 3 || w === 2) return Mu.boisClair;
      if (u === 28 || w === h - 3) return Mu.boisSombre;
      return Mu.panneau;
    }
    return v === Z[3] ? Mu.plintheHaut : Mu.plinthe;
  };
  const murs = toile(L, H, (x, y) => {
    const cote = x < cg || x >= L - cd;
    if (y < b0 || y >= M.bas[0] || cote) return dessus(x, y);
    const v = y < b1b ? Math.max(0, y - b1a) : y < b2a ? b1b - b1a : b1b - b1a + (y - b2a);
    return papier((x - i0 + periode) % periode, Math.min(face - 1, v));
  });

  // Les appliques : une petite lampe dorée tous les `ecart` px sur les faces
  // des murs (loin des portes), peinte sur la toile des murs ; leur liste
  // (coordonnées du sol) sert aux lumières (lumieresCasino)
  const A = C.appliques;
  const lampe = toile(A.dessin[0].length, A.dessin.length, (x, y) => {
    const k = A.dessin[y][x];
    return k === '.' ? null : hex(A.tons[k]);
  });
  function poserAppliques(m, masque, T, portes) {
    const g = m.toile.getContext('2d');
    const { nx, ny } = masque;
    const solEn = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && masque.sol[j * nx + i] >= 1;
    const liste = [];
    for (let r = 0; r < ny; r++) {
      let a = -1;
      for (let k = 0; k <= nx; k++) {
        const ok = k < nx && solEn(k, r) && !solEn(k, r - 1);
        if (ok && a < 0) a = k;
        if (!ok && a >= 0) {
          const x0 = a * T;
          const x1 = k * T;
          const n = Math.max(1, Math.floor((x1 - x0) / A.ecart));
          for (let i = 0; i < n; i++) {
            const x = Math.round(x0 + ((i + 0.5) * (x1 - x0)) / n);
            const y = r * T - face + A.hauteur;
            if ((portes ?? []).some((p) => p.cote === 'haut' && r === 0 && Math.abs(p.pos - x) < A.loinDesPortes)) continue;
            g.drawImage(lampe, x - m.x - Math.floor(lampe.width / 2), y - m.y);
            liste.push({ x, y: y + 3 });
          }
          a = -1;
        }
      }
    }
    m.appliques = liste;
  }

  // Les figures du tapis du pack : 4 cases de 16 px du carreau (trèfle,
  // cœur, pique, jeton) ; chaque pixel : 0 vide, 1 trait, 2 plein
  // (le même carreau pour les deux tapis : on ne garde que la forme)
  const [tx, ty] = C.sols.vert.carreau;
  const pc = document.createElement('canvas');
  pc.width = pc.height = 32;
  const pg = pc.getContext('2d', { willReadFrequently: true });
  pg.drawImage(planche, tx, ty, 32, 32, 0, 0, 32, 32);
  const pd = pg.getImageData(0, 0, 32, 32).data;
  const lum = (o) => pd[o] * 0.3 + pd[o + 1] * 0.55 + pd[o + 2] * 0.15;
  const fondPack = lum(0);
  const figures = [[0, 0], [16, 0], [0, 16], [16, 16]].map(([fx, fy]) => {
    const f = new Uint8Array(256);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const o = ((fy + y) * 32 + fx + x) * 4;
        const l = lum(o);
        f[y * 16 + x] = Math.abs(l - fondPack) < 4 ? 0 : l < fondPack ? 1 : 2;
      }
    return f;
  });

  // Le sol d'une salle : { fond, dessinerHerbe (le reflet), prairie: null }
  // comme rendu/bureau.js
  function sol(masque, graine, T) {
    const { nx, ny } = masque;
    const W = nx * T;
    const Hh = ny * T;
    const s = C.losange;
    const sel = (graine.x * 31 + graine.y * 17) | 0;
    // le tapis : celui de CONFIG.casino.tapis, ou l'un puis l'autre d'un étage à l'autre
    const noms = Object.keys(C.sols);
    const S = C.sols[C.tapis === 'alterne' ? noms[((masque.numero ?? 1) - 1) % noms.length] : C.tapis];
    const Ct = Object.fromEntries(Object.entries(S).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, hex(v)]));
    const solEn = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && masque.sol[j * nx + i] >= 1;
    // distance (px) au mur le plus proche, près des murs (sinon : loin)
    const distMur = (x, y) => {
      const i = Math.floor(x / T);
      const j = Math.floor(y / T);
      let d = 1e9;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (solEn(i + di, j + dj)) continue;
          const a = i + di;
          const b = j + dj;
          const dx = Math.max(a * T - x - 1, x - (a + 1) * T, 0);
          const dy = Math.max(b * T - y - 1, y - (b + 1) * T, 0);
          d = Math.min(d, Math.max(dx, dy));
        }
      return d;
    };
    // un pixel du tapis, éclairé ou non (`vif` : la toile du reflet)
    const pixel = (x, y, vif) => {
      const d = distMur(x, y);
      const m = C.marge;
      if (d === m || d === m + 2) return vif ? Ct.filetVif : Ct.filet;
      if (d < m + 4) return vif ? Ct.clairVif : Ct.clair;
      const a = Math.floor((x + y) / s);
      const b = Math.floor((x - y) / s);
      if (((a + b) & 1) === 0) return vif ? Ct.clairVif : Ct.clair;
      // losange sombre : sa figure, au centre (ou rien)
      const h = hacher(a, b, sel);
      if (h < C.vides) return Ct.sombre;
      const cx = ((a + b + 1) * s) / 2;
      const cy = ((a - b) * s) / 2;
      const fx = Math.floor(x - cx + 8);
      const fy = Math.floor(y - cy + 8);
      if (fx < 0 || fy < 0 || fx >= 16 || fy >= 16) return Ct.sombre;
      const p = figures[Math.floor(hacher(a, b, sel + 1) * 4)][fy * 16 + fx];
      return p === 0 ? Ct.sombre : p === 1 ? Ct.trait : vif ? Ct.figureVif : Ct.figure;
    };
    const horsSalle = dehors(masque);
    const peindre = (vif) =>
      toile(W, Hh, (x, y) => {
        const k = Math.floor(y / T) * nx + Math.floor(x / T);
        if (masque.sol[k] >= 1) return pixel(x, y, vif);
        return horsSalle[k] ? null : hex(cfg.ecran.fond); // (bloc de mur à l'intérieur)
      });
    const fond = peindre(false);
    const vif = peindre(true);
    // Le reflet : des bandes en diagonale (x + y constant) qui avancent,
    // en trois paliers d'intensité
    const R = C.reflet;
    function dessinerHerbe(ctx, ox, oy, t) {
      const p = (t * R.vitesse) % R.periode;
      ctx.save();
      for (const [demi, a] of R.paliers) {
        ctx.beginPath();
        for (let c = p - R.periode; c < W + Hh + R.periode; c += R.periode) {
          const c1 = c - demi;
          const c2 = c + demi;
          ctx.moveTo(ox + c1, oy);
          ctx.lineTo(ox + c2, oy);
          ctx.lineTo(ox + c2 - Hh, oy + Hh);
          ctx.lineTo(ox + c1 - Hh, oy + Hh);
          ctx.closePath();
        }
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = a;
        ctx.drawImage(vif, ox, oy);
        ctx.restore();
      }
      ctx.restore();
    }
    return { fond, dessinerHerbe, prairie: null };
  }
  return { murs, dalles: null, sol, poserAppliques };
}

// Les lumières du casino : les appliques des murs (murs.appliques), et de
// grandes nappes chaudes tombées des lustres, en grille sur la salle.
// ajouter(x, y, rayon, couleur, force)
export function lumieresCasino(cfg, m, murs, ajouter) {
  const Lu = cfg.casino.lumieres;
  for (const a of murs?.appliques ?? []) ajouter(a.x, a.y, Lu.applique.rayon, Lu.applique.couleur, Lu.applique.force * (1 + 0.04 * Math.sin(m.temps * 7 + a.x)));
  const W = m.salle.W;
  const H = m.salle.H;
  const nx = Math.max(1, Math.round(W / Lu.lustre.ecart[0]));
  const ny = Math.max(1, Math.round(H / Lu.lustre.ecart[1]));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ajouter(((i + 0.5) * W) / nx, ((j + 0.5) * H) / ny, Lu.lustre.rayon, Lu.lustre.couleur, Lu.lustre.force);
}

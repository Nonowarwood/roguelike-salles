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
//   cimaise dorée, lambris de bois à panneaux ; des halos de lumière dessus ;
// - la lumière : une salle tamisée, des nappes chaudes sous les lustres et
//   autour des appliques (lumieresCasino) ;
// - le tapis vert, puis le rouge à l'étage suivant (CONFIG.casino.tapis) ;
// - le salon (CONFIG.casino.salon) : le dehors d'une salle (coin d'un L…) ;
//   les murs vont autour du rectangle entier (masqueVu), et ce coin est un
//   salon derrière des poteaux et un cordon, avec des tables de jeu.

import { dehors } from '../jeu/forme.js';
import { hacher } from './sol.js';
import { zoneDe, numeroZone } from '../jeu/zones.js';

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

// Une image recadrée au plus juste (sans ses bords transparents)
function recadrer(im) {
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data;
  let [x0, y0, x1, y1] = [im.width, im.height, -1, -1];
  for (let y = 0; y < im.height; y++)
    for (let x = 0; x < im.width; x++)
      if (d[(y * im.width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const r = document.createElement('canvas');
  r.width = x1 - x0 + 1;
  r.height = y1 - y0 + 1;
  r.getContext('2d').drawImage(im, -x0, -y0);
  return r;
}

// L'ombre tramée d'une image (un pixel sur deux de sa silhouette)
function ombreTramee(im, couleur) {
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const D = g.getImageData(0, 0, im.width, im.height);
  const [r, v, b] = hex(couleur);
  for (let y = 0; y < im.height; y++)
    for (let x = 0; x < im.width; x++) {
      const o = (y * im.width + x) * 4;
      const plein = D.data[o + 3] > 0 && (x + y) % 2 === 0;
      D.data[o] = r;
      D.data[o + 1] = v;
      D.data[o + 2] = b;
      D.data[o + 3] = plein ? 255 : 0;
    }
  g.putImageData(D, 0, 0);
  return c;
}

export function creerDecorCasino(cfg, planche, imagesTables = []) {
  const C = cfg.casino;
  const Sa = C.salon;
  const tablesIm = imagesTables.map(recadrer);
  const tablesOmbre = tablesIm.map((im) => ombreTramee(im, cfg.ecran.fond));
  const M = cfg.murs;
  const [cg, cd] = M.cotes;
  const [i0, i1] = M.interieur;
  const periode = i1 - i0;
  const L = cg + periode + cd;
  const H = M.bas[1];
  const [[, b0], [b1a, b1b], [b2a, b2b]] = M.bandes;
  const face = b1b - b1a + (b2b - b2a);
  // Les murs d'une zone (CONFIG.zones : ses couleurs à la place de celles
  // de CONFIG.casino.murs), peints une fois par zone
  const peindreMurs = (Cm) => {
    const Mu = Object.fromEntries(Object.entries(Cm).map(([k, v]) => [k, Array.isArray(v) ? v.map((e) => (typeof e === 'string' ? hex(e) : e)) : typeof v === 'string' ? hex(v) : v]));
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
    return toile(L, H, (x, y) => {
      const cote = x < cg || x >= L - cd;
      if (y < b0 || y >= M.bas[0] || cote) return dessus(x, y);
      const v = y < b1b ? Math.max(0, y - b1a) : y < b2a ? b1b - b1a : b1b - b1a + (y - b2a);
      return papier((x - i0 + periode) % periode, Math.min(face - 1, v));
    });
  };
  const murs = peindreMurs(C.murs);
  const mursZones = new Map();
  function mursDe(masque) {
    const Z = zoneDe(cfg, masque.numero);
    if (!Z?.murs) return murs;
    const k = numeroZone(cfg, masque.numero);
    if (!mursZones.has(k)) mursZones.set(k, peindreMurs({ ...C.murs, ...Z.murs }));
    return mursZones.get(k);
  }

  // Les appliques : une lumière tous les `ecart` px sur les faces des murs
  // (loin des portes), sans lampe dessinée : juste son halo, uni ; leur
  // liste (coordonnées du sol) sert aux lumières (lumieresCasino)
  const A = C.appliques;
  function poserAppliques(m, masque, T, portes) {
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
            liste.push({ x, y });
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

  // Le masque vu par les murs : le dehors y devient du sol (les murs font le
  // tour du rectangle entier ; le dehors est le salon) ; les collisions
  // gardent le vrai masque
  const vus = new WeakMap();
  function masqueVu(masque) {
    if (!Sa?.actif) return masque;
    let v = vus.get(masque);
    if (v) return v;
    const d = dehors(masque);
    v = d.some(Boolean) ? { ...masque, sol: Uint8Array.from(masque.sol, (k, i) => (d[i] ? 1 : k)) } : masque;
    vus.set(masque, v);
    return v;
  }

  // Le salon : son tapis (un treillis prune, un point doré aux croisements)
  const Cs = Sa ? Object.fromEntries(Object.entries(Sa.sol).map(([k, v]) => [k, hex(v)])) : null;
  const pixelSalon = (x, y) => {
    const s2 = Sa.losange;
    const u = (((x + y) % s2) + s2) % s2;
    const w = (((x - y) % s2) + s2) % s2;
    if (u === 0 && w === 0) return Cs.point;
    if (u === 0 || w === 0) return Cs.trait;
    return (Math.floor((x + y) / s2) + Math.floor((x - y) / s2)) & 1 ? Cs.sombre : Cs.clair;
  };
  // Ses tables : en grille dans chaque morceau de dehors, là où elles tiennent
  function placerTables(masque, horsSalle, T, sel) {
    const { nx, ny } = masque;
    const vu = new Uint8Array(nx * ny);
    const liste = [];
    const [ex, ey] = Sa.tables.ecart;
    const mg = Sa.tables.marge;
    for (let i0 = 0; i0 < nx * ny; i0++) {
      if (!horsSalle[i0] || vu[i0]) continue;
      // un morceau de dehors (ses cases, son cadre)
      const cases = new Set();
      const pile = [i0];
      vu[i0] = 1;
      let [c0, r0, c1, r1] = [nx, ny, -1, -1];
      while (pile.length) {
        const i = pile.pop();
        cases.add(i);
        const c = i % nx;
        const r = (i - c) / nx;
        [c0, r0, c1, r1] = [Math.min(c0, c), Math.min(r0, r), Math.max(c1, c), Math.max(r1, r)];
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = c + dc;
          const b = r + dr;
          const j = b * nx + a;
          if (a >= 0 && b >= 0 && a < nx && b < ny && horsSalle[j] && !vu[j]) {
            vu[j] = 1;
            pile.push(j);
          }
        }
      }
      const x0 = c0 * T + mg;
      const y0 = r0 * T + mg;
      const w = (c1 + 1) * T - mg - x0;
      const h = (r1 + 1) * T - mg - y0;
      const n = Math.floor(w / ex);
      const m = Math.floor(h / ey);
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const k = Math.floor(hacher(i + c0, j + r0, sel + 7) * tablesIm.length);
          const im = tablesIm[k];
          const x = Math.round(x0 + ((i + 0.5) * w) / n);
          const y = Math.round(y0 + ((j + 0.5) * h) / m);
          const [a0, b0] = [Math.floor((x - im.width / 2 - 4) / T), Math.floor((y - im.height / 2 - 4) / T)];
          const [a1, b1] = [Math.floor((x + im.width / 2 + 4) / T), Math.floor((y + im.height / 2 + 4) / T)];
          let tient = true;
          for (let b = b0; b <= b1 && tient; b++) for (let a = a0; a <= a1 && tient; a++) tient = a >= 0 && b >= 0 && a < nx && b < ny && cases.has(b * nx + a);
          if (tient) liste.push({ x, y, k });
        }
    }
    return liste;
  }
  // Un poteau doré posé en (x, y) (son pied)
  const P = Sa?.poteaux;
  const or = P ? P.or : null;
  function poteau(g, x, y) {
    const h = P.hauteur;
    g.fillStyle = or[3];
    g.fillRect(x - 2, y - 1, 5, 2);
    g.fillRect(x - 2, y - h - 3, 4, 4);
    g.fillStyle = or[2];
    g.fillRect(x - 1, y - 2, 3, 1);
    g.fillRect(x, y - h, 1, h - 2);
    g.fillStyle = or[1];
    g.fillRect(x - 1, y - h, 1, h - 2);
    g.fillRect(x - 1, y - h - 2, 2, 2);
    g.fillStyle = or[0];
    g.fillRect(x - 1, y - h - 2, 1, 1);
  }
  // Le cordon de velours entre deux poteaux (au haut de leur fût)
  function cordon(g, xa, ya, xb, yb) {
    const h = P.hauteur;
    if (ya === yb) {
      for (let x = xa + 1; x < xb; x++) {
        const u = (x - xa) / (xb - xa);
        const y = ya - h + Math.round(P.affaisse * 4 * u * (1 - u));
        g.fillStyle = P.cordon[1];
        g.fillRect(x, y, 1, 1);
        g.fillStyle = P.cordon[2];
        g.fillRect(x, y + 1, 1, 1);
        if (Math.abs(u - 0.5) < 0.2) {
          g.fillStyle = P.cordon[0];
          g.fillRect(x, y, 1, 1);
        }
      }
    } else {
      g.fillStyle = P.cordon[1];
      g.fillRect(xa - 1, ya - h, 1, yb - ya);
      g.fillStyle = P.cordon[2];
      g.fillRect(xa, ya - h, 1, yb - ya);
    }
  }
  // Les tables, puis la barrière tout le long du bord entre le sol et le salon
  function meublerSalon(g, masque, horsSalle, T, tables) {
    const { nx, ny } = masque;
    for (const t of [...tables].sort((a, b) => a.y - b.y)) {
      const im = tablesIm[t.k];
      const x = Math.round(t.x - im.width / 2);
      const y = Math.round(t.y - im.height / 2);
      g.drawImage(tablesOmbre[t.k], x + 3, y + 4);
      g.drawImage(im, x, y);
    }
    const solEn = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && masque.sol[r * nx + c] >= 1;
    const salonEn = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && horsSalle[r * nx + c] === 1;
    const traits = [];
    // bords horizontaux : le salon au sud (dr = 1) ou au nord (dr = -1) du sol
    for (const dr of [1, -1])
      for (let r = 0; r < ny; r++) {
        let a = -1;
        for (let c = 0; c <= nx; c++) {
          const ok = c < nx && solEn(c, r) && salonEn(c, r + dr);
          if (ok && a < 0) a = c;
          if (!ok && a >= 0) {
            const y = dr > 0 ? (r + 1) * T + 1 : r * T - 1;
            traits.push({ y, xa: a * T + 2, xb: c * T - 2 });
            a = -1;
          }
        }
      }
    // bords verticaux : le salon à l'est ou à l'ouest du sol
    for (const dc of [1, -1])
      for (let c = 0; c < nx; c++) {
        let a = -1;
        for (let r = 0; r <= ny; r++) {
          const ok = r < ny && solEn(c, r) && salonEn(c + dc, r);
          if (ok && a < 0) a = r;
          if (!ok && a >= 0) {
            const x = dc > 0 ? (c + 1) * T + 1 : c * T - 1;
            traits.push({ x, ya: a * T + P.hauteur, yb: r * T });
            a = -1;
          }
        }
      }
    const poses = []; // (un seul poteau là où deux bords se rejoignent)
    for (const t of traits) {
      const long = t.y != null ? t.xb - t.xa : t.yb - t.ya;
      const n = Math.max(1, Math.round(long / P.ecart));
      const pts = [...Array(n + 1).keys()].map((i) => (t.y != null ? [Math.round(t.xa + (i * long) / n), t.y] : [t.x, Math.round(t.ya + (i * long) / n)]));
      for (let i = 0; i < n; i++) cordon(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      for (const p of pts) if (!poses.some((q) => Math.abs(q[0] - p[0]) < 8 && Math.abs(q[1] - p[1]) < 14)) poses.push(p);
    }
    for (const [x, y] of poses.sort((a, b) => a[1] - b[1])) poteau(g, x, y);
  }

  // Le sol d'une salle : { fond, dessinerHerbe (le reflet), prairie: null,
  // tables (du salon) } comme rendu/bureau.js
  function sol(masque, graine, T) {
    const { nx, ny } = masque;
    const W = nx * T;
    const Hh = ny * T;
    const s = C.losange;
    const sel = (graine.x * 31 + graine.y * 17) | 0;
    // le tapis : celui de la zone de l'étage (CONFIG.zones), sinon celui de
    // CONFIG.casino.tapis, ou l'un puis l'autre d'un étage à l'autre
    const noms = ['vert', 'rouge'];
    const S = C.sols[zoneDe(cfg, masque.numero)?.tapis ?? (C.tapis === 'alterne' ? noms[((masque.numero ?? 1) - 1) % noms.length] : C.tapis)];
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
    const salon = !!Sa?.actif && horsSalle.some(Boolean);
    const peindre = (vif) =>
      toile(W, Hh, (x, y) => {
        const k = Math.floor(y / T) * nx + Math.floor(x / T);
        if (masque.sol[k] >= 1) return pixel(x, y, vif);
        if (horsSalle[k]) return salon ? pixelSalon(x, y) : null; // (le salon : sans reflet)
        return hex(cfg.ecran.fond); // (bloc de mur à l'intérieur)
      });
    const fond = peindre(false);
    const vif = peindre(true);
    const tables = salon ? placerTables(masque, horsSalle, T, sel) : [];
    if (salon) for (const c of [fond, vif]) meublerSalon(c.getContext('2d'), masque, horsSalle, T, tables);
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
    return { fond, dessinerHerbe, prairie: null, tables };
  }
  return { murs, mursDe, dalles: null, sol, poserAppliques, masqueVu };
}

// Les lumières du casino : les appliques des murs (murs.appliques), et de
// grandes nappes chaudes tombées des lustres, en grille sur la salle.
// ajouter(x, y, rayon, couleur, force)
export function lumieresCasino(cfg, m, murs, ajouter) {
  const Lu = lumieresZone(cfg, m.salle.masque?.numero ?? m.etage?.numero);
  for (const a of murs?.appliques ?? []) ajouter(a.x, a.y, Lu.applique.rayon, Lu.applique.couleur, Lu.applique.force);
  const W = m.salle.W;
  const H = m.salle.H;
  const nx = Math.max(1, Math.round(W / Lu.lustre.ecart[0]));
  const ny = Math.max(1, Math.round(H / Lu.lustre.ecart[1]));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ajouter(((i + 0.5) * W) / nx, ((j + 0.5) * H) / ny, Lu.lustre.rayon, Lu.lustre.couleur, Lu.lustre.force);
  // (une nappe sur chaque table du salon)
  const Ls = cfg.casino.salon?.lumiere;
  if (Ls) for (const t of murs?.tables ?? []) ajouter(t.x, t.y, Ls.rayon, Ls.couleur, Ls.force);
}

// Les lumières de la zone de l'étage `numero` : celles du casino, avec ce
// que la zone change (CONFIG.zones[…].lumieres), gardées une fois faites
const lumieresParZone = new Map();
function lumieresZone(cfg, numero) {
  const Z = zoneDe(cfg, numero);
  const L = cfg.casino.lumieres;
  if (!Z?.lumieres) return L;
  const k = numeroZone(cfg, numero);
  if (!lumieresParZone.has(k)) lumieresParZone.set(k, Object.fromEntries(Object.entries(L).map(([n, v]) => [n, { ...v, ...(Z.lumieres[n] ?? {}) }])));
  return lumieresParZone.get(k);
}

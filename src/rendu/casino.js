// Le casino (prototype d'une direction stylisée, F2 › HÉROS › CASINO) : tout
// vient du pack de HungryGator (public/sprites/casino/Tilesheet_Environment) :
// - le sol : un carreau de 32 px du tapis à motifs de cartes (rouge ou vert,
//   CONFIG.casino.tapis), avec le double filet orange du pack le long des murs ;
// - les murs : un gabarit de la même forme que celui de la ruine (CONFIG.murs,
//   pour rendu/murs.js) : le dessus en blocs gris-violet du pack, la face
//   recopiée de son mur (moulure cuivre, tenture violette, lambris à panneaux).
// Des aplats, pas de grain : la lisibilité d'abord. Réglages : CONFIG.casino.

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

// La face du mur du pack, rangée par rangée (64 rangées) : a nuit, b bordeaux,
// c brique, d cuivre, e prune, f violet ; `m1` / `m2` : rangées de la moulure
// à clous ; `P` : rangées des panneaux du lambris
const FACE = 'aabbcbddbabbe' + 'f'.repeat(35) + 'ebbcPPPPPPPcbcbb';
const TONS = { a: '#2e222f', b: '#6e2727', c: '#9e4539', d: '#cd683d', e: '#6b3e75', f: '#905ea9' };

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
  const T = Object.fromEntries(Object.entries(TONS).map(([k, v]) => [k, hex(v)]));
  const B = C.blocs.map(hex); // contour, filet, pierre

  // Le dessus : les blocs gris du pack (32 × 16, un filet en retrait)
  const dessus = (x, y) => {
    const u = ((x - i0) % 32 + 32) % 32;
    const w = y % 16;
    const d = Math.min(u, 31 - u, w, 15 - w);
    return d === 0 ? B[0] : d === 1 || d === 3 ? B[1] : B[2];
  };
  // La face : v = rangée depuis le haut (0 → face - 1), xp = colonne dans le motif
  const papier = (xp, v) => {
    const r = Math.round((v * (FACE.length - 1)) / (face - 1));
    const k = FACE[r];
    if (r === 4) return xp % 12 === 1 ? T.b : T.c; // (les clous de la moulure)
    if (r === 6 || r === 7) return xp % 14 === 3 ? T.b : T.d;
    if (k !== 'P') return T[k];
    // les panneaux : 11 px de large, 5 d'écart ; un filet bordeaux autour
    const u = xp % 16;
    const p = r - FACE.indexOf('P');
    if (u < 2 || u > 12) return T.c;
    return u === 2 || u === 12 || p === 0 || p === 6 ? T.b : T.c;
  };
  const murs = toile(L, H, (x, y) => {
    const cote = x < cg || x >= L - cd;
    if (y < b0 || y >= M.bas[0] || cote) return dessus(x, y);
    const v = y < b1b ? Math.max(0, y - b1a) : y < b2a ? b1b - b1a : b1b - b1a + (y - b2a);
    return papier((x - i0 + periode) % periode, Math.min(face - 1, v));
  });

  // Le tapis : un carreau de 32 px qui se répète (CONFIG.casino.carreaux)
  const [tx, ty] = C.carreaux[C.tapis];
  const carreau = document.createElement('canvas');
  carreau.width = carreau.height = 32;
  const gc = carreau.getContext('2d');
  gc.drawImage(planche, tx, ty, 32, 32, 0, 0, 32, 32);
  const fond = hex(C.fonds[C.tapis]);
  // (le motif adouci vers le fond de `calme` : les sprites passent devant)
  const im = gc.getImageData(0, 0, 32, 32);
  for (let o = 0; o < im.data.length; o += 4) for (let k = 0; k < 3; k++) im.data[o + k] = Math.round(im.data[o + k] + (fond[k] - im.data[o + k]) * C.calme);
  gc.putImageData(im, 0, 0);
  const filet = hex(C.filet);
  // Le long des murs : une marge unie, le double filet orange (comme le bord
  // des tapis du pack), le motif ensuite. d : distance (px) au mur le plus proche
  function finir(g, masque, Tt) {
    const { nx, ny } = masque;
    const solEn = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && masque.sol[j * nx + i] >= 1;
    const im = g.getImageData(0, 0, nx * Tt, ny * Tt);
    const marge = C.marge;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (!solEn(i, j)) continue;
        const murs = [];
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && !solEn(i + di, j + dj)) murs.push([i + di, j + dj]);
        if (!murs.length) continue;
        for (let y = j * Tt; y < (j + 1) * Tt; y++)
          for (let x = i * Tt; x < (i + 1) * Tt; x++) {
            let d = 1e9;
            for (const [a, b] of murs) {
              const dx = Math.max(a * Tt - x - 1, x - (a + 1) * Tt, 0);
              const dy = Math.max(b * Tt - y - 1, y - (b + 1) * Tt, 0);
              d = Math.min(d, Math.max(dx, dy));
            }
            if (d >= marge + 6) continue;
            const c = d === marge || d === marge + 2 ? filet : d < marge + 4 ? fond : null;
            if (!c) continue;
            const o = (y * nx * Tt + x) * 4;
            im.data[o] = c[0];
            im.data[o + 1] = c[1];
            im.data[o + 2] = c[2];
          }
      }
    g.putImageData(im, 0, 0);
  }
  const dalles = { taille: 32, clean: carreau, worn: carreau, dirty: carreau, stained: carreau, cracked: carreau, finir };
  return { murs, dalles };
}

// Le sol d'une salle : le générateur du premier jeu (sol.js, inchangé) donne
// les tuiles à poser ; on les dessine une fois dans une toile de la taille de
// la salle. Les touffes (feuilles, fleurs, brins) sont semées sur l'herbe
// unie et redessinées à chaque image, pliées par le vent (vent.js, inchangé)
// et écartées par les pieds. Reprise de src/rendu/dessin.js du premier jeu.
//
// `graine` décale la salle dans le sol infini : chaque graine donne un autre pré.

import { creerSol, hacher } from './sol.js';
import { creerVent } from './vent.js';
import { creerPrairie } from './prairie.js';
import { dehors } from '../jeu/forme.js';
import { creerDalles } from './dalles.js';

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

// Où l'herbe laisse les dalles à nu (CONFIG.sol.dalles.degage) : le long des
// murs, un chemin de chaque porte vers le milieu, une place au milieu s'il y a
// au moins deux portes, et quelques îlots. Rend une distance signée (px) :
// négative sur la pierre, positive dans l'herbe ; les bords ondulent à grande
// échelle (`bruit`) et se déchiquettent à petite échelle (`detail`).
// (x, y) : px de la salle.
function champDegage(G, masque, portes, T, sel) {
  const { nx, ny } = masque;
  const W = nx * T;
  const H = ny * T;
  const mx = W / 2;
  const my = H / 2;
  const bouts = (portes ?? []).map((p) => (p.cote === 'haut' ? [p.pos, 0] : p.cote === 'bas' ? [p.pos, H] : p.cote === 'gauche' ? [0, p.pos] : [W, p.pos]));
  const sol = (c, r) => c >= 0 && r >= 0 && c < nx && r < ny && masque.sol[r * nx + c] >= 1;
  const versSegment = (x, y, [ax, ay]) => {
    const dx = mx - ax;
    const dy = my - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t);
  };
  const R = Math.ceil((G.mur * 2) / T);
  // La grande forme, sur une grille de `p` px (lissée entre ses nœuds)
  const grande = (x, y) => {
    const ond = 1 + (bruit(x / G.echelle, y / G.echelle, sel) - 0.5) * 2 * G.bruit;
    const c0 = Math.floor(x / T);
    const r0 = Math.floor(y / T);
    let dm = Infinity;
    for (let r = r0 - R; r <= r0 + R; r++) {
      for (let c = c0 - R; c <= c0 + R; c++) {
        if (sol(c, r)) continue;
        const qx = Math.max(c * T, Math.min(x, (c + 1) * T));
        const qy = Math.max(r * T, Math.min(y, (r + 1) * T));
        dm = Math.min(dm, Math.hypot(x - qx, y - qy));
      }
    }
    let v = dm - G.mur * ond;
    if (bouts.length >= 2) v = Math.min(v, Math.hypot(x - mx, y - my) - G.place * ond);
    for (const b of bouts) v = Math.min(v, versSegment(x, y, b) - G.chemin * ond);
    const I = G.ilots;
    return Math.min(v, (I.seuil - bruit(x / I.echelle, y / I.echelle, sel + 7)) * I.force);
  };
  const p = 4;
  const lx = Math.ceil(W / p) + 2;
  const ly = Math.ceil(H / p) + 2;
  const grille = new Float32Array(lx * ly);
  for (let j = 0; j < ly; j++) for (let i = 0; i < lx; i++) grille[j * lx + i] = grande(i * p, j * p);
  const D = G.detail;
  return (x, y) => {
    const fx = x / p;
    const fy = y / p;
    const i = Math.min(lx - 2, Math.floor(fx));
    const j = Math.min(ly - 2, Math.floor(fy));
    const u = fx - i;
    const v = fy - j;
    const a = grille[j * lx + i];
    const b = grille[j * lx + i + 1];
    const c = grille[(j + 1) * lx + i];
    const d = grille[(j + 1) * lx + i + 1];
    const g = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    return g + (bruit(x / D.echelle, y / D.echelle, sel + 3) - 0.5) * D.force + (bruit(x / (D.echelle * 0.4), y / (D.echelle * 0.4), sel + 5) - 0.5) * D.force * 0.45;
  };
}

// Pose les dalles sur l'herbe déjà peinte (toile `fond`) selon le champ :
// pierre là où il est négatif (terre là où une dalle manque), une lisière de
// racines sombres sur le bord, et l'ombre de l'herbe (un peu plus haute) qui
// tombe sur la pierre à l'opposé du soleil (en bas à droite).
function poserDalles(g, W, H, dalles, champ, masque, T, L) {
  const im = g.getImageData(0, 0, W, H);
  const px = im.data;
  const dp = dalles.getContext('2d').getImageData(0, 0, W, H).data;
  const v = new Float32Array(W * H);
  const { nx } = masque;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) v[y * W + x] = masque.sol[Math.floor(y / T) * nx + Math.floor(x / T)] >= 1 ? champ(x, y) : 99;
  const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const racines = L.racines.map(hx);
  const terre = L.terre.map(hx);
  const herbe = (x, y) => x >= 0 && y >= 0 && x < W && y < H && v[y * W + x] >= 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const o = k * 4;
      const w = v[k];
      if (w === 99) continue;
      if (w >= 0) {
        if (w < L.largeur) {
          const c = racines[Math.floor(hacher(x, y, 81) * racines.length)];
          px[o] = c[0];
          px[o + 1] = c[1];
          px[o + 2] = c[2];
        }
        continue;
      }
      let c;
      if (dp[o + 3]) c = [dp[o], dp[o + 1], dp[o + 2]];
      else c = terre[hacher(x, y, 82) < 0.25 ? 1 : 0];
      // ombre de l'herbe voisine (en haut à gauche) sur la pierre
      let ombre = 0;
      for (let d = 1; d <= L.ombre; d++) if (herbe(x - d, y - d) || herbe(x, y - d)) { ombre = 1 - (d - 1) / L.ombre; break; }
      const f = 1 - L.ombreForce * ombre;
      px[o] = c[0] * f;
      px[o + 1] = c[1] * f;
      px[o + 2] = c[2] * f;
    }
  }
  g.putImageData(im, 0, 0);
  return v;
}

// Atlas des touffes : chaque touffe dans toutes ses penchées (−M à +M pixels),
// à l'endroit et en miroir, normale et « au soleil » (pointes éclaircies).
function preparerTouffes(s, planche) {
  const T = s.taille;
  const v = s.vent;
  const M = v.penchee;
  const L = T + 2 * M;
  const N = 2 * M + 1;
  const lire = document.createElement('canvas');
  lire.width = planche.naturalWidth;
  lire.height = planche.naturalHeight;
  const lg = lire.getContext('2d', { willReadFrequently: true });
  lg.drawImage(planche, 0, 0);
  const liste = [];
  const niveaux = s.niveaux.map((n) => {
    const debut = liste.length;
    if (n.touffes) for (let k = 0; k < n.touffes[2]; k++) liste.push([n.touffes[0] + (k % 16), n.touffes[1] + Math.floor(k / 16)]);
    return [debut, liste.length - debut];
  });
  const atlas = document.createElement('canvas');
  atlas.width = L * N;
  atlas.height = T * Math.max(1, liste.length) * 4;
  const ag = atlas.getContext('2d');
  const img = ag.createImageData(atlas.width, atlas.height);
  const pointes = v.pointes;
  const sortes = [];
  liste.forEach(([col, lig], si) => {
    const d = lg.getImageData(col * T, lig * T, T, T).data;
    const px = [];
    let bas = 0;
    let haut = T;
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const i = (y * T + x) * 4;
        if (d[i + 3] < 128) continue;
        px.push([x, y, d[i], d[i + 1], d[i + 2]]);
        haut = Math.min(haut, y);
        bas = Math.max(bas, y);
      }
    }
    px.sort((a, b) => b[1] - a[1]);
    sortes.push({ haut, bas });
    const h = Math.max(1, bas - haut);
    for (let miroir = 0; miroir < 2; miroir++) {
      for (let lum = 0; lum < 2; lum++) {
        const ligne = ((si * 2 + miroir) * 2 + lum) * T;
        for (let k = 0; k < N; k++) {
          for (const [x0, y, R, G, B] of px) {
            const x = miroir ? T - 1 - x0 : x0;
            const w = Math.pow((bas - y) / h, 1.2);
            const nx = x + M + Math.round((k - M) * w);
            const t = lum && w > 0.35 ? 0.45 : 0;
            const o = ((ligne + y) * atlas.width + k * L + nx) * 4;
            img.data[o] = R + (pointes[0] - R) * t;
            img.data[o + 1] = G + (pointes[1] - G) * t;
            img.data[o + 2] = B + (pointes[2] - B) * t;
            img.data[o + 3] = 255;
          }
        }
      }
    }
  });
  ag.putImageData(img, 0, 0);
  return { atlas, sortes, L, N, M, T, niveaux };
}

export function creerSolSalle(s, planche, nx, ny, graine, masque = null, fondCouleur = '#0f0c12', portes = null) {
  const T = s.taille;
  // (la ruine : de vieilles dalles sous l'herbe, dégagées par endroits)
  const D = masque && s.dalles;
  const champ = D ? champDegage(D.degage, masque, portes, T, 90 + ((graine.x * 31 + graine.y) & 255)) : null;
  const sol = creerSol(s, D ? () => true : null); // (la ruine : toute en herbe, les dalles par-dessus)
  const dalles = D ? creerDalles(D, nx * T, ny * T, graine) : null;
  const vent = creerVent(s.vent);
  const touffes = preparerTouffes(s, planche);
  const gi = graine.x;
  const gj = graine.y;

  const fond = document.createElement('canvas');
  fond.width = nx * T;
  fond.height = ny * T;
  const g = fond.getContext('2d');
  const horsSalle = masque ? dehors(masque) : new Uint8Array(nx * ny);
  const n = Math.max(nx, ny);
  const tuiles = sol.carre(gi, gj, n);
  const herbe = [];
  for (let k = 0; k < tuiles.length; k++) {
    const i = k % n;
    const j = Math.floor(k / n);
    if (i >= nx || j >= ny) continue;
    const couches = tuiles[k];
    // Case de mur (forme de la salle) : couleur du fond, ni herbe ni touffe ;
    // laissée vide si c'est du dehors (on y voit le vide)
    if (masque && masque.sol[j * nx + i] === 0) { // (2 : un obstacle posé sur le sol)
      if (horsSalle[j * nx + i]) continue;
      g.fillStyle = fondCouleur;
      g.fillRect(i * T, j * T, T, T);
      continue;
    }
    for (const [col, lig] of couches) g.drawImage(planche, col * T, lig * T, T, T, i * T, j * T, T, T);
    // Touffe semée sur l'herbe unie (pas trop près des murs : elle déborderait dessus).
    const niv = sol.niveauPlein(couches);
    if (!niv || j === 0 || (masque && masque.sol[(j - 1) * nx + i] === 0)) continue;
    const I = gi + i;
    const J = gj + j;
    const niveau = s.niveaux[niv - 1];
    if (!niveau.touffes || hacher(I, J, 31) >= niveau.semis * sol.densite(I, J)) continue;
    const [premiere, nombre] = touffes.niveaux[niv - 1];
    const sorte = premiere + Math.floor(hacher(I, J, 32) * nombre);
    const x = i * T + Math.floor(hacher(I, J, 33) * 7) - 3;
    const y = j * T + Math.floor(hacher(I, J, 34) * 7) - 3;
    herbe.push([x, y, y + touffes.sortes[sorte].bas, sorte, hacher(I, J, 35) < 0.5 ? 1 : 0]);
  }
  if (D) {
    const v = poserDalles(g, nx * T, ny * T, dalles, champ, masque, T, D.lisiere);
    const pied = (x, y) => v[Math.min(ny * T - 1, Math.max(0, Math.round(y))) * nx * T + Math.min(nx * T - 1, Math.max(0, Math.round(x)))];
    // pas de touffe plantée sur la pierre…
    for (let q = herbe.length - 1; q >= 0; q--) if (pied(herbe[q][0] + T / 2, herbe[q][2]) < 0) herbe.splice(q, 1);
    // …sauf au bord : des touffes qui débordent de l'herbe sur les dalles
    const Li = D.lisiere;
    const [premiere, nombre] = touffes.niveaux[0];
    for (let y = T; y < ny * T; y += Li.pas) {
      for (let x = 0; x < nx * T; x += Li.pas) {
        const X = x + Math.floor(hacher(x, y, 91 + gi) * Li.pas);
        const Y = y + Math.floor(hacher(x, y, 92 + gj) * Li.pas);
        const w = pied(X, Y);
        if (w >= 0 || w < -Li.debord || w === 99 || hacher(X, Y, 93) > Li.touffes) continue;
        const sorte = premiere + Math.floor(hacher(X, Y, 94) * nombre);
        const bas = touffes.sortes[sorte].bas;
        herbe.push([X - T / 2, Y - bas, Y, sorte, hacher(X, Y, 95) < 0.5 ? 1 : 0]);
      }
    }
  }
  herbe.sort((a, b) => a[2] - b[2]);

  // Les touffes, penchées par le vent et écartées par les pieds ([x, y, rayon]
  // à la suite) ; (ox, oy) = où tombe le coin de la salle à l'écran.
  function dessinerHerbe(ctx, ox, oy, temps, pieds, largeur, hauteur) {
    const { atlas, L, M } = touffes;
    for (const [x, y, pied, sorte, miroir] of herbe) {
      const sx = ox + x - M;
      const sy = oy + y;
      if (sx > largeur || sy > hauteur || sx < -L || sy < -T) continue;
      const { penche, lumiere } = vent.pencher(x + T / 2, pied, temps, pieds);
      const k = Math.max(-M, Math.min(M, Math.round(penche))) + M;
      const ligne = ((sorte * 2 + miroir) * 2 + (lumiere ? 1 : 0)) * T;
      ctx.drawImage(atlas, k * L, ligne, L, T, sx, sy, L, T);
    }
  }

  const prairie = s.brins ? creerPrairie(s, fond, vent, graine) : null;
  return { fond, dessinerHerbe, prairie };
}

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
// au moins deux portes. Les bords ondulent (bruit). (x, y) : px de la salle.
function zonesDegagees(G, masque, portes, T, sel) {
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
  return (x, y) => {
    const ond = 1 + (bruit(x / G.echelle, y / G.echelle, sel) - 0.5) * 2 * G.bruit;
    // le mur le plus proche (cases de mur ou de dehors autour)
    const R = Math.ceil((G.mur * 1.6) / T);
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
    if (dm < G.mur * ond) return true;
    if (bouts.length >= 2 && Math.hypot(x - mx, y - my) < G.place * ond) return true;
    return bouts.some((b) => versSegment(x, y, b) < G.chemin * ond);
  };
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
  const degage = D ? zonesDegagees(D.degage, masque, portes, T, 90 + ((graine.x * 31 + graine.y) & 255)) : null;
  const sol = creerSol(s, null, degage ? (x, y) => degage(x - graine.x * T, y - graine.y * T) : null);
  const dalles = D ? creerDalles(D, nx * T, ny * T, graine) : null;
  const [tx, ty, tn] = s.terre.texture;
  const terre = (col, lig) => col >= tx && col < tx + tn && lig >= ty && lig < ty + tn;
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
    couches.forEach(([col, lig], q) => {
      g.drawImage(planche, col * T, lig * T, T, T, i * T, j * T, T, T);
      if (q === 0 && dalles && terre(col, lig)) g.drawImage(dalles, i * T, j * T, T, T, i * T, j * T, T, T);
    });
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

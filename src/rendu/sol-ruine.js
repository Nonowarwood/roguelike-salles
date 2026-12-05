// Le sol d'une salle en ruine (jeu/ruine.js) : une rue. Trottoir le long
// des murs (deux cases), bordé d'un rebord ; asphalte fissuré au milieu, avec
// des plaques de béton rapiécé et une ligne jaune effacée ; papiers et
// canettes et taches d'huile (peu : le sol reste calme, les obstacles s'y
// détachent). Dessiné une fois dans une toile de la taille de la salle, comme
// rendu/sol-salle.js ; les obstacles (2 dans le masque) ont du sol dessous.
//
// Textures : public/sprites/ruine (scripts/extraire-ruine.py).

import { hacher } from './sol.js';
import { dehors } from '../jeu/forme.js';

export function creerSolRuine(cfg, R, masque, graine) {
  const T = masque.T;
  const { nx, ny } = masque;
  const c = document.createElement('canvas');
  c.width = nx * T;
  c.height = ny * T;
  const g = c.getContext('2d');
  const gi = graine.x;
  const gj = graine.y;
  const h = (i, j, k) => hacher(gi + i, gj + j, k);
  const sol = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && masque.sol[j * nx + i] >= 1;
  const horsSalle = dehors(masque);

  // Trottoir : à deux cases au plus d'un mur (le dehors compte comme un mur)
  const trottoir = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!sol(i, j)) continue;
      let pres = false;
      for (let dj = -2; dj <= 2 && !pres; dj++) for (let di = -2; di <= 2; di++) if (!sol(i + di, j + dj)) pres = true;
      trottoir[j * nx + i] = pres ? 1 : 0;
    }
  const estTrottoir = (i, j) => sol(i, j) && trottoir[j * nx + i] === 1;
  // Plaques de béton : des taches de 3 × 3 cases environ, au hasard
  const beton = (i, j) => h(Math.floor(i / 3), Math.floor(j / 3), 41) < 0.06 && h(i, j, 42) < 0.85;

  // Une case de texture (qui se répète tous les 48 px, décalée par la
  // graine), lue dans la texture posée 2 × 2 fois (une case à cheval sur
  // son bord ne sort pas de l'image)
  // Chaque carreau de 48 px est retourné au hasard (en x, en y) : le motif
  // se répète moins
  const doubles = new Map();
  const double = (im) => {
    let d = doubles.get(im);
    if (d) return d;
    // 4 versions (retournées ou non en x et en y), chacune posée 2 × 2 fois
    d = [0, 1, 2, 3].map((v) => {
      const c2 = document.createElement('canvas');
      c2.width = im.width * 2;
      c2.height = im.height * 2;
      const dg = c2.getContext('2d');
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) {
          dg.save();
          dg.translate(a * im.width + (v & 1 ? im.width : 0), b * im.height + (v & 2 ? im.height : 0));
          dg.scale(v & 1 ? -1 : 1, v & 2 ? -1 : 1);
          dg.drawImage(im, 0, 0);
          dg.restore();
        }
      return c2;
    });
    doubles.set(im, d);
    return d;
  };
  const poser = (im, i, j) => {
    const px = i * T + gi * 7;
    const py = j * T + gj * 5;
    const sx = ((px % im.width) + im.width) % im.width;
    const sy = ((py % im.height) + im.height) % im.height;
    // (le carreau de la case : tous les 48 px, une version au hasard)
    const v = Math.floor(h(Math.floor(px / im.width), Math.floor(py / im.height), 40) * 4);
    g.drawImage(double(im)[v], sx, sy, T, T, i * T, j * T, T, T);
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!sol(i, j)) {
        // (bloc de mur à l'intérieur : couleur du fond ; le dehors reste vide)
        if (!horsSalle[j * nx + i]) {
          g.fillStyle = cfg.ecran.fond;
          g.fillRect(i * T, j * T, T, T);
        }
        continue;
      }
      poser(estTrottoir(i, j) ? R.sols.trottoir : beton(i, j) ? R.sols.beton : R.sols.asphalte, i, j);
    }

  // Rebord du trottoir : la marche vue de trois quarts (face sombre en bas,
  // arête claire), un trait sombre sur les côtés
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!estTrottoir(i, j)) continue;
      const x = i * T;
      const y = j * T;
      if (sol(i, j + 1) && !estTrottoir(i, j + 1)) {
        g.fillStyle = '#8f8a80';
        g.fillRect(x, y + T - 4, T, 1);
        g.fillStyle = '#4a4640';
        g.fillRect(x, y + T - 3, T, 3);
        g.fillStyle = 'rgba(10,8,12,0.35)';
        g.fillRect(x, y + T, T, 2);
      }
      if (sol(i, j - 1) && !estTrottoir(i, j - 1)) {
        g.fillStyle = '#8f8a80';
        g.fillRect(x, y, T, 1);
      }
      for (const [di, xx] of [[-1, x], [1, x + T - 1]])
        if (sol(i + di, j) && !estTrottoir(i + di, j)) {
          g.fillStyle = '#4a4640';
          g.fillRect(xx, y, 1, T);
        }
    }

  // Ligne jaune au milieu de la chaussée, en tirets, à moitié effacée
  const jl = Math.floor(ny / 2);
  for (let i = 0; i < nx; i++) {
    if (!sol(i, jl) || estTrottoir(i, jl) || i % 2) continue;
    for (let x = 2; x < T + 10 && i * T + x < nx * T; x++) {
      if (!sol(Math.floor((i * T + x) / T), jl) || estTrottoir(Math.floor((i * T + x) / T), jl)) break;
      for (let k = 0; k < 2; k++) {
        if (h(i * T + x, k, 43) < 0.3) continue;
        g.fillStyle = h(i * T + x, k, 44) < 0.5 ? '#b8963e' : '#9c7f37';
        g.fillRect(i * T + x, jl * T + 7 + k, 1, 1);
      }
    }
  }

  // Taches d'huile sur l'asphalte
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!sol(i, j) || estTrottoir(i, j) || h(i, j, 45) > 0.02) continue;
      const cx = i * T + 8;
      const cy = j * T + 8;
      const rx = 4 + h(i, j, 46) * 5;
      g.fillStyle = 'rgba(12,10,14,0.28)';
      for (let y = -3; y <= 3; y++) {
        const w = rx * Math.sqrt(1 - (y / 3.5) ** 2);
        g.fillRect(Math.round(cx - w), cy + y, Math.round(2 * w), 1);
      }
    }

  // Détritus, çà et là
  const morceau = (P, k, x, y) => {
    const [sx, sy, l, hh] = P.rects[k];
    g.drawImage(P.image, sx, sy, l, hh, Math.round(x - l / 2), Math.round(y - hh), l, hh);
  };
  for (let j = 1; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!sol(i, j) || masque.sol[j * nx + i] === 2) continue;
      const x = i * T + 3 + h(i, j, 47) * 10;
      const y = j * T + 6 + h(i, j, 48) * 9;
      if (h(i, j, 51) < cfg.ruine.detritus) morceau(R.detritus, Math.floor(h(i, j, 52) * R.detritus.rects.length), x, y);
    }

  return { fond: c, dessinerHerbe() {}, prairie: null };
}

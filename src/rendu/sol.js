// Le sol en tuiles : terre battue, puis trois herbes l'une sur l'autre (claire,
// moyenne, sombre). Tout vient d'un hasard fixé par la position : la carte est
// infinie et toujours la même. Ce module ne dessine rien (il tourne aussi sans
// navigateur) : il dit quelles tuiles poser, et dans quel ordre, pour un carré
// de tuiles. Les coordonnées des tuiles dans la planche viennent de l'univers
// (U.sol).
//
// Le terrain est décidé par cases de `case` × `case` tuiles (2 × 2 : 32 px) :
// chaque case a un niveau (0 terre, 1 herbe claire, 2 moyenne, 3 sombre). Une
// tuile est le quart d'une case ; son dessin ne dépend que de sa case et des
// trois cases voisines de son côté (horizontale, verticale, diagonale). Les
// gabarits du pack (une croix et un carré troué, posés sur la même grille)
// donnent un exemple de chaque cas, sauf le damier (deux cases en diagonale),
// que le nettoyage efface.

// Nombre entre 0 et 1, toujours le même pour (a, b, c).
export function hacher(a, b, c = 0) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Bruit doux (valeurs au hasard aux nœuds d'une grille, lissées entre eux).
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

// Tuile [colonne, ligne] tirée selon les poids ([colonne, ligne, poids]), x entre 0 et 1.
export function tirerTuile(liste, x) {
  let total = 0;
  for (const t of liste) total += t[2];
  x *= total;
  for (const t of liste) {
    x -= t[2];
    if (x < 0) return t;
  }
  return liste[0];
}

// Les deux gabarits du pack : 4 × 4 cases (1 = herbe), entourées d'une marge
// d'une tuile (vide), soit 10 × 10 tuiles chacun, côte à côte.
const GABARITS = [
  [[0, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1], [0, 1, 1, 0]], // croix
  [[1, 1, 1, 1], [1, 0, 0, 1], [1, 0, 0, 1], [1, 1, 1, 1]], // carré troué
];

// Clé d'un cas : quart (qx, qy) et cases (case, voisine horizontale, verticale, diagonale).
const cleCas = (qx, qy, c, h, v, d) => qx | (qy << 1) | (c << 2) | (h << 3) | (v << 4) | (d << 5);

// Pour chaque cas, les tuiles des gabarits qui le dessinent : [dx, dy] depuis le
// coin haut-gauche des gabarits du niveau.
function tableDesCas() {
  const table = new Map();
  GABARITS.forEach((g, n) => {
    const herbe = (I, J) => (I >= 0 && I < 4 && J >= 0 && J < 4 ? g[J][I] : 0);
    for (let ty = 0; ty < 10; ty++) {
      for (let tx = 0; tx < 10; tx++) {
        const I = Math.floor((tx - 1) / 2);
        const J = Math.floor((ty - 1) / 2);
        const qx = (tx + 1) % 2;
        const qy = (ty + 1) % 2;
        const dx = qx ? 1 : -1;
        const dy = qy ? 1 : -1;
        const c = herbe(I, J);
        const h = herbe(I + dx, J);
        const v = herbe(I, J + dy);
        const d = herbe(I + dx, J + dy);
        if (c + h + v + d === 0 || c + h + v + d === 4) continue; // vide ou plein : tuiles à part
        const k = cleCas(qx, qy, c, h, v, d);
        if (!table.has(k)) table.set(k, []);
        table.get(k).push([n * 10 + tx, ty]);
      }
    }
  });
  return table;
}

// `sansTerre(x, y)` (facultatif, en pixels du sol) : vrai là où il ne faut
// pas de terre battue (le haut de la clairière du marchand) ; `forceTerre(x, y)`
// (facultatif) : vrai là où il en faut (les dalles dégagées de la ruine).
export function creerSol(s, sansTerre = null, forceTerre = null) {
  const K = s.case;
  const c = s.terre.chemins;
  const d = c.detail;
  const N = s.niveaux.length;
  const PASSES = s.nettoyages ?? 4;
  const table = tableDesCas();
  // Terre « brute » d'une case : un bruit doux à grande échelle, plus un peu de détail.
  const terreCase = (I, J) => forceTerre?.((I + 0.5) * K * s.taille, (J + 0.5) * K * s.taille) || !sansTerre?.((I + 0.5) * K * s.taille, (J + 0.5) * K * s.taille) && bruit(I / c.echelle, J / c.echelle, 11) * (1 - d.poids) + bruit(I / d.echelle, J / d.echelle, 12) * d.poids > c.seuil;
  // Tache d'herbe plus sombre (niveau n ≥ 2) au-dessus du seuil de ce niveau.
  const tacheCase = (n, I, J) => {
    const t = s.niveaux[n - 1].taches;
    return bruit(I / t.echelle, J / t.echelle, t.sel) > t.seuil;
  };

  // Niveaux des cases d'un rectangle [I0, I0 + L[ × [J0, J0 + L[ (marges
  // comprises : le nettoyage regarde les voisines, les bords sont faux).
  function niveaux(I0, J0, L) {
    const lv = new Uint8Array(L * L);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) lv[y * L + x] = terreCase(I0 + x, J0 + y) ? 0 : 1;
    for (let n = 1; n <= N; n++) {
      if (n >= 2) {
        // Une tache ne monte que là où les 8 voisines sont déjà au niveau d'en dessous.
        const avant = lv.slice();
        for (let y = 1; y < L - 1; y++) {
          for (let x = 1; x < L - 1; x++) {
            if (avant[y * L + x] < n - 1 || !tacheCase(n, I0 + x, J0 + y)) continue;
            let ok = true;
            for (let v = -1; v <= 1 && ok; v++) for (let u = -1; u <= 1; u++) if (avant[(y + v) * L + x + u] < n - 1) { ok = false; break; }
            if (ok) lv[y * L + x] = n;
          }
        }
      }
      // Damiers (deux cases du niveau n en diagonale, les deux autres en dessous) :
      // le pack n'a pas de tuile pour eux, on redescend les cases du niveau n.
      for (let p = 0; p < PASSES; p++) {
        let change = false;
        for (let y = 0; y < L - 1; y++) {
          for (let x = 0; x < L - 1; x++) {
            const a = lv[y * L + x] >= n;
            const b = lv[y * L + x + 1] >= n;
            const e = lv[(y + 1) * L + x] >= n;
            const f = lv[(y + 1) * L + x + 1] >= n;
            if (a === f && b === e && a !== b) {
              for (const i of [y * L + x, y * L + x + 1, (y + 1) * L + x, (y + 1) * L + x + 1]) if (lv[i] >= n) lv[i] = n - 1;
              change = true;
            }
          }
        }
        if (!change) break;
      }
    }
    return lv;
  }

  // Carré de n × n tuiles à partir de (i0, j0) : pour chaque tuile, la liste des
  // tuiles de la planche à poser l'une sur l'autre : [colonne, ligne, retournée].
  function carre(i0, j0, n) {
    const M = (PASSES + 2) * N + 2; // marge en cases
    const I0 = Math.floor(i0 / K) - M;
    const J0 = Math.floor(j0 / K) - M;
    const L = Math.ceil(n / K) + 1 + 2 * M;
    const lv = niveaux(I0, J0, L);
    const niv = (I, J) => lv[(J - J0) * L + (I - I0)];
    const [tx, ty, tn] = s.terre.texture;
    const res = [];
    for (let j = j0; j < j0 + n; j++) {
      for (let i = i0; i < i0 + n; i++) {
        const I = Math.floor(i / K);
        const J = Math.floor(j / K);
        const qx = Math.floor(i - I * K) >= K / 2 ? 1 : 0;
        const qy = Math.floor(j - J * K) >= K / 2 ? 1 : 0;
        const dx = qx ? 1 : -1;
        const dy = qy ? 1 : -1;
        const cases = [niv(I, J), niv(I + dx, J), niv(I, J + dy), niv(I + dx, J + dy)];
        const sol = [[tx + (((i % tn) + tn) % tn), ty + (((j % tn) + tn) % tn), false]];
        for (let l = 1; l <= N; l++) {
          const [cc, h, v, dd] = cases.map((x) => (x >= l ? 1 : 0));
          const nb = cc + h + v + dd;
          if (nb === 0) break;
          const niveau = s.niveaux[l - 1];
          if (nb === 4) {
            sol.length = 0;
            sol.push([niveau.pleine[0], niveau.pleine[1], false]);
            continue;
          }
          const choix = table.get(cleCas(qx, qy, cc, h, v, dd));
          if (!choix) break; // damier oublié par le nettoyage : on s'arrête au niveau d'en dessous
          const t = choix[Math.floor(hacher(i, j, 40 + l) * choix.length)];
          sol.push([niveau.gabarits[0] + t[0], niveau.gabarits[1] + t[1], false]);
        }
        res.push(sol);
      }
    }
    return res;
  }

  // Terre sous la tuile (i, j), sans nettoyage (pour la minicarte).
  const terreBrute = (i, j) => terreCase(Math.floor(i / K), Math.floor(j / K));
  // Niveau plein de la tuile si elle n'a qu'une tuile « pleine » d'herbe : 1 à N, sinon 0.
  const pleines = new Map(s.niveaux.map((n, k) => [`${n.pleine[0]},${n.pleine[1]}`, k + 1]));
  const niveauPlein = (couches) => (couches.length === 1 ? pleines.get(`${couches[0][0]},${couches[0][1]}`) ?? 0 : 0);
  // Densité des touffes autour de la tuile (i, j) : des coins touffus, d'autres ras.
  const ds = s.densite;
  const densite = ds ? (i, j) => ds.min + (ds.max - ds.min) * lisse(bruit(i / ds.echelle, j / ds.echelle, 50)) : () => 1;
  return { carre, terreBrute, niveauPlein, densite };
}

// Le mobilier du casino (jeu/mobilier.js) : les images des meubles, tirées de
// l'atlas du pack « Modern Interiors » de LimeZu (scripts/extraire-interieurs.py),
// et les tableaux accrochés aux murs.
//
// I = { atlas, rects: { nom: [x, y, l, h] } } (null sans le pack : main.js)

// Le « pack » des obstacles (rendu/planque.js, dessinerObstacle) : l'image
// d'un meuble, son pied au milieu du bas de son emprise (M.x, M.y)
export function creerRenduInterieurs(I) {
  const cache = new Map();
  function image(nom) {
    let R = cache.get(nom);
    if (R) return R;
    const r = I?.rects[nom];
    if (!r) return { image: document.createElement('canvas'), ox: 0, oy: 0 };
    const c = document.createElement('canvas');
    c.width = r[2];
    c.height = r[3];
    c.getContext('2d').drawImage(I.atlas, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
    R = { image: c, ox: Math.floor(r[2] / 2), oy: r[3] };
    cache.set(nom, R);
    return R;
  }
  return { image };
}

// Petit hasard fixe d'une salle (sa graine) et d'une place
function hasard(graine, a, b) {
  let h = (graine * 374761393 + a * 668265263 + b * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Les tableaux, peints dans la toile des murs (murs : { toile, x, y } de
// rendu/murs.js ; la face d'un mur fait -murs.y px de haut) : sur chaque face
// (sol avec un mur au nord), une place entre deux appliques (murs.appliques,
// rendu/casino.js) ou entre une applique et le bout de la face ; on y en
// accroche un avec la chance `part` de la zone, s'il tient, loin des portes
// du haut. Le même dans la même salle à chaque visite (`graine`).
export function accrocherTableaux(cfg, I, murs, masque, T, portes, graine, part) {
  if (!I || !murs?.toile || !part) return;
  const C = cfg.mobilier;
  const noms = C.tableaux.filter((n) => I.rects[n]);
  if (!noms.length) return;
  // (la toile des murs : le dessus, puis la face ; sur la face, le papier peint
  // entre la corniche et la cimaise : CONFIG.casino.murs.zones)
  const haut = -murs.y;
  const face = haut - (cfg.murs.bandes[0][1] - cfg.murs.bandes[0][0]);
  const [z0, z1] = cfg.casino.murs.zones;
  const g = murs.toile.getContext('2d');
  const { nx, ny } = masque;
  const solEn = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && masque.sol[j * nx + i] >= 1;
  const appliques = murs.appliques ?? [];
  for (let r = 0; r < ny; r++) {
    let a = -1;
    for (let k = 0; k <= nx; k++) {
      const ok = k < nx && solEn(k, r) && !solEn(k, r - 1);
      if (ok && a < 0) a = k;
      if (ok || a < 0) continue;
      // une face de a * T à k * T : ses appliques la coupent en places
      const x0 = a * T;
      const x1 = k * T;
      const y0 = r * T - face;
      const bornes = [x0, ...appliques.filter((p) => p.x > x0 && p.x < x1 && p.y > y0 - 2 && p.y < r * T).map((p) => p.x).sort((u, v) => u - v), x1];
      for (let i = 0; i + 1 < bornes.length; i++) {
        const xm = Math.round((bornes[i] + bornes[i + 1]) / 2);
        const place = bornes[i + 1] - bornes[i] - 24; // (de l'air autour, et loin des halos)
        if (hasard(graine, xm, r) >= part) continue;
        if ((portes ?? []).some((p) => p.cote === 'haut' && r === 0 && Math.abs(p.pos - xm) < C.accroche.loinDesPortes)) continue;
        const nom = noms[Math.floor(hasard(graine + 1, xm, r) * noms.length)];
        const [sx, sy, l, h] = I.rects[nom];
        if (l > place) continue;
        const yc = r * T - face + (z0 + z1) / 2 - 1; // (au milieu du papier, au-dessus de son ombre)
        g.drawImage(I.atlas, sx, sy, l, h, Math.round(xm - l / 2) - murs.x, Math.round(yc - h / 2) - murs.y, l, h);
      }
      a = -1;
    }
  }
}

// Les rouleaux de machine à sous, en pixels : ceux du Jackpot (le boss,
// rendu/dessin.js) et de la machine de la planque (jeu/machine.js,
// rendu/planque.js). Trois cases dans un cadre doré ; un rouleau qui tourne
// fait défiler ses symboles, flous.

// Les symboles (7 × 7, une lettre par couleur)
export const SYMBOLES = {
  sept: ['RRRRRRR', 'RRRRRRR', '....RR.', '...RR..', '..RR...', '..RR...', '..RR...'],
  cerise: ['....GG.', '...G.G.', '..G..G.', '.G...G.', 'RR..RR.', 'RRR.RRR', '.R...R.'],
  cloche: ['...O...', '..OOO..', '.OOOOO.', '.OOWOO.', '.OOOOO.', 'OOOOOOO', '...D...'],
  bar: ['.......', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', '.......'],
  diamant: ['...C...', '..CWC..', '.CCWCC.', 'CCCCCCC', '.CCCCC.', '..CCC..', '...C...'],
  jeton: ['..RRR..', '.RWRWR.', 'RRRRRRR', 'RWRRRWR', 'RRRRRRR', '.RWRWR.', '..RRR..'],
  // (la machine de la planque : trois crânes, la maison se venge)
  crane: ['.BBBBB.', 'BBBBBBB', 'BKKBKKB', 'BKKBKKB', 'BBBKBBB', '.BBBBB.', '.B.B.B.'],
};
const TONS = { R: '#e0283f', G: '#3dbb5a', O: '#f4b83d', D: '#8a5a14', K: '#2a2230', W: '#ffffff', C: '#6fd3ff', B: '#e8e2d4' };
const NOMS = Object.keys(SYMBOLES);

// La fenêtre des rouleaux, centrée en cx, son bas à `bas` ; `symboles` : les
// trois arrêtés (null : il tourne encore) ; `temps` (s) pour le défilement ;
// `k` : taille des pixels ; `gagne` : le cadre clignote (couleur)
export function dessinerRouleaux(ctx, cx, bas, symboles, temps, { k = 2, gagne = null } = {}) {
  const c = 11; // (une case : 7 px et un cadre)
  const l = (c * 3 + 2) * k;
  const x0 = Math.round(cx - l / 2);
  const y0 = Math.round(bas - c * k);
  ctx.fillStyle = '#0a070d';
  ctx.fillRect(x0 - 2, y0 - 2, l + 4, c * k + 4);
  ctx.fillStyle = '#f4d58d';
  ctx.fillRect(x0 - 1, y0 - 1, l + 2, c * k + 2);
  for (let i = 0; i < 3; i++) {
    const bx = x0 + i * (c + 1) * k;
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(bx, y0, c * k, c * k);
    const tourne = symboles[i] == null;
    const s = symboles[i] ?? NOMS[Math.floor(temps * 18 + i * 2) % NOMS.length];
    const dy = tourne ? Math.floor((temps * 60 * k) % (c * k)) - (c * k) / 2 : 0;
    const motif = SYMBOLES[s] ?? SYMBOLES.sept;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, y0, c * k, c * k);
    ctx.clip();
    ctx.globalAlpha = tourne ? 0.55 : 1;
    for (let v = 0; v < 7; v++)
      for (let u = 0; u < 7; u++) {
        const t = motif[v][u];
        if (t === '.') continue;
        ctx.fillStyle = TONS[t];
        ctx.fillRect(bx + (2 + u) * k, y0 + (2 + v) * k + dy, k, k);
      }
    ctx.restore();
  }
  if (gagne && Math.floor(temps * 8) % 2) {
    ctx.fillStyle = gagne;
    ctx.fillRect(x0 - 2, y0 - 2, l + 4, 1);
    ctx.fillRect(x0 - 2, y0 + c * k + 1, l + 4, 1);
    ctx.fillRect(x0 - 2, y0 - 2, 1, c * k + 4);
    ctx.fillRect(x0 + l + 1, y0 - 2, 1, c * k + 4);
  }
  return { x: x0 - 2, y: y0 - 2, l: l + 4, h: c * k + 4 };
}

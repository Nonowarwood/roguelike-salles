// Panneaux d'interface façon écran projeté (CONFIG.interface.projection) :
// un fond sombre un peu transparent (on devine le jeu derrière), des lignes
// de balayage vertes très légères et une bande plus claire qui descend
// lentement, comme un écran qui se rafraîchit. Le tour : filet de couleur
// d'un pixel aux coins coupés, cerné de noir (seulement le liseré : le fond
// reste transparent).

export function cadreProjete(ctx, x, y, l, h, bord, P, temps = performance.now() / 1000) {
  const encre = '#0a070d';
  // Liseré noir autour du filet, coins coupés compris
  ctx.fillStyle = encre;
  ctx.fillRect(x + 1, y - 1, l - 2, 1);
  ctx.fillRect(x + 1, y + h, l - 2, 1);
  ctx.fillRect(x - 1, y + 1, 1, h - 2);
  ctx.fillRect(x + l, y + 1, 1, h - 2);
  for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + l - 1, y], [x + l - 2, y], [x + l - 1, y + 1], [x, y + h - 1], [x + 1, y + h - 1], [x, y + h - 2], [x + l - 1, y + h - 1], [x + l - 2, y + h - 1], [x + l - 1, y + h - 2]]) ctx.fillRect(cx, cy, 1, 1);
  // Fond transparent, lignes de balayage, bande qui descend
  const ix = x + 1;
  const iy = y + 1;
  const il = l - 2;
  const ih = h - 2;
  ctx.fillStyle = `rgba(8, 11, 13, ${P.opacite})`;
  ctx.fillRect(ix, iy, il, ih);
  ctx.fillStyle = P.couleur;
  ctx.globalAlpha = P.lignes;
  for (let yy = iy + 1; yy < iy + ih; yy += 2) ctx.fillRect(ix, yy, il, 1);
  const u = (temps % P.balayage) / P.balayage;
  const haut = 8;
  const by = Math.round(iy - haut + u * (ih + haut));
  for (let k = 0; k < haut; k++) {
    const yy = by + k;
    if (yy < iy || yy >= iy + ih) continue;
    ctx.globalAlpha = P.bande * Math.sin(((k + 0.5) / haut) * Math.PI);
    ctx.fillRect(ix, yy, il, 1);
  }
  ctx.globalAlpha = 1;
  // Le filet, aux coins coupés
  ctx.fillStyle = bord;
  ctx.fillRect(x + 2, y, l - 4, 1);
  ctx.fillRect(x + 2, y + h - 1, l - 4, 1);
  ctx.fillRect(x, y + 2, 1, h - 4);
  ctx.fillRect(x + l - 1, y + 2, 1, h - 4);
  for (const [cx, cy] of [[x + 1, y + 1], [x + l - 2, y + 1], [x + 1, y + h - 2], [x + l - 2, y + h - 2]]) ctx.fillRect(cx, cy, 1, 1);
}

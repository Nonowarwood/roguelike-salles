// Le vent dans l'herbe : de combien de pixels penche le haut d'une touffe, à un
// endroit et à un instant donnés. Ce module ne dessine rien (il tourne aussi
// sans navigateur) ; dessin.js choisit l'image de la touffe d'après `pencher`.
//
// Trois choses s'additionnent :
//  - un balancement doux, décalé selon la position (l'herbe ne bouge pas d'un bloc) ;
//  - des rafales : des bandes qui traversent le pré dans le sens du vent, où
//    les touffes se couchent et attrapent la lumière ;
//  - les personnages, qui écartent l'herbe autour de leurs pieds.
//
// Les positions sont en pixels du sol (1 = 1 pixel de tuile), le temps en secondes.

export function creerVent(v) {
  const dx = Math.cos(v.direction);
  const dy = Math.sin(v.direction);
  const r = v.rafales;

  // Force d'une rafale en (x, y) à l'instant t, entre 0 et 1.
  function rafale(x, y, t) {
    const long = x * dx + y * dy; // le long du vent
    const travers = -x * dy + y * dx;
    const phase = long / r.ecart - (t * r.vitesse) / r.ecart;
    const n = Math.floor(phase);
    const u = phase - n; // 0 → 1 entre deux rafales
    if (u > r.largeur) return 0;
    // Chaque rafale a sa propre forme en travers : des trouées, pas des lignes droites.
    const forme = 0.5 + 0.5 * Math.sin(travers * r.ondulation + n * 2.39) * Math.sin(travers * r.ondulation * 0.37 + n * 1.13);
    return Math.sin((Math.PI * u) / r.largeur) * forme;
  }

  // Penchée de la touffe (en pixels, signée : + = dans le sens du vent sur x)
  // et si elle attrape la lumière. `pieds` : [x, y, rayon] des personnages.
  function pencher(x, y, t, pieds) {
    const b = v.balancement;
    const doux = Math.sin(t * b.vitesse + x * 0.045 + y * 0.025) * 0.7 + Math.sin(t * b.vitesse * 1.7 + x * 0.11 - y * 0.07) * 0.3;
    const g = rafale(x, y, t);
    let p = v.biais + doux * b.force + g * r.force * Math.sign(dx || 1);
    for (let k = 0; k < pieds.length; k += 3) {
      const ex = x - pieds[k];
      const ey = y - pieds[k + 1];
      const R = pieds[k + 2];
      if (ex * ex + ey * ey >= R * R) continue;
      const d = Math.sqrt(ex * ex + ey * ey);
      const pousse = (1 - d / R) * v.ecarter;
      p += ex >= 0 ? pousse : -pousse;
    }
    return { penche: p, lumiere: g > r.lumiere };
  }

  return { pencher, rafale };
}

// La caisse de munitions (CONFIG.munitions) : elle recharge n'importe quelle
// arme, alors elle montre toutes les boîtes du pack « Free guns pixel art »
// tour à tour. Elle tourne sur elle-même comme une carte : elle s'amincit
// jusqu'à n'être plus qu'un trait, change de boîte, puis se rouvre.
//
// creerBoites(img, cfg) rend boite(t) : l'image à dessiner à l'instant t
// (secondes), tirée d'un cache (une image par boîte et par largeur).

const PAS = 5; // largeurs gardées pendant le tour (1/5, 2/5… de la boîte)

export function creerBoites(img, cfg) {
  const M = cfg.munitions;
  const cache = new Map();
  function aminci(nom, k) {
    const im = img.munitions[nom];
    if (k >= PAS) return im;
    const cle = `${nom}|${k}`;
    let c = cache.get(cle);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((im.width * k) / PAS));
      c.height = im.height;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(im, 0, 0, c.width, c.height);
      cache.set(cle, c);
    }
    return c;
  }
  return function boite(t) {
    const tour = t / M.tour;
    const i = Math.floor(tour);
    const f = tour - i;
    const nom = M.boites[((i % M.boites.length) + M.boites.length) % M.boites.length];
    // (sur les bords du tour, elle est de profil : elle s'amincit puis se rouvre)
    const ouverte = Math.min(1, f / M.bascule, (1 - f) / M.bascule);
    return aminci(nom, Math.max(1, Math.round(ouverte * PAS)));
  };
}

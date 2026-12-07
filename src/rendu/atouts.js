// Les cartes d'atout (jeu/atouts.js) : chaque atout est une carte du paquet
// « Pixelated Deck » (public/sprites/cartes/cartes.png, scripts/extraire-cartes.py),
// CONFIG.atouts.liste[ref].carte : 1 à 52 (trèfle, cœur, pique, carreau ; as →
// roi) ou 'joker'.
//  - grande(ref) : la carte telle quelle (48 × 64), quand on la regarde de près ;
//  - carte(ref) : réduite de moitié (24 × 32) en gardant l'encre, posée au
//    sol et dans le HUD ;
//  - dos(grand) : le dos, en grand ou réduit ;
//  - mini(ref) : le coin de la carte (sa valeur et sa couleur) en pleine
//    résolution, sur une petite carte blanche (16 × 21) — plus utilisée.

const L = 48;
const H = 64;
const BLANC = '#f2f2f2';
const OMBRE = '#d2d7d3';
const BORD = '#0a070d';

export function creerRenduAtouts(cfg, planche) {
  const cache = new Map();
  const memo = (cle, f) => {
    if (!cache.has(cle)) cache.set(cle, f());
    return cache.get(cle);
  };
  // Case de la carte dans la planche
  const caseDe = (carte) => (carte === 'joker' ? [13, 0] : carte === 'dos' ? [13, 1] : [(carte - 1) % 13, Math.floor((carte - 1) / 13)]);
  const carteDe = (ref) => cfg.atouts.liste[ref]?.carte ?? 'dos';
  function decouper(carte, l, h) {
    const [c, r] = caseDe(carte);
    const k = document.createElement('canvas');
    k.width = l;
    k.height = h;
    const g = k.getContext('2d');
    g.imageSmoothingEnabled = false; // (réduite au plus proche : nette)
    g.drawImage(planche, c * L, r * H, L, H, 0, 0, l, h);
    return k;
  }

  // Réduite de moitié en gardant l'encre : de chaque carré de 2 × 2 pixels,
  // le plus sombre (un pixel sur deux sauterait les chiffres et les figures)
  function reduire(carte) {
    const src = decouper(carte, L, H).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, L, H).data;
    const k = document.createElement('canvas');
    k.width = L / 2;
    k.height = H / 2;
    const g = k.getContext('2d');
    const im = g.createImageData(L / 2, H / 2);
    for (let y = 0; y < H / 2; y++)
      for (let x = 0; x < L / 2; x++) {
        let best = -1;
        let lmin = 1e9;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const o = ((2 * y + dy) * L + 2 * x + dx) * 4;
          if (src[o + 3] < 128) continue;
          const l = src[o] * 0.3 + src[o + 1] * 0.55 + src[o + 2] * 0.15;
          if (l < lmin) {
            lmin = l;
            best = o;
          }
        }
        if (best < 0) continue;
        const d = (y * (L / 2) + x) * 4;
        for (let c = 0; c < 4; c++) im.data[d + c] = src[best + c];
      }
    g.putImageData(im, 0, 0);
    return k;
  }

  const grande = (ref) => memo(`g${ref}`, () => decouper(carteDe(ref), L, H));
  const carte = (ref) => memo(`p${ref}`, () => reduire(carteDe(ref)));
  const dos = (grand) => memo(grand ? 'dosG' : 'dosP', () => (grand ? decouper('dos', L, H) : reduire('dos')));
  const mini = (ref) =>
    memo(`m${ref}`, () => {
      const k = document.createElement('canvas');
      k.width = 16;
      k.height = 21;
      const g = k.getContext('2d');
      // Petite carte : contour sombre, coins coupés, blanc ombré en bas
      g.fillStyle = BORD;
      g.fillRect(1, 0, 14, 21);
      g.fillRect(0, 1, 16, 19);
      g.fillStyle = OMBRE;
      g.fillRect(1, 1, 14, 19);
      g.fillStyle = BLANC;
      g.fillRect(1, 1, 14, 18);
      // Le coin de la carte : valeur (x 4 à 15, y 4 à 12) et couleur (y 13 à 19)
      const [c, r] = caseDe(carteDe(ref));
      g.drawImage(planche, c * L + 4, r * H + 4, 12, 16, 2, 2, 12, 16);
      return k;
    });
  return { grande, carte, dos, mini };
}

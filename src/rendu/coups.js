// Les « coups » de texte de l'interface : un mot qui claque à l'écran
// quand il se passe quelque chose (salle vidée, main de poker, mise gagnée
// ou perdue, chargeur vide…), de travers, puis repart. Chacun est composé
// en pixels du jeu dans sa petite toile (une plaque noire en biais, une
// ombre de couleur décalée, des éclats qui en partent, le mot en lettres
// découpées : chacune un peu décalée, certaines inversées dans une case de
// couleur, et le sous-titre sur un ruban), posée par-dessus le jeu et
// animée par le navigateur (entrée en grand avec dépassement, tenue, sortie
// en glissant) : nette à la résolution de l'écran, même tournée.
// CONFIG.interface.coups.

import { lettresNettes, texteNet } from './texte.js';

const ENCRE = '#0a070d';
// Un hasard fixe (le même mot se découpe toujours pareil)
const hasard = (n) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Parallélogramme en marches d'un pixel : chaque rangée décalée de `pente`
// px par rangée en remontant (le haut part vers la droite)
export function biais(g, x, y, l, h, pente, couleur) {
  g.fillStyle = couleur;
  for (let r = 0; r < h; r++) g.fillRect(Math.round(x + (h - 1 - r) * pente), y + r, l, 1);
}

export function creerCoups(toile, cfg) {
  const C = cfg.interface.coups;
  const calque = document.createElement('div');
  calque.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none';
  const menu = document.getElementById('menu');
  (menu?.parentNode ?? document.body).insertBefore(calque, menu);
  const vivants = [];
  let opacite = 1;

  // Compose le coup : → toile (pixels du jeu)
  function composer(texte, sous, couleur, k) {
    const mot = lettresNettes(texte, '#ffffff', ENCRE, 'codec');
    const pente = 0.35;
    const pad = 5 * k;
    const lm = mot.largeur * k;
    const hm = mot.hauteur * k;
    const ruban = sous ? texteNet(sous, ENCRE, couleur, 'hud') : null;
    const W = lm + pad * 2 + hm * pente + 60;
    const H = hm + pad + (ruban ? ruban.height + 8 : 4) + 10 + 3 * k;
    const c = document.createElement('canvas');
    c.width = Math.ceil(W);
    c.height = Math.ceil(H);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const x0 = 30;
    const y0 = 6 + 3 * k; // (la place de la lettrine, qui dépasse en haut)
    const hp = hm + pad;
    const lp = lm + pad * 2;
    // Éclats : des traits en biais qui jaillissent des deux bouts de la plaque
    for (let i = 0; i < 6; i++) {
      const gauche = i < 3;
      const long = 8 + Math.round(hasard(i * 7.7 + texte.length) * 16);
      const ly = y0 + Math.round(hasard(i * 3.1 + 2) * (hp - 2));
      const lx = gauche ? x0 - long + 4 - Math.round(hasard(i * 5.3) * 10) : x0 + lp + hp * pente - 4 + Math.round(hasard(i * 5.3) * 10);
      biais(g, lx, ly, long, i % 3 === 1 ? 1 : 2, 1.2, i % 2 ? couleur : '#ffffff');
    }
    // L'ombre de couleur, décalée, puis la plaque noire
    biais(g, x0 + 4, y0 + 4, lp, hp, pente, couleur);
    biais(g, x0, y0, lp, hp, pente, ENCRE);
    // Le mot : lettres décalées, une sur trois ou quatre inversée
    const inverse = lettresNettes(texte, ENCRE, couleur, 'codec');
    // (la première, en lettrine : plus grande, elle dépasse de la plaque par le haut)
    mot.lettres.forEach((Lt, n) => {
      const h = hasard(Lt.i + texte.length * 0.37);
      const kl = n === 0 ? k + 1 : k;
      const dy = n === 0 ? -k : Math.round((h - 0.5) * 3) * k;
      const lx = x0 + pad + Lt.x * k + Math.round(hp * pente * 0.5) - (n === 0 ? Lt.image.width : 0);
      const ly = y0 + Math.round(pad / 2) + dy - (kl - k) * Lt.image.height + k;
      const lw = Lt.image.width * kl;
      const lh = Lt.image.height * kl;
      if (h > 0.72) {
        g.fillStyle = couleur;
        g.fillRect(lx - k, ly - k, lw + 2 * k, lh + 2 * k);
        g.drawImage(inverse.lettres[n].image, lx, ly, lw, lh);
      } else g.drawImage(Lt.image, lx, ly, lw, lh);
    });
    // Le sous-titre, sur un ruban de couleur en biais, sous la plaque à droite
    if (ruban) {
      const rx = x0 + lp - ruban.width - 2;
      const ry = y0 + hp + 1;
      biais(g, rx - 4, ry, ruban.width + 8, ruban.height + 3, 0.6, ENCRE);
      biais(g, rx - 5, ry - 1, ruban.width + 8, ruban.height + 3, 0.6, couleur);
      g.drawImage(ruban, rx, ry + 1);
    }
    return c;
  }

  // Lance un coup : { texte, sous, couleur, ou: 'centre' | 'arme', echelle }
  function lancer({ texte, sous = null, couleur = cfg.interface.vert, ou = 'centre', echelle = null }) {
    const P = C[ou];
    // (un nouveau coup au même endroit chasse le précédent)
    for (const v of vivants) if (v.ou === ou && v.t < v.duree - C.sortie) v.t = v.duree - C.sortie;
    const k = echelle ?? P.echelle;
    const im = composer(texte, sous, couleur, k);
    im.style.cssText = 'position:absolute;left:0;top:0;image-rendering:pixelated;pointer-events:none;opacity:0';
    calque.appendChild(im);
    vivants.push({ im, ou, t: 0, duree: P.duree, angle: P.angle + (hasard(texte.length) - 0.5) * 0.06, P });
  }

  // Chaque image : leur place et leur mouvement (L, Hh : taille du jeu)
  function maj(dt, L, Hh) {
    const r = toile.getBoundingClientRect();
    const px = r.width / L;
    for (let i = vivants.length - 1; i >= 0; i--) {
      const v = vivants[i];
      v.t += dt;
      if (v.t >= v.duree) {
        v.im.remove();
        vivants.splice(i, 1);
        continue;
      }
      const { im, P } = v;
      const w = im.width * px;
      const h = im.height * px;
      const cx = r.left + P.place[0] * L * px;
      const cy = r.top + P.place[1] * Hh * px;
      // Entrée : de grand et plus tourné à sa taille, avec un dépassement ;
      // sortie : il file vers la droite en se penchant
      const e = Math.min(1, v.t / C.entree);
      const rebond = 1 + 2.70158 * Math.pow(e - 1, 3) + 1.70158 * Math.pow(e - 1, 2); // (ease-out-back)
      const s = C.depart + (1 - C.depart) * rebond;
      const rot = v.angle + (1 - e) * C.tour;
      const o = Math.max(0, (v.t - (v.duree - C.sortie)) / C.sortie);
      const dx = o * o * w * 0.8;
      const sk = -o * 0.4;
      im.style.width = `${w.toFixed(1)}px`;
      im.style.height = `${h.toFixed(1)}px`;
      im.style.transform = `translate(${(cx - w / 2 + dx).toFixed(1)}px,${(cy - h / 2).toFixed(1)}px) rotate(${rot.toFixed(4)}rad) skewX(${sk.toFixed(3)}rad) scale(${s.toFixed(3)})`;
      im.style.opacity = String(Math.min(1, e * 3) * (1 - o) * opacite);
    }
  }

  return {
    lancer,
    maj,
    // (main.js, par rendu.panneauOpacite) : cachés sous les menus
    opacite(o) {
      opacite = o;
    },
  };
}

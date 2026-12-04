// Touches dessinées avec « Simple Keys » (@beamedeighth) : chaque touche du
// pack existe relâchée et enfoncée, en sombre et en clair
// (public/sprites/touches, scripts/extraire-touches.py). Quand le pack n'a pas
// la touche (souris, F1, Échap…), on étire une touche vide à la bonne largeur
// et on écrit son nom avec les lettres du pack (police de 5 px).

// event.code → touche du pack
import { texteNet } from './texte.js';

const SPRITES = {
  ArrowUp: 'ARROWUP',
  ArrowDown: 'ARROWDOWN',
  ArrowLeft: 'ARROWLEFT',
  ArrowRight: 'ARROWRIGHT',
  Space: 'SPACE',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  AltLeft: 'ALT',
  AltRight: 'ALTGR',
  Tab: 'TAB',
  CapsLock: 'CAPS',
  Backspace: 'BACKSPACE',
};
// caractère affiché → touche du pack
const SIGNES = { '<': 'LESSTHAN', '>': 'GREATERTHAN', '?': 'QUESTIONMARK', ':': 'COLON', '~': 'TILDE', '|': 'PIPE', "'": 'QUOTE' };
const ENCRE = { sombre: '#f2f0e5', clair: '#45444f' }; // couleur des lettres sur les touches

// En jeu et dans les listes, une touche s'écrit simplement avec notre police
// (MGS1 HUD) : son nom en vert dans un petit cadre ; enfoncée, en négatif.
// (Les images du pack ne servent plus qu'au grand clavier de l'écran TOUCHES.)
const etiquettes = new Map();
export function etiquetteTouche(nom, vert, enfonce = false, attenue = false) {
  const cle = `${nom}|${vert}|${enfonce}|${attenue}`;
  if (etiquettes.has(cle)) return etiquettes.get(cle);
  const fond = '#0a0e10';
  const t = texteNet(nom || ' ', enfonce ? fond : attenue ? '#56636a' : vert, enfonce ? vert : fond, 'hud');
  const c = document.createElement('canvas');
  c.width = Math.max(11, t.width + 4);
  c.height = t.height + 4;
  const g = c.getContext('2d');
  g.fillStyle = '#05080a';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = enfonce ? vert : attenue ? '#2e373b' : '#5d686c';
  g.fillRect(1, 1, c.width - 2, c.height - 2);
  g.fillStyle = enfonce ? vert : fond;
  g.fillRect(2, 2, c.width - 4, c.height - 4);
  g.drawImage(t, Math.round((c.width - t.width) / 2), 2);
  etiquettes.set(cle, c);
  return c;
}

export function creerClavier(img, info) {
  const cache = new Map();
  const T = info.touches;
  const P = info.police;

  // Lettres de la police teintes une fois par couleur
  const encres = {};
  for (const [style, couleur] of Object.entries(ENCRE)) {
    const c = document.createElement('canvas');
    c.width = img.police.width;
    c.height = img.police.height;
    const g = c.getContext('2d');
    g.drawImage(img.police, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = couleur;
    g.fillRect(0, 0, c.width, c.height);
    encres[style] = c;
  }

  const largeurTexte = (t) => [...t].reduce((n, ch) => n + (ch === ' ' ? 2 : P[ch] ? P[ch][1] + 1 : 0), 0) - 1;

  function ecrire(g, texte, style, x, y) {
    for (const ch of texte) {
      if (ch === ' ') {
        x += 2;
        continue;
      }
      const p = P[ch];
      if (!p) continue;
      g.drawImage(encres[style], p[0], 0, p[1], 5, x, y, p[1], 5);
      x += p[1] + 1;
    }
  }

  // Une touche : relâchée (enfonce = false) ou enfoncée, sombre ou claire.
  function image(code, nom, clair, enfonce) {
    const style = clair ? 'clair' : 'sombre';
    const cle = `${code}|${nom}|${style}|${enfonce}`;
    let c = cache.get(cle);
    if (c) return c;
    const atlas = img[style];
    const f = enfonce ? 1 : 0;
    let sprite = SPRITES[code] ?? (nom.length === 1 ? (/[A-Z0-9]/.test(nom) ? nom : SIGNES[nom]) : null);
    if (sprite && !T[sprite]) sprite = null;
    c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (sprite) {
      const [y, l, h] = T[sprite];
      c.width = l;
      c.height = Math.min(h, 16);
      g.drawImage(atlas, f * l, y, l, c.height, 0, 0, l, c.height);
    } else {
      // Touche vide étirée : bords gauche et droit gardés, milieu répété
      const [y, l] = T.EMPTY2;
      const bord = 4;
      const texte = [...nom].filter((ch) => ch === ' ' || P[ch]).join('');
      c.width = Math.max(17, bord + largeurTexte(texte) + bord + 1);
      c.height = 16;
      g.drawImage(atlas, f * l, y, bord, 16, 0, 0, bord, 16);
      for (let x = bord; x < c.width - bord; x++) g.drawImage(atlas, f * l + bord, y, 1, 16, x, 0, 1, 16);
      g.drawImage(atlas, f * l + l - bord, y, bord, 16, c.width - bord, 0, bord, 16);
      ecrire(g, texte, style, bord, 3 + f);
    }
    cache.set(cle, c);
    return c;
  }

  // Touche vide « ? » qui clignote pendant qu'on attend une touche
  const attente = (clair, enfonce) => image('?', '?', clair, enfonce);

  return { image, attente };
}

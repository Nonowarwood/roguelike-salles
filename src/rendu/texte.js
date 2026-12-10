// Texte net en basse résolution : la police pixel (Fibberish, 16 px =
// 1 pixel de police par pixel) est dessinée à part, ses bords lissés sont
// tranchés (tout ou rien), puis entourée d'un contour d'un pixel. Gardé en cache.

const cache = new Map();
const MARGE = 6; // place autour du texte : rien ne dépasse du canevas de travail

// Polices : Fibberish par défaut (accents français) ; les polices de Metal
// Gear Solid recréées (MGS1 Fonts, Andrew Gleeson, CC BY-SA 4.0) pour
// l'interface « agent secret ». À 16 px, un pixel de ces polices = un pixel du
// jeu (capitales de 5 px pour hud, 6 px pour codec, chiffres de 7 px pour
// munitions), posées sur leur ligne de base pour tomber juste. Elles n'ont
// ni accents ni minuscules : le texte est mis en capitales sans accents.
export const POLICES = {
  fibberish: { famille: 'Fibberish', base: 'top' },
  hud: { famille: 'MGS1 HUD', base: 'alphabetic', ascii: true },
  codec: { famille: 'MGS1 Codec', base: 'alphabetic', ascii: true },
  munitions: { famille: 'MGS1 Ammo', base: 'alphabetic', ascii: true },
};
// Ce que ces polices n'ont pas : remplacé par ce qui s'en approche
export const enAscii = (t) =>
  t
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[«»“”]/g, '"').replace(/[’‘]/g, "'").replace(/·/g, '•').replace(/…/g, '...').replace(/−/g, '-').replace(/[ \u00a0]/g, ' ')
    .toUpperCase();

// Police des textes qui n'en demandent pas (CONFIG.interface.police)
let parDefaut = 'fibberish';
export function policeParDefaut(p) {
  if (POLICES[p]) parDefaut = p;
}

// Les lettres, déjà en pixels (scripts/atlas-polices.py) : les polices du
// navigateur sont lissées autrement selon le système (Windows ≠ macOS), et
// les textes changeaient d'un ordinateur à l'autre. Avec l'atlas, ils sont
// pareils partout. ATLAS[police] = { im, ascendante, glyphes, crenage } ;
// glyphe = [x, y, l, h (dans l'image), ox, oy (depuis l'origine sur la ligne
// de base), avance].
const ATLAS = {};
export async function chargerPolices(racine) {
  const donnees = await (await fetch(`${racine}/polices/atlas.json`)).json();
  await Promise.all(
    Object.entries(donnees).map(
      ([cle, A]) =>
        new Promise((ok, ko) => {
          const im = new Image();
          im.onload = () => {
            ATLAS[cle] = { ...A, im };
            ok();
          };
          im.onerror = () => ko(new Error(`Police ${cle} introuvable`));
          im.src = `${racine}/polices/${A.image}`;
        }),
    ),
  );
}
const glyphe = (A, ch) => A.glyphes[ch] ?? A.glyphes['?'];
// Largeur du texte (avances et crénage), comme measureText
function mesurer(A, texte) {
  let x = 0;
  let avant = null;
  for (const ch of texte) {
    const G = glyphe(A, ch);
    if (!G) continue;
    if (avant) x += A.crenage[avant + ch] ?? 0;
    x += G[6];
    avant = ch;
  }
  return x;
}

// Le texte en blanc, bords tranchés (tout ou rien), le premier glyphe à (MARGE, MARGE)
function tramer(texte, police = null) {
  const cle = POLICES[police ?? parDefaut] ? (police ?? parDefaut) : 'fibberish';
  const P = POLICES[cle];
  if (P.ascii) texte = enAscii(texte);
  const A = ATLAS[cle];
  const t = document.createElement('canvas');
  const g = t.getContext('2d', { willReadFrequently: true });
  t.width = (A ? mesurer(A, texte) : 0) + 2 * MARGE + 4;
  t.height = 16 + 2 * MARGE;
  if (A) {
    const by = P.base === 'top' ? MARGE + A.ascendante : MARGE + 12; // (ligne de base)
    let x = MARGE;
    let avant = null;
    for (const ch of texte) {
      const G = glyphe(A, ch);
      if (!G) continue;
      if (avant) x += A.crenage[avant + ch] ?? 0;
      if (G[2]) g.drawImage(A.im, G[0], G[1], G[2], G[3], x + G[4], by + G[5], G[2], G[3]);
      x += G[6];
      avant = ch;
    }
  }
  const img = g.getImageData(0, 0, t.width, t.height);
  const b = { x0: t.width, x1: -1, y0: t.height, y1: -1 };
  for (let i = 0; i < img.data.length; i += 4) {
    const a = img.data[i + 3] >= 110 ? 255 : 0;
    img.data[i + 3] = a;
    if (!a) continue;
    const x = (i / 4) % t.width;
    const y = Math.floor(i / 4 / t.width);
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  g.putImageData(img, 0, 0);
  if (b.x1 < 0) Object.assign(b, { x0: MARGE, x1: MARGE, y0: MARGE, y1: MARGE });
  return { t, b, mesure: (s) => (A ? mesurer(A, s) : 0) };
}

// Recadre (x0, y0, l, h) de la trame, recolore et entoure d'un contour d'un pixel
function habiller(t, x0, y0, l, h, couleur, contour) {
  const forme = document.createElement('canvas');
  forme.width = l;
  forme.height = h;
  forme.getContext('2d').drawImage(t, -x0, -y0);
  const teindre = (col) => {
    const k = document.createElement('canvas');
    k.width = l;
    k.height = h;
    const kg = k.getContext('2d');
    kg.drawImage(forme, 0, 0);
    kg.globalCompositeOperation = 'source-in';
    kg.fillStyle = col;
    kg.fillRect(0, 0, l, h);
    return k;
  };
  const c = document.createElement('canvas');
  c.width = l + 2;
  c.height = h + 2;
  const cg = c.getContext('2d');
  if (contour) {
    const o = teindre(contour);
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]]) cg.drawImage(o, dx, dy);
  }
  cg.drawImage(teindre(couleur), 1, 1);
  return c;
}

function garder(cle, v) {
  if (cache.size > 800) cache.delete(cache.keys().next().value);
  cache.set(cle, v);
  return v;
}

export function texteNet(texte, couleur = '#f1e6cf', contour = '#0a070d', police = null) {
  police ??= parDefaut;
  const cle = `${texte}|${couleur}|${contour}|${police}`;
  const c = cache.get(cle);
  if (c) return c;
  const { t, b } = tramer(texte, police);
  return garder(cle, habiller(t, b.x0, b.y0, b.x1 - b.x0 + 1, b.y1 - b.y0 + 1, couleur, contour));
}

// Le même, sur une ligne de hauteur fixe (celle de la police, accents et
// jambages compris) : tous les textes d'une police ont alors la même hauteur
// et la même ligne de base, quelles que soient leurs lettres (« ennemi »,
// sans hampe, ne remonte pas plus haut que « Boutique »). Pour la casse
// mixte (l'écran de l'ordinateur, rendu/ordi-os.js).
const cadres = {};
function cadreVertical(police) {
  if (cadres[police]) return cadres[police];
  const { b } = tramer('ÉÀÇÂÊbdfghjklpqtyŒ|', police);
  const cle = POLICES[police] ? police : 'fibberish';
  if (ATLAS[cle]) cadres[police] = [b.y0, b.y1]; // (pas avant que l'atlas soit là)
  return [b.y0, b.y1];
}
export function texteLigne(texte, couleur = '#f1e6cf', contour = '#0a070d', police = null) {
  police ??= parDefaut;
  const cle = `ligne|${texte}|${couleur}|${contour}|${police}`;
  const c = cache.get(cle);
  if (c) return c;
  const [y0, y1] = cadreVertical(police);
  const { t, b } = tramer(texte, police);
  return garder(cle, habiller(t, b.x0, y0, b.x1 - b.x0 + 1, y1 - y0 + 1, couleur, contour));
}

// Le même texte, lettre par lettre : chaque lettre est une image entière
// (rien de coupé), toutes dans le cadre vertical du mot (même ligne de base,
// accents compris), avec sa place x dans le mot. Pour les animer une à une.
// → { largeur, hauteur, lettres: [{ image, x, i }] } (les espaces sont sautés)
export function lettresNettes(texte, couleur = '#f1e6cf', contour = '#0a070d', police = null) {
  police ??= parDefaut;
  const cle = `L|${texte}|${couleur}|${contour}|${police}`;
  const c = cache.get(cle);
  if (c) return c;
  if (POLICES[police]?.ascii) texte = enAscii(texte);
  const mot = tramer(texte, police);
  const B = mot.b;
  const h = B.y1 - B.y0 + 1;
  const chars = [...texte];
  const lettres = [];
  let avant = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const dx = mot.mesure(avant); // avance du début du mot à cette lettre
    avant += ch;
    if (ch.trim() === '') continue;
    const { t, b } = tramer(ch, police);
    lettres.push({ image: habiller(t, b.x0, B.y0, b.x1 - b.x0 + 1, h, couleur, contour), x: Math.round(dx) + b.x0 - B.x0, i });
  }
  return garder(cle, { largeur: B.x1 - B.x0 + 3, hauteur: h + 2, lettres });
}

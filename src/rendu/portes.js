// Portes des salles (jeu/etage.js), dessinées sur les murs, en coordonnées du
// monde (le sol va de (0, 0) à (W, H)). Chaque porte est une embrasure
// sombre dans son cadre de pierre (doré pour la porte dorée), fermée par une
// grille qui coulisse. Au-dessus, une petite plaque dit où elle mène
// (« ? » tant que ce n'est pas révélé ; une clé sur la porte d'un coffre,
// visible même fermée). Aussi : les objets à ramasser (dont la clé, du pack
// « Key Items 16x16 ») et les bulles des ennemis.

import { PORTE } from '../jeu/etage.js';

function motif(lignes, couleurs) {
  const c = document.createElement('canvas');
  c.width = Math.max(...lignes.map((l) => l.length));
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) => {
    for (let x = 0; x < l.length; x++) {
      if (!couleurs[l[x]]) continue;
      g.fillStyle = couleurs[l[x]];
      g.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

const NOIR = '#0a070d';
// Plaques : icône 7 × 7 sur fond sombre (9 × 9)
const plaque = (lignes, couleur) => {
  const c = motif(['.#######.', ...Array(7).fill('#########'), '.#######.'], { '#': NOIR });
  c.getContext('2d').drawImage(motif(lignes, { o: couleur, w: '#ffffff' }), 1, 1);
  return c;
};
const ICONES = {
  inconnu: plaque(['..ooo..', '.o...o.', '.....o.', '...oo..', '...o...', '.......', '...o...'], '#f1e6cf'),
  combat: plaque(['o.....o', '.o...o.', '..o.o..', '...o...', '..o.o..', 'oo...oo', 'oo...oo'], '#e0566c'),
  tresor: plaque(['.oo.oo.', 'owoo.oo', 'ooooooo', 'ooooooo', '.ooooo.', '..ooo..', '...o...'], '#ff7aa2'),
  or: plaque(['...o...', '..ooo..', 'ooooooo', '.ooooo.', '..ooo..', '.oo.oo.', 'oo...oo'], '#f4d58d'),
  boss: plaque(['o..o..o', 'o.ooo.o', 'ooooooo', 'ooooooo', 'ooooooo', '.......', 'ooooooo'], '#b48ee0'),
  depart: plaque(['...o...', '..ooo..', '.ooooo.', 'ooooooo', '.o...o.', '.o.o.o.', '.o.o.o.'], '#f1e6cf'),
  escalier: plaque(['......o', '.....oo', '....ooo', '...oooo', '..ooooo', '.oooooo', 'ooooooo'], '#f1e6cf'),
  defi: plaque(['ooooooo', '.o...o.', '..owo..', '...o...', '..o.o..', '.ooooo.', 'ooooooo'], '#ffb347'),
  chef: plaque(['.ooooo.', 'ooooooo', 'o..o..o', 'ooooooo', '.oo.oo.', '.ooooo.', '.o.o.o.'], '#ff4d5e'),
  coffre: plaque(['.ooo...', 'o...o..', 'o...o..', '.oooooo', '....o.o', '....o.o', '.......'], '#c9d1d9'),
  repos: plaque(['oooo...', '..o....', '.o.....', 'oooo...', '....ooo', '.....o.', '....ooo'], '#7dffb0'),
  croupier: plaque(['...o...', '..ooo..', '.ooooo.', 'ooooooo', 'ooooooo', '...o...', '..ooo..'], '#3dbb5a'),
};

// Image entourée d'un liseré blanc d'un pixel (les sprites du terrain)
function avecLisere(im) {
  const c = document.createElement('canvas');
  c.width = im.width + 2;
  c.height = im.height + 2;
  const g = c.getContext('2d');
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(im, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(im, 1, 1);
  return c;
}

const COEUR = motif(['.##.##.', '#ow#oo#', '#ooooo#', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'], { '#': NOIR, o: '#e0566c', w: '#ffd1dc' });
const COEUR_MAX = motif(['.##.##.', '#ow#oo#', '#ooooo#', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'], { '#': NOIR, o: '#f4d58d', w: '#ffffff' });
const JAUGE = motif(['#######', '#wwwww#', '#w.w.w#', '#wwwww#', '#w.w.w#', '#wwwww#', '#######'], { '#': NOIR, w: '#f4d58d', '.': '#7a5214' });

// Grille de barreaux (lignes = barreaux horizontaux), l × h
function grille(l, h, verticale) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  const g = c.getContext('2d');
  if (verticale) {
    for (let x = 1; x < l - 1; x += 5) {
      g.fillStyle = '#2b2433';
      g.fillRect(x, 0, 3, h);
      g.fillStyle = '#6d6378';
      g.fillRect(x + 1, 0, 1, h);
    }
    for (const y of [Math.round(h * 0.3), Math.round(h * 0.7)]) {
      g.fillStyle = '#2b2433';
      g.fillRect(0, y - 1, l, 3);
      g.fillStyle = '#6d6378';
      g.fillRect(0, y, l, 1);
    }
  } else {
    for (let y = 1; y < h - 1; y += 5) {
      g.fillStyle = '#2b2433';
      g.fillRect(0, y, l, 3);
      g.fillStyle = '#6d6378';
      g.fillRect(0, y + 1, l, 1);
    }
  }
  return c;
}

// cle : l'image de la clé (16 × 16)
export function creerRenduPortes(ctx, cle = null) {
  const CLE = cle ? avecLisere(cle) : null;
  // Taille de la salle actuelle (elle change : la planque est plus petite)
  let W = 0;
  let H = 0;
  const taille = (w, h) => {
    W = w;
    H = h;
  };
  const L = PORTE.large;
  const Hp = PORTE.haute;
  const hautPorte = 38; // hauteur de l'embrasure dans la face du mur du haut
  const grilles = { haut: grille(L, hautPorte, true), bas: grille(L, 18, true), cote: grille(16, Hp, false) };

  // Rectangle de l'embrasure et du cadre selon le côté (p.pos : son milieu,
  // en px le long du côté)
  const zone = (cote, q) =>
    ({
      haut: { x: q - L / 2, y: -hautPorte, l: L, h: hautPorte },
      bas: { x: q - L / 2, y: H, l: L, h: 18 },
      gauche: { x: -16, y: q - Hp / 2, l: 16, h: Hp },
      droite: { x: W, y: q - Hp / 2, l: 16, h: Hp },
    })[cote];

  function dessinerPorte(p, temps) {
    const q = p.pos;
    const z = zone(p.cote, q);
    const pierre = p.doree ? ['#f4d58d', '#b07f2a'] : ['#cbbd9a', '#5a4a3c'];
    // Cadre
    ctx.fillStyle = pierre[1];
    if (p.cote === 'haut') ctx.fillRect(z.x - 4, z.y - 4, z.l + 8, z.h + 4);
    else if (p.cote === 'bas') ctx.fillRect(z.x - 4, z.y, z.l + 8, z.h);
    else ctx.fillRect(z.x, z.y - 4, z.l, z.h + 8);
    ctx.fillStyle = pierre[0];
    if (p.cote === 'haut') ctx.fillRect(z.x - 3, z.y - 3, z.l + 6, z.h + 3);
    else if (p.cote === 'bas') ctx.fillRect(z.x - 3, z.y, z.l + 6, z.h);
    else ctx.fillRect(z.x, z.y - 3, z.l, z.h + 6);
    // Embrasure sombre (en voûte pour celle du haut), un peu plus claire vers la salle
    ctx.fillStyle = NOIR;
    ctx.fillRect(z.x, z.y, z.l, z.h);
    if (p.cote === 'haut') {
      ctx.fillStyle = pierre[0];
      ctx.fillRect(z.x, z.y, 3, 1);
      ctx.fillRect(z.x, z.y + 1, 1, 2);
      ctx.fillRect(z.x + z.l - 3, z.y, 3, 1);
      ctx.fillRect(z.x + z.l - 1, z.y + 1, 1, 2);
      ctx.fillStyle = '#1d1620';
      ctx.fillRect(z.x, z.y + z.h - 6, z.l, 6);
    } else {
      ctx.fillStyle = '#1d1620';
      if (p.cote === 'bas') ctx.fillRect(z.x, z.y, z.l, 4);
      if (p.cote === 'gauche') ctx.fillRect(z.x + z.l - 4, z.y, 4, z.h);
      if (p.cote === 'droite') ctx.fillRect(z.x, z.y, 4, z.h);
    }
    // Grille : descend pour fermer, remonte pour ouvrir
    const ferme = 1 - p.ouverture;
    if (ferme > 0.01) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(z.x, z.y, z.l, z.h);
      ctx.clip();
      const gr = p.cote === 'haut' ? grilles.haut : p.cote === 'bas' ? grilles.bas : grilles.cote;
      ctx.drawImage(gr, z.x, Math.round(z.y - z.h * (1 - ferme)));
      ctx.restore();
    }
    // Plaque : où elle mène (celle d'une porte fermée à clé : toujours)
    if (!p.entree && (p.ouverture > 0.05 || p.verrou)) {
      const ic = ICONES[p.revelee ? p.sorte : 'inconnu'] ?? ICONES.inconnu;
      const bob = Math.round(Math.sin(temps * 3 + z.x) * 1);
      const pos = { haut: [q, -hautPorte - 10], bas: [q + L / 2 + 11, H + 9], gauche: [-8, q - Hp / 2 - 10], droite: [W + 8, q - Hp / 2 - 10] }[p.cote];
      ctx.globalAlpha = p.verrou ? 1 : Math.min(1, p.ouverture * 2);
      ctx.drawImage(ic, Math.round(pos[0] - 4), Math.round(pos[1] - 4) + bob);
      ctx.globalAlpha = 1;
      // Paillettes autour de la porte dorée
      if (p.doree && Math.floor(temps * 6 + z.x) % 3 === 0) {
        ctx.fillStyle = '#ffffff';
        const a = temps * 2.3 + z.y;
        ctx.fillRect(Math.round(z.x + z.l / 2 + Math.cos(a) * (z.l / 2 + 4)), Math.round(z.y + z.h / 2 + Math.sin(a * 1.3) * (z.h / 2 + 3)), 1, 1);
      }
    }
  }

  // Objets à ramasser : ils flottent au-dessus de leur ombre
  function dessinerObjet(o) {
    const im = o.sorte === 'cle' ? CLE : o.sorte === 'coeur' ? COEUR : o.sorte === 'coeurMax' ? COEUR_MAX : JAUGE;
    if (!im) return;
    const z = 3 + Math.sin(o.t * 3) * 2 + (o.haut ?? 0);
    ctx.fillStyle = 'rgba(10,7,13,0.35)';
    ctx.fillRect(Math.round(o.x - 3), Math.round(o.y), 7, 2);
    const k = o.sorte === 'coeurMax' ? 2 : 1;
    ctx.drawImage(im, Math.round(o.x - (im.width * k) / 2), Math.round(o.y - z - im.height * k), im.width * k, im.height * k);
  }

  return { dessinerPorte, dessinerObjet, taille, cle: CLE };
}

// Bulle des ennemis (rayon r), en pixels
const bulles = new Map();
export function imageBulle(r, couleur, coeur) {
  const cle = `${r}|${couleur}`;
  if (bulles.has(cle)) return bulles.get(cle);
  const t = 2 * r + 3;
  const c = document.createElement('canvas');
  c.width = c.height = t;
  const g = c.getContext('2d');
  const disque = (rr, col) => {
    g.fillStyle = col;
    for (let y = -rr; y <= rr; y++) {
      const l = Math.floor(Math.sqrt(rr * rr - y * y + rr * 0.6));
      g.fillRect(r + 1 - l, r + 1 + y, 2 * l + 1, 1);
    }
  };
  disque(r + 1, NOIR);
  disque(r, couleur);
  disque(Math.max(1, r - 2), coeur);
  g.fillStyle = '#ffffff';
  g.fillRect(r, r - 1, 1, 1);
  bulles.set(cle, c);
  return c;
}

// Cœurs de vie (interface)
export const COEURS = {
  plein: motif(['.##.##.', '#ow#oo#', '#ooooo#', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'], { '#': NOIR, o: '#e0566c', w: '#ffd1dc' }),
  vide: motif(['.##.##.', '#oo#oo#', '#ooooo#', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'], { '#': NOIR, o: '#3b2f46' }),
};

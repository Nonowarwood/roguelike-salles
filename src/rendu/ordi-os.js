// L'écran de l'ordinateur de la planque (rendu/ordi.js) : Planque-OS, un
// vieil OS à phosphore vert, de la famille du rapport de fin de partie
// (rendu/bilan.js). Une barre en haut (le service ouvert ; à droite Partie,
// Éteindre, le compte, l'heure), les icônes des services à gauche, une
// fenêtre à la fois :
//  - Boutique : le catalogue de la planque, en fiches (image, nom, prix) ;
//    une commande tombe du plafond, dans un carton, quand on se lève
//    (jeu/ordi.js) ;
//  - Atelier : les armes de la mallette, niveau par niveau, et le couteau ;
//  - Machine à sous : les rouleaux, la mise, ce que paie chaque issue ; les
//    gains vont sur le compte ;
//  - Croupier : la main de l'équipe, une carte à défausser contre une neuve ;
// Partie : la caméra passe au ThinkPad, qui montre les chiffres de la partie
// (dessinerStats) ; Éteindre : on se lève.
// Les cartes distribuées (croupier, jackpot) s'ouvrent par-dessus tout, dans
// une boîte de dialogue : on en prend une.
//
// Lisible d'abord : la police Fibberish (le double des capitales de 5 px du
// HUD), en casse mixte et avec ses accents, sur une ligne de hauteur fixe
// (texteLigne) ; les icônes, la souris et les traits à la même échelle
// qu'elle ; un balayage léger.
//
// Dessin en mode immédiat : chaque image redessine tout et note les zones
// cliquables ; clic(x, y) rend ce qu'il faut faire. Les images du jeu
// (articles, armes, cartes, rouleaux) passent au vert du phosphore
// (CONFIG.ordi.teinte).

import { texteLigne } from './texte.js';
import { dessinerRouleaux } from './rouleaux.js';
import { postes, cartesAChoisir } from '../jeu/ordi.js';
import { prixNiveau } from '../jeu/planque.js';
import { cartesEquipe, nomCarte, prixTable, donneEnCours } from '../jeu/croupier.js';
import { miseMachine } from '../jeu/machine.js';
import { mainEquipe } from '../jeu/atouts.js';
import { prixReparation } from '../jeu/couteau.js';
import { bilanPartie } from '../jeu/bilan.js';

// Le phosphore (comme rendu/bilan.js) : fond, lueur, libellés éteints,
// texte, mises en valeur, l'éclat
export const FOND = '#03120a';
const LUEUR = '#0b3a1f';
const SOMBRE = '#1a7444';
const MOYEN = '#3ad374';
const CLAIR = '#c4ffd8';
const ECLAT = '#eafff1';

const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const heure = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Le texte du phosphore : Fibberish, sur une ligne de hauteur fixe (même
// ligne de base pour tous les mots), sans contour (le fond est uni)
const POLICE = 'fibberish';
const txt = (texte, couleur = CLAIR) => texteLigne(texte, couleur, null, POLICE);
// Ce que la config écrit en capitales (atouts, issues de la machine, zones,
// mains, cartes) : en phrase, comme le reste de l'écran, avec les accents
// que les capitales avaient laissé tomber
const ACCENTS = { electrique: 'électrique', avidite: 'avidité', derniere: 'dernière', gachette: 'gâchette', armee: 'armée', gardes: 'gardés', trefle: 'trèfle', coeur: 'cœur', elite: 'élite', elites: 'élites', xl: 'XL' };
const phrase = (s) => {
  s = String(s ?? '');
  if (!/[A-ZÀ-Ý]{3,}/.test(s)) return s;
  const p = s.toLowerCase().replace(/[a-zà-ÿœ]+/g, (mot) => ACCENTS[mot] ?? mot);
  return p.charAt(0).toUpperCase() + p.slice(1);
};

// ----- Les images du jeu, au vert du phosphore -----
// (la teinte du vert, la luminosité de l'image ; ses noirs remontés vers la
// lueur, sa forme gardée)
function teindre(g, im, w, h) {
  g.clearRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = false;
  g.drawImage(im, 0, 0, w, h);
  g.globalCompositeOperation = 'color';
  g.fillStyle = MOYEN;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'screen';
  g.fillStyle = LUEUR;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(im, 0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}
const teintes = new WeakMap();
function creerTeinte(actif) {
  const brouillon = document.createElement('canvas');
  const gb = brouillon.getContext('2d');
  return {
    // Une image fixe (gardée)
    fixe(im) {
      if (!actif || !im) return im;
      let c = teintes.get(im);
      if (c) return c;
      c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      teindre(c.getContext('2d'), im, im.width, im.height);
      teintes.set(im, c);
      return c;
    },
    // Une image qui change (à dessiner tout de suite : le brouillon resservira)
    vive(im) {
      if (!actif || !im) return im;
      if (brouillon.width !== im.width || brouillon.height !== im.height) {
        brouillon.width = im.width;
        brouillon.height = im.height;
      }
      teindre(gb, im, im.width, im.height);
      return brouillon;
    },
  };
}

// La flèche de la souris (contour de fond, corps clair)
const FLECHE = ['#.......', '##......', '#C#.....', '#CC#....', '#CCC#...', '#CCCC#..', '#CCCCC#.', '#CCC####', '#C#C#...', '##.#C#..', '....##..'];
const MAIN = ['..##....', '.#CC#...', '.#CC#...', '.#CC###.', '##CCCCC#', '#CCCCCCC#', '#CCCCCCC#', '.#CCCCC#.', '..#####..'];
function motif(lignes) {
  const c = document.createElement('canvas');
  c.width = Math.max(...lignes.map((l) => l.length));
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) => {
    for (let x = 0; x < l.length; x++) {
      if (l[x] === '.') continue;
      g.fillStyle = l[x] === '#' ? FOND : ECLAT;
      g.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

// aides : { iconeArme(ref), imageArticle(art) → { im, k }, atouts (rendu/atouts.js) }
export function creerOS(cfg, aides) {
  const C = cfg.ordi;
  const teinte = creerTeinte(C.teinte !== false);
  const toile = document.createElement('canvas');
  toile.width = 320;
  toile.height = 200;
  let g = toile.getContext('2d');
  let W = 320;
  let H = 200;
  const fleche = motif(FLECHE);
  const main = motif(MAIN);
  const rouleaux = document.createElement('canvas');
  const gr = rouleaux.getContext('2d');
  // (une icône de service, dessinée à part puis agrandie)
  const ico = document.createElement('canvas');
  ico.width = 24;
  ico.height = 16;

  // L'état de l'écran : la fenêtre ouverte, la carte choisie (croupier), le
  // défilement (atelier), un message, le dernier bouton enfoncé, l'issue de
  // la machine vue (et quand)
  const E = { app: null, sel: 0, defile: 0, defileMax: 0, message: null, appui: null, issue: null, issueT: 0, t: 0 };
  let zones = [];
  let sx = -99;
  let sy = -99;
  const dedans = (x, y, w, h) => sx >= x && sx < x + w && sy >= y && sy < y + h;
  // Une zone cliquable ; rend si la souris est dessus
  function zone(x, y, w, h, action) {
    zones.push({ x, y, w, h, action });
    return dedans(x, y, w, h);
  }
  const dire = (texte, couleur = CLAIR) => (E.message = { texte, couleur, t: 2.4 });

  // ----- Briques -----
  function trame(x, y, w, h, couleur, pas = 2) {
    g.fillStyle = couleur;
    for (let yy = y; yy < y + h; yy += pas) for (let xx = x + ((yy - y) / pas) % 2; xx < x + w; xx += pas) g.fillRect(xx, yy, 1, 1);
  }
  function cadre(x, y, w, h, couleur) {
    g.fillStyle = couleur;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillRect(x + w - 1, y, 1, h);
  }
  function points(x0, x1, y) {
    g.fillStyle = SOMBRE;
    for (let x = x0 + ((2 - (x0 % 2)) % 2); x < x1; x += 2) g.fillRect(x, y, 1, 1);
  }
  function ecrire(texte, x, y, couleur = CLAIR) {
    const im = txt(texte, couleur);
    g.drawImage(im, Math.round(x), Math.round(y));
    return im.width;
  }
  // (aligné à droite sur x)
  function ecrireD(texte, x, y, couleur = CLAIR) {
    const im = txt(texte, couleur);
    g.drawImage(im, Math.round(x - im.width), Math.round(y));
    return im.width;
  }
  // (centré sur x)
  function ecrireC(texte, x, y, couleur = CLAIR) {
    const im = txt(texte, couleur);
    g.drawImage(im, Math.round(x - im.width / 2), Math.round(y));
    return im.width;
  }
  // Un texte coupé en lignes de `l` px au plus
  function couper(texte, l) {
    const mots = texte.split(' ');
    const lignes = [];
    let ligne = '';
    for (const m of mots) {
      const essai = ligne ? `${ligne} ${m}` : m;
      if (ligne && txt(essai).width > l) {
        lignes.push(ligne);
        ligne = m;
      } else ligne = essai;
    }
    if (ligne) lignes.push(ligne);
    return lignes;
  }
  // Un texte qui tient dans l px (coupé, avec des points)
  function tenir(texte, l) {
    if (txt(texte).width <= l) return texte;
    let t = texte;
    while (t.length > 1 && txt(`${t}…`).width > l) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  }
  const HL = () => txt('Ag').height; // (hauteur d'une ligne de texte : la même pour toutes)

  // Un bouton : [texte] ; actif, sous la souris (plein), enfoncé (éclat)
  function bouton(x, y, texte, action, { actif = true, large = 0 } = {}) {
    const im = txt(texte, actif ? CLAIR : SOMBRE);
    const w = Math.max(large, im.width + 12);
    const h = hautBouton();
    const sur = actif && action && zone(x, y, w, h, action);
    const enfonce = E.appui && E.appui.cle === JSON.stringify(action) && E.appui.t > 0;
    const tx = Math.round(x + (w - im.width) / 2);
    // (la ligne du texte garde de la place pour les accents et les jambages :
    // centrée, elle met les lettres au milieu du bouton)
    const ty = y + Math.floor((h - im.height) / 2);
    if (enfonce || sur) {
      g.fillStyle = enfonce ? ECLAT : MOYEN;
      g.fillRect(x, y, w, h);
      g.drawImage(txt(texte, FOND), tx, ty);
    } else {
      g.fillStyle = FOND;
      g.fillRect(x, y, w, h);
      cadre(x, y, w, h, actif ? MOYEN : SOMBRE);
      // (l'ombre du bouton, en bas à droite)
      if (actif) {
        g.fillStyle = SOMBRE;
        g.fillRect(x + 1, y + h, w, 1);
        g.fillRect(x + w, y + 1, 1, h);
      }
      g.drawImage(im, tx, ty);
    }
    return { w, h };
  }
  const largeurBouton = (texte, large = 0) => Math.max(large, txt(texte).width + 12);
  const hautBouton = () => HL() + 2;

  // Une image au centre d'une boîte, agrandie (×2, ×3…) tant qu'elle y tient,
  // réduite si elle déborde
  function poser(im, cx, cy, wMax, hMax) {
    if (!im) return;
    let k = 1;
    while (k < 4 && im.width * (k + 1) <= wMax && im.height * (k + 1) <= hMax) k++;
    let w = im.width * k;
    let h = im.height * k;
    if (w > wMax || h > hMax) {
      const r = Math.min(wMax / w, hMax / h);
      w = Math.max(1, Math.round(w * r));
      h = Math.max(1, Math.round(h * r));
    }
    g.imageSmoothingEnabled = false;
    g.drawImage(im, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
  }

  // ----- Les icônes du bureau (24 × 16, en traits) -----
  const ICONES = {
    boutique(x, y, c) {
      // un carton, son scotch
      g.fillStyle = c;
      g.fillRect(x + 4, y + 4, 16, 11);
      g.fillStyle = FOND;
      g.fillRect(x + 5, y + 5, 14, 9);
      g.fillStyle = c;
      g.fillRect(x + 3, y + 2, 18, 3);
      g.fillRect(x + 11, y + 2, 2, 7);
      g.fillRect(x + 7, y + 11, 4, 1);
      g.fillStyle = FOND;
      g.fillRect(x + 4, y + 3, 7, 1);
      g.fillRect(x + 13, y + 3, 7, 1);
    },
    atelier(x, y, c) {
      // un marteau
      g.fillStyle = c;
      g.fillRect(x + 5, y + 2, 13, 5);
      g.fillStyle = FOND;
      g.fillRect(x + 6, y + 3, 11, 3);
      g.fillStyle = c;
      g.fillRect(x + 11, y + 7, 3, 8);
      g.fillRect(x + 3, y + 3, 2, 3);
      g.fillRect(x + 18, y + 4, 3, 1);
    },
    machine(x, y, c) {
      // la machine : trois fenêtres, un 7 dans chacune, le levier
      g.fillStyle = c;
      g.fillRect(x + 2, y + 2, 18, 13);
      g.fillStyle = FOND;
      g.fillRect(x + 3, y + 3, 16, 11);
      for (let i = 0; i < 3; i++) {
        const bx = x + 4 + i * 5;
        g.fillStyle = c;
        g.fillRect(bx, y + 5, 4, 1);
        g.fillRect(bx + 2, y + 6, 1, 1);
        g.fillRect(bx + 1, y + 7, 1, 3);
      }
      g.fillStyle = c;
      g.fillRect(x + 4, y + 12, 14, 1);
      g.fillRect(x + 21, y + 4, 1, 7);
      g.fillRect(x + 20, y + 2, 3, 2);
    },
    croupier(x, y, c) {
      // deux cartes en éventail
      for (const [dx, dy] of [[4, 3], [10, 1]]) {
        g.fillStyle = c;
        g.fillRect(x + dx, y + dy, 9, 13);
        g.fillStyle = FOND;
        g.fillRect(x + dx + 1, y + dy + 1, 7, 11);
      }
      g.fillStyle = c;
      // (un pique, un cœur)
      g.fillRect(x + 14, y + 4, 1, 1);
      g.fillRect(x + 13, y + 5, 3, 2);
      g.fillRect(x + 14, y + 7, 1, 2);
      g.fillRect(x + 6, y + 6, 1, 1);
      g.fillRect(x + 8, y + 6, 1, 1);
      g.fillRect(x + 6, y + 7, 3, 1);
      g.fillRect(x + 7, y + 8, 1, 1);
    },
  };
  // Une icône de service, dessinée sur sa petite toile puis agrandie ×k (ses
  // traits ont alors l'épaisseur de ceux des lettres)
  function icone(cle, x, y, c, k) {
    const g0 = g;
    g = ico.getContext('2d');
    g.clearRect(0, 0, 24, 16);
    ICONES[cle](0, 0, c);
    g = g0;
    g.imageSmoothingEnabled = false;
    g.drawImage(ico, x, y, 24 * k, 16 * k);
  }
  const SERVICES = [
    ['boutique', 'Boutique'],
    ['atelier', 'Atelier'],
    ['machine', 'Machine'],
    ['croupier', 'Croupier'],
  ];
  const TITRES = { boutique: 'Boutique', atelier: 'Atelier', machine: 'Machine à sous', croupier: 'Croupier' };

  // ----- Le bureau -----
  let BH = 16; // (la hauteur de la barre du haut)
  function bureau() {
    g.fillStyle = FOND;
    g.fillRect(0, 0, W, H);
    trame(0, BH + 1, W, H - BH - 1, LUEUR, 4);
  }
  function barre(m) {
    const hl = HL();
    BH = hl + 5;
    const ty = Math.round((BH - hl) / 2);
    g.fillStyle = MOYEN;
    g.fillRect(0, 0, W, BH);
    g.fillStyle = SOMBRE;
    g.fillRect(0, BH, W, 1);
    // (un petit dé, puis le nom et le service ouvert)
    const dy = Math.round((BH - 10) / 2);
    g.fillStyle = FOND;
    g.fillRect(5, dy, 10, 10);
    g.fillStyle = MOYEN;
    for (const p of [1, 4, 7]) g.fillRect(5 + p, dy + p, 2, 2);
    const x = 20 + ecrire('Planque-OS', 20, ty, FOND);
    // Un message (ce qu'a donné le dernier clic), en vidéo inverse, qui
    // clignote ; sinon le service ouvert
    if (E.message) {
      const im = txt(E.message.texte, E.message.couleur);
      g.fillStyle = FOND;
      g.fillRect(x + 10, 2, im.width + 10, BH - 4);
      if (E.message.t > 2 || Math.floor(E.message.t * 4) % 2 === 0) g.drawImage(im, x + 15, ty);
    } else if (TITRES[E.app]) ecrire(TITRES[E.app], x + 10 + ecrire('›', x + 6, ty, FOND), ty, FOND);
    // À droite : l'heure, le compte, puis la partie (le ThinkPad) et Éteindre
    const h = heure();
    let xd = W - 6 - txt(h, FOND).width;
    ecrire(h, xd, ty, FOND);
    xd -= 14 + ecrireD(`${m.argent ?? 0} $`, xd - 14, ty, FOND);
    g.fillStyle = SOMBRE;
    g.fillRect(xd - 10, 4, 1, BH - 8);
    xd -= 18;
    const partie = m.stats?.debut != null;
    for (const [nom, action, actif] of [['Éteindre', { local: 'quitter' }, true], ['Partie', { local: 'thinkpad' }, partie]]) {
      const l = txt(nom).width;
      xd -= l;
      const sur = actif && zone(xd - 4, 1, l + 8, BH - 1, action);
      if (sur) {
        g.fillStyle = FOND;
        g.fillRect(xd - 4, 2, l + 8, BH - 4);
      }
      ecrire(nom, xd, ty, sur ? CLAIR : actif ? FOND : SOMBRE);
      xd -= 14;
    }
  }
  // Les icônes des services, à gauche (en double taille si elles tiennent)
  let colonne = 56;
  function icones() {
    const hl = HL();
    const haut = BH + 4;
    const pas = Math.floor((H - haut - 2) / SERVICES.length);
    const k = pas >= 32 + hl + 3 ? 2 : 1;
    colonne = Math.max(24 * k, ...SERVICES.map(([, n]) => txt(n).width)) + 12;
    SERVICES.forEach(([cle, nom], i) => {
      const hb = 16 * k + hl + 1;
      const y = haut + i * pas + Math.max(0, Math.floor((pas - hb) / 2));
      const sur = zone(2, y, colonne, hb, { local: 'app', app: cle });
      const ouvert = E.app === cle;
      icone(cle, Math.round(2 + (colonne - 24 * k) / 2), y, sur || ouvert ? ECLAT : MOYEN, k);
      const im = txt(nom);
      const lx = Math.round(2 + (colonne - im.width) / 2);
      const ly = y + 16 * k + 1;
      if (ouvert || sur) {
        g.fillStyle = ouvert ? MOYEN : SOMBRE;
        g.fillRect(lx - 2, ly, im.width + 4, hl);
        g.drawImage(txt(nom, ouvert ? FOND : CLAIR), lx, ly);
      } else g.drawImage(txt(nom), lx, ly);
    });
  }

  // Une fenêtre : cadre, barre de titre rayée (son titre au milieu, la case
  // de fermeture à gauche) ; rend la place du contenu
  function fenetre(x, y, w, h, titre, fermer = { local: 'fermer' }) {
    const tb = HL() + 4;
    // (son ombre portée)
    g.fillStyle = '#000000';
    g.fillRect(x + 3, y + 3, w, h);
    g.fillStyle = FOND;
    g.fillRect(x, y, w, h);
    cadre(x, y, w, h, CLAIR);
    g.fillStyle = CLAIR;
    g.fillRect(x, y + tb, w, 1);
    g.fillStyle = MOYEN;
    for (let yy = y + 3; yy < y + tb - 2; yy += 2) g.fillRect(x + 3, yy, w - 6, 1);
    const im = txt(titre);
    const tx = Math.round(x + (w - im.width) / 2);
    g.fillStyle = FOND;
    g.fillRect(tx - 6, y + 1, im.width + 12, tb - 1);
    g.drawImage(im, tx, y + 2);
    if (fermer) {
      const c = tb - 6;
      const sur = zone(x + 4, y + 1, c + 4, tb - 1, fermer);
      g.fillStyle = FOND;
      g.fillRect(x + 4, y + 1, c + 4, tb - 1);
      cadre(x + 6, y + 3, c, c, CLAIR);
      if (sur) {
        g.fillStyle = CLAIR;
        g.fillRect(x + 8, y + 5, c - 4, c - 4);
      }
    }
    return { x: x + 8, y: y + tb + 6, w: w - 16, h: h - tb - 11 };
  }
  // L'en-tête d'une fenêtre : un titre à gauche, une précision à droite, des points dessous ;
  // rend où commence la suite
  function entete(Z, gauche, droite) {
    const hl = HL();
    ecrire(gauche, Z.x, Z.y, CLAIR);
    if (droite) ecrireD(droite, Z.x + Z.w, Z.y, MOYEN);
    points(Z.x, Z.x + Z.w, Z.y + hl + 1);
    return Z.y + hl + 6;
  }

  // L'accueil (aucune fenêtre) : le dé, le nom, l'invite
  function accueil(m, t, Z) {
    const hl = HL();
    const k = 4;
    const hauteur = 8 * k + 10 + 4 * (hl + 2) + 6;
    const cx = Math.round(Z.x + Z.w / 2);
    const cy = Math.round(Z.y + (Z.h - hauteur) / 2) + 4 * k;
    g.fillStyle = MOYEN;
    g.fillRect(cx - 4 * k, cy - 4 * k, 8 * k, 8 * k);
    g.fillStyle = FOND;
    g.fillRect(cx - 3 * k, cy - 3 * k, 6 * k, 6 * k);
    g.fillStyle = CLAIR;
    for (const [a, b] of [[-2, -2], [1, -2], [-0.5, -0.5], [-2, 1], [1, 1]]) g.fillRect(Math.round(cx + a * k), Math.round(cy + b * k), k, k);
    let y = cy + 4 * k + 10;
    ecrireC('Planque-OS 1.0', cx, y, CLAIR);
    y += hl + 2;
    ecrireC('4 services en ligne', cx, y, MOYEN);
    y += hl + 2;
    ecrireC('Commandes livrées par le plafond', cx, y, MOYEN);
    y += hl + 8;
    const p = txt('> Choisis un service', CLAIR);
    const px = Math.round(cx - p.width / 2);
    g.drawImage(p, px, y);
    if (Math.floor(t * 2.5) % 2 === 0) {
      g.fillStyle = CLAIR;
      g.fillRect(px + p.width + 1, y + 2, 6, hl - 4);
    }
  }

  // ----- BOUTIQUE -----
  const nomArticle = (art) =>
    art.sorte === 'arme'
      ? cfg.armes[art.ref].nom
      : art.sorte === 'soin'
        ? cfg.soins?.[art.ref]?.nom ?? art.ref
        : art.sorte === 'extension'
          ? 'Extension de mallette'
          : art.sorte === 'munitions'
            ? 'Caisse de munitions'
            : art.sorte === 'munitionsDemi'
              ? 'Munitions pour toutes'
              : 'Cœur max';
  // Le catalogue, en fiches : l'image dans sa case, le nom en haut, le prix
  // et le bouton en bas (sur deux colonnes s'il y a la place ; sur une ligne
  // chacune si elles sont trop basses) ; en bas, la livraison
  function boutique(m, t, Z) {
    const M = postes(m).boutique;
    const articles = M?.articles ?? [];
    const hl = HL();
    const bh = hautBouton();
    const attente = M?.commandes?.length ?? 0;
    const bas = Z.y + Z.h - hl - 3;
    const cols = Z.w >= 300 && articles.length > 3 ? 2 : 1;
    const rangs = Math.max(1, Math.ceil(articles.length / cols));
    const ecart = 4;
    const cw = Math.floor((Z.w - ecart * (cols - 1)) / cols);
    const ch = Math.min(64, Math.floor((bas - Z.y - ecart * (rangs - 1)) / rangs));
    const fiche = ch >= hl + bh + 8;
    const lb = largeurBouton('Commander');
    articles.forEach((art, i) => {
      const x = Z.x + (i % cols) * (cw + ecart);
      const y = Z.y + Math.floor(i / cols) * (ch + ecart);
      const assez = (m.argent ?? 0) >= art.prix;
      const sur = !art.vendu && dedans(x, y, cw, ch);
      if (sur) {
        g.fillStyle = LUEUR;
        g.fillRect(x, y, cw, ch);
      }
      cadre(x, y, cw, ch, art.vendu ? LUEUR : sur ? MOYEN : SOMBRE);
      // L'image, dans sa case carrée
      const ib = ch - 6;
      g.fillStyle = art.vendu ? FOND : LUEUR;
      g.fillRect(x + 3, y + 3, ib, ib);
      if (!art.vendu) {
        const { im } = aides.imageArticle(art);
        const ti = art.sorte === 'munitions' ? teinte.vive(im) : teinte.fixe(im);
        poser(ti, x + 3 + ib / 2, y + 3 + ib / 2, ib - 6, ib - 6);
      }
      const tx = x + ib + 9;
      const xb = x + cw - lb - 4;
      const yb = fiche ? y + ch - bh - 3 : Math.round(y + (ch - bh) / 2);
      const yt = yb + Math.floor((bh - hl) / 2); // (le texte à la hauteur de celui du bouton)
      const prix = `${art.prix} $`;
      const cPrix = art.vendu ? SOMBRE : assez ? CLAIR : SOMBRE;
      const nom = nomArticle(art);
      if (fiche) {
        ecrire(tenir(nom, x + cw - tx - 5), tx, y + 3, art.vendu ? SOMBRE : CLAIR);
        ecrire(prix, tx, yt, cPrix);
      } else {
        const lp = txt(prix).width;
        ecrire(tenir(nom, xb - tx - lp - 14), tx, yt, art.vendu ? SOMBRE : CLAIR);
        ecrireD(prix, xb - 8, yt, cPrix);
      }
      if (art.vendu) ecrireD('Commandé', x + cw - 8, yt, SOMBRE);
      else bouton(xb, yb, assez ? 'Commander' : 'Trop cher', assez ? { op: { app: 'boutique', i } } : null, { actif: assez, large: lb });
    });
    points(Z.x, Z.x + Z.w, bas + 1);
    const texte = attente > 1 ? `${attente} commandes : elles tomberont quand tu te lèveras` : attente ? 'Commande passée : elle tombera quand tu te lèveras' : 'Livraison par le plafond, quand tu te lèveras';
    ecrire(tenir(texte, Z.w), Z.x, bas + 3, attente ? (Math.floor(t * 2) % 2 ? CLAIR : MOYEN) : SOMBRE);
  }

  // ----- ATELIER -----
  function atelier(m, t, Z) {
    const hl = HL();
    const bh = hautBouton();
    const max = cfg.etabli.max;
    const y0 = entete(Z, 'Armes de la mallette', `Niveau max ${max}`);
    const vues = new Set();
    const armes = (m.mallette?.objets ?? []).filter((o) => o.sorte === 'arme' && !vues.has(o.ref) && vues.add(o.ref));
    const C = m.P?.couteau;
    const rh = Math.max(hl + 12, bh + 8);
    const bas = Z.y + Z.h;
    const lignes = armes.length + (C ? 1 : 0);
    const visibles = Math.max(1, Math.floor((bas - y0) / rh));
    E.defileMax = Math.max(0, lignes - visibles);
    E.defile = borne(E.defile, 0, E.defileMax);
    const lb = largeurBouton('Améliorer');
    const essai = m.essai != null;
    g.save();
    g.beginPath();
    g.rect(Z.x - 3, y0, Z.w + 6, bas - y0);
    g.clip();
    let k = -E.defile;
    const ic = 52;
    for (const o of armes) {
      const y = y0 + k * rh;
      k++;
      if (y < y0 - rh || y > bas) continue;
      const niv = o.niveau ?? 1;
      const prix = essai ? null : prixNiveau(cfg, o.ref, niv);
      const assez = prix != null && (m.argent ?? 0) >= prix;
      if (dedans(Z.x, y, Z.w, rh - 2) && y >= y0) {
        g.fillStyle = LUEUR;
        g.fillRect(Z.x - 3, y, Z.w + 6, rh - 2);
      }
      poser(teinte.fixe(aides.iconeArme(o.ref)), Z.x + ic / 2, y + (rh - 2) / 2, ic, rh - 6);
      const ty = Math.round(y + (rh - 2 - hl) / 2);
      const xb = Z.x + Z.w - lb;
      // Les niveaux, en crans
      const tp = prix == null ? (niv >= max ? 'Max' : '-') : `${prix} $`;
      const xc = xb - 12 - max * 7 - txt(tp).width - 10;
      ecrire(tenir(cfg.armes[o.ref].nom, xc - Z.x - ic - 14), Z.x + ic + 8, ty, CLAIR);
      for (let n = 0; n < max; n++) {
        g.fillStyle = n < niv ? CLAIR : SOMBRE;
        g.fillRect(xc + n * 7, ty + 3, 5, hl - 6);
        if (n >= niv) {
          g.fillStyle = FOND;
          g.fillRect(xc + n * 7 + 1, ty + 4, 3, hl - 8);
        }
      }
      ecrireD(tp, xb - 10, ty, assez ? CLAIR : SOMBRE);
      if (y >= y0 && prix != null) bouton(xb, Math.round(y + (rh - 2 - bh) / 2), 'Améliorer', assez ? { op: { app: 'atelier', ref: o.ref } } : null, { actif: assez, large: lb });
    }
    if (C) {
      const y = y0 + k * rh;
      if (y >= y0 - rh && y <= bas) {
        const maxU = cfg.couteau.usure.max;
        const prix = C.usure < maxU ? prixReparation(cfg, C) : null;
        const assez = prix != null && (m.argent ?? 0) >= prix;
        const ty = Math.round(y + (rh - 2 - hl) / 2);
        points(Z.x, Z.x + Z.w, y - 1);
        // (le couteau : une lame)
        const ly = ty + Math.round(hl / 2) - 2;
        g.fillStyle = MOYEN;
        g.fillRect(Z.x + 8, ly + 1, 16, 3);
        g.fillStyle = CLAIR;
        g.fillRect(Z.x + 24, ly, 14, 4);
        g.fillRect(Z.x + 38, ly + 1, 4, 2);
        const xb = Z.x + Z.w - lb;
        const w = ecrire('Couteau', Z.x + ic + 8, ty, CLAIR);
        // L'état de la lame
        const tp = prix == null ? 'Neuf' : `${prix} $`;
        const xj = Z.x + ic + 8 + w + 10;
        const lj = Math.max(24, xb - 10 - txt(tp).width - 10 - xj);
        cadre(xj, ty + 2, lj, hl - 4, SOMBRE);
        g.fillStyle = C.usure / maxU < 0.25 ? CLAIR : MOYEN;
        g.fillRect(xj + 2, ty + 4, Math.round((lj - 4) * borne(C.usure / maxU, 0, 1)), hl - 8);
        ecrireD(tp, xb - 10, ty, assez ? CLAIR : SOMBRE);
        if (prix != null) bouton(xb, Math.round(y + (rh - 2 - bh) / 2), 'Réparer', assez ? { op: { app: 'atelier', couteau: true } } : null, { actif: assez, large: lb });
      }
    }
    g.restore();
    if (!armes.length && !C) ecrire('La mallette est vide', Z.x, y0 + 4, MOYEN);
    // Ce que donne un niveau (CONFIG.etabli.parNiveau), sous la liste
    const N = cfg.etabli.parNiveau ?? {};
    const gains = [['Dégâts', N.degats], ['Cadence', N.cadence], ['Chargeur', N.chargeur], ['Recharge', N.recharge]].filter(([, v]) => v).map(([n, v]) => `${n} +${Math.round(v * 100)} %`);
    const yb = y0 + Math.min(lignes, visibles) * rh + 6;
    if (gains.length && yb + 2 * hl + 6 < bas - (essai ? hl + 2 : 0)) {
      points(Z.x, Z.x + Z.w, yb - 3);
      ecrire('Chaque niveau :', Z.x, yb + 2, MOYEN);
      // (coupés entre deux gains, jamais au milieu d'un)
      const l = gains.reduce((L, gn) => {
        const essai = L.length ? `${L[L.length - 1]}   ·   ${gn}` : gn;
        if (L.length && txt(essai).width <= Z.w - 4) L[L.length - 1] = essai;
        else L.push(gn);
        return L;
      }, []);
      l.forEach((tx, i) => ecrire(tx, Z.x, yb + 4 + (i + 1) * (hl + 1), CLAIR));
    }
    if (essai) ecrire(tenir("Repose l'arme d'essai d'abord", Z.w), Z.x, bas - hl, CLAIR);
    // (la barre de défilement)
    if (E.defileMax) {
      const hb = bas - y0;
      const hc = Math.max(10, Math.round((hb * visibles) / lignes));
      g.fillStyle = SOMBRE;
      g.fillRect(Z.x + Z.w + 3, y0, 1, hb);
      g.fillStyle = CLAIR;
      g.fillRect(Z.x + Z.w + 2, y0 + Math.round(((hb - hc) * E.defile) / E.defileMax), 3, hc);
    }
  }

  // ----- MACHINE A SOUS -----
  function machine(m, t, Z) {
    const M = postes(m).machine;
    if (!M) return;
    const Cm = cfg.machine;
    const hl = HL();
    const mise = miseMachine(m);
    const tirage = M.tirage;
    // Les gains, à droite : chaque issue et ce qu'elle paie
    const issues = Cm.issues.filter((I) => I.nom);
    const valeur = (I) => (I.atout ? `×${I.gain} + carte` : I.gain ? `×${I.gain}` : I.soin ? 'Soin' : I.maudit ? 'Malus' : '');
    const lt = Math.min(Math.round(Z.w * 0.46), Math.max(...issues.map((I) => txt(phrase(I.nom)).width + txt(valeur(I)).width)) + 16);
    const xt = Z.x + Z.w - lt;
    ecrire('Gains', xt, Z.y, CLAIR);
    ecrireD('× la mise', Z.x + Z.w, Z.y, MOYEN);
    points(xt, Z.x + Z.w, Z.y + hl + 1);
    let y = Z.y + hl + 6;
    const iss = tirage?.regle ? Cm.issues[tirage.issue] : null;
    for (const I of issues) {
      if (y + hl > Z.y + Z.h) break;
      const val = valeur(I);
      const allume = iss === I && Math.floor(t * 6) % 2 === 0;
      if (allume) {
        g.fillStyle = MOYEN;
        g.fillRect(xt - 3, y - 1, lt + 6, hl + 1);
      }
      const lv = txt(val).width;
      ecrire(tenir(phrase(I.nom), lt - lv - 8), xt, y, allume ? FOND : I.maudit ? MOYEN : CLAIR);
      ecrireD(val, Z.x + Z.w, y, allume ? FOND : MOYEN);
      y += hl + 2;
    }
    g.fillStyle = SOMBRE;
    g.fillRect(xt - 10, Z.y, 1, Z.h);

    // Les rouleaux, au milieu de la place qui reste (au vert)
    const lg = xt - 10 - Z.x;
    const k = borne(Math.floor((lg - 16) / 35), 2, 5);
    const lr = (11 * 3 + 2) * k + 4;
    const hr = 11 * k + 4;
    if (rouleaux.width !== lr || rouleaux.height !== hr) {
      rouleaux.width = lr;
      rouleaux.height = hr;
    }
    gr.clearRect(0, 0, lr, hr);
    const S = tirage ? tirage.symboles.map((s, i) => (tirage.t >= Cm.arrets[i] ? s : null)) : M.dernier ?? ['sept', 'sept', 'sept'];
    const I = tirage?.regle ? Cm.issues[tirage.issue] : null;
    dessinerRouleaux(gr, lr / 2, hr - 2, S, tirage ? tirage.t : t, { k, gagne: I?.nom ? '#ffffff' : null });
    const cx = Math.round(Z.x + lg / 2);
    const bh = hautBouton();
    const yr = Z.y + Math.max(4, Math.round((Z.h - hr - 3 * (hl + 2) - bh - 16) / 2));
    g.drawImage(teinte.vive(rouleaux), Math.round(cx - lr / 2), yr);
    // L'issue du dernier tour (elle reste un moment), ou ce qu'on attend
    if (M.issue && M.issue !== E.issue) {
      E.issue = M.issue;
      E.issueT = E.t;
    }
    let yl = yr + hr + 8;
    const recent = E.issue && E.t - E.issueT < 6 && !tirage;
    const centre = (texte, couleur, inverse = false) => {
      const im = txt(texte, inverse ? FOND : couleur);
      const x = Math.round(cx - im.width / 2);
      if (inverse) {
        g.fillStyle = couleur;
        g.fillRect(x - 4, yl - 1, im.width + 8, im.height + 1);
      }
      g.drawImage(im, x, yl);
      yl += hl + 2;
    };
    if (tirage && !tirage.regle) centre('…', MOYEN);
    else if (tirage?.regle && !I?.nom) centre('Rien', SOMBRE);
    else if (recent || (tirage?.regle && I?.nom)) {
      const R = E.issue;
      const clignote = Math.floor(t * 5) % 2 === 0;
      centre(phrase(R.nom), clignote ? CLAIR : MOYEN, true);
      if (R.gain) centre(`+${R.gain} $ sur ton compte`, CLAIR);
      if (R.soin) centre('Un soin arrive par le plafond', CLAIR);
      if (R.atout) centre('Choisis une carte', CLAIR);
      if (R.maudit) centre(`+${cfg.machine.malediction?.elites ?? 1} élites à la prochaine salle`, MOYEN);
    } else centre(`Mise : ${mise} $`, MOYEN);
    // Le bouton
    const attend = cartesAChoisir(m).length > 0;
    const assez = (m.argent ?? 0) >= mise;
    const texte = tirage ? 'Elle tourne…' : attend ? 'Prends ta carte' : assez ? `Jouer  ${mise} $` : 'Pas assez';
    const actif = !tirage && !attend && assez;
    const lb = largeurBouton(texte, 100);
    bouton(Math.round(cx - lb / 2), Math.min(Z.y + Z.h - bh - 2, Math.max(yl + 4, yr + hr + 8 + 3 * (hl + 2))), texte, actif ? { op: { app: 'machine' } } : null, { actif, large: lb });
  }

  // ----- CROUPIER -----
  function croupier(m, t, Z) {
    const M = postes(m).cartes;
    if (!M) return;
    const hl = HL();
    const bh = hautBouton();
    const cartes = cartesEquipe(m);
    const main = mainEquipe(m);
    const Ct = cfg.salles.croupier;
    const y0 = entete(Z, `Main de l'équipe : ${main?.rang ? phrase(main.nom) : 'rien'}`, `Échanges ${M.echanges}/${Ct.echanges}`);
    E.sel = cartes.length ? borne(E.sel, 0, cartes.length - 1) : 0;
    // Les cartes : en grand si elles tiennent
    const A = aides.atouts;
    const place = Z.y + Z.h - y0 - (3 * (hl + 2) + bh + 14);
    const grand = cartes.length * 52 <= Z.w && place >= 70;
    const image = (ref) => (grand ? A.grande(ref) : A.carte(ref));
    const lc = grand ? 48 : 24;
    const hc = grand ? 64 : 32;
    const pas = cartes.length > 1 ? Math.min(lc + 6, Math.floor((Z.w - lc) / (cartes.length - 1))) : 0;
    const x0 = Math.round(Z.x + (Z.w - (lc + pas * Math.max(0, cartes.length - 1))) / 2);
    const yc = y0 + 6;
    if (!cartes.length) {
      const d = teinte.fixe(A.dos(true));
      g.drawImage(d, Math.round(Z.x + Z.w / 2 - d.width / 2), yc);
    }
    // (de gauche à droite, la choisie et celle sous la souris par-dessus)
    let survol = -1;
    for (let i = cartes.length - 1; i >= 0; i--) {
      const x = x0 + i * pas;
      const w = i === cartes.length - 1 ? lc : pas;
      if (survol < 0 && dedans(x, yc - 4, w, hc + 4)) survol = i;
    }
    cartes.forEach((ref, i) => {
      const x = x0 + i * pas;
      const w = i === cartes.length - 1 ? lc : pas;
      zone(x, yc - 4, w, hc + 4, { local: 'sel', i });
      if (i === E.sel || i === survol) return;
      g.drawImage(teinte.fixe(image(ref)), x, yc);
    });
    for (const i of [E.sel, survol].filter((i, k, l) => i >= 0 && i < cartes.length && l.indexOf(i) === k)) {
      const x = x0 + i * pas;
      const y = yc - (i === E.sel ? 4 : 2);
      g.drawImage(teinte.fixe(image(cartes[i])), x, y);
      cadre(x - 1, y - 1, lc + 2, hc + 2, i === E.sel ? ECLAT : MOYEN);
    }
    // La carte choisie : son atout, sa valeur, ce qu'il fait
    let y = yc + (cartes.length ? hc : 0) + 10;
    if (!cartes.length) y = yc + teinte.fixe(A.dos(true)).height + 10;
    if (cartes.length) {
      const ref = cartes[E.sel];
      const At = cfg.atouts.liste[ref];
      const niv = m.atouts?.[ref] ?? 1;
      ecrireC(`${phrase(At.nom)}${At.max > 1 ? `  niv. ${niv}/${At.max}` : ''}  ·  ${phrase(nomCarte(cfg, ref))}`, Z.x + Z.w / 2, y, CLAIR);
      y += hl + 2;
      for (const l of couper(At.desc ?? '', Z.w).slice(0, 2)) {
        ecrireC(l, Z.x + Z.w / 2, y, MOYEN);
        y += hl + 1;
      }
    } else {
      ecrireC("L'équipe n'a pas encore de carte", Z.x + Z.w / 2, y, MOYEN);
      y += hl + 2;
    }
    // Le bouton : défausser la choisie contre une neuve (ou en tirer une)
    const prix = prixTable(m, M);
    const attend = donneEnCours(m, M) || cartesAChoisir(m).length > 0;
    const assez = prix != null && (m.argent ?? 0) >= prix;
    const texte = attend ? 'Prends ta carte' : prix == null ? 'Table fermée' : !assez ? `Pas assez  ${prix} $` : cartes.length ? `Défausser  ${prix} $` : `Tirer une carte  ${prix} $`;
    const actif = !attend && assez;
    const lb = largeurBouton(texte, 100);
    bouton(Math.round(Z.x + Z.w / 2 - lb / 2), Math.max(y + 4, Z.y + Z.h - bh - 2), texte, actif ? { op: { app: 'cartes', i: E.sel } } : null, { actif, large: lb });
  }

  // ----- Les cartes distribuées (par-dessus tout) : on en prend une -----
  function donne(m, t) {
    const cartes = cartesAChoisir(m);
    if (!cartes.length) return false;
    // (le reste de l'écran s'éteint ; plus rien d'autre ne se clique)
    zones = [];
    trame(0, BH + 1, W, H - BH - 1, '#000000', 2);
    const A = aides.atouts;
    const hl = HL();
    const n = cartes.length;
    const grand = n * 54 + 20 <= W - 20;
    const lc = grand ? 48 : 24;
    const hc = grand ? 64 : 32;
    const lw = Math.min(W - 16, Math.max(n * (lc + 8) + 24, 280));
    const hw = hc + 4 * (hl + 2) + 36;
    const x = Math.round((W - lw) / 2);
    const y = Math.round(BH + 1 + (H - BH - 1 - hw) / 2);
    const M = postes(m);
    const jackpot = M.machine?.groupe != null && cartes.some((o) => o.groupe === M.machine.groupe);
    const Z = fenetre(x, y, lw, hw, jackpot ? 'Jackpot !' : 'Le croupier distribue', null);
    ecrireC('Prends une carte', Z.x + Z.w / 2, Z.y, MOYEN);
    const x0 = Math.round(Z.x + (Z.w - (n * (lc + 8) - 8)) / 2);
    const yc = Z.y + hl + 8;
    let survol = null;
    cartes.forEach((o, i) => {
      const cx = x0 + i * (lc + 8);
      const sur = zone(cx, yc - 3, lc, hc + 3, { op: { app: 'choix', ref: o.ref, groupe: o.groupe } });
      const yy = yc - (sur ? 3 : 0) + (sur ? 0 : Math.round(Math.sin(t * 3 + i) * 1));
      g.drawImage(teinte.fixe(grand ? A.grande(o.ref) : A.carte(o.ref)), cx, yy);
      if (sur) {
        cadre(cx - 1, yy - 1, lc + 2, hc + 2, ECLAT);
        survol = o;
      }
    });
    let yt = yc + hc + 8;
    if (survol) {
      const At = cfg.atouts.liste[survol.ref];
      ecrireC(`${phrase(At.nom)}  ·  ${phrase(nomCarte(cfg, survol.ref))}`, Z.x + Z.w / 2, yt, CLAIR);
      yt += hl + 2;
      for (const l of couper(At.desc ?? '', Z.w).slice(0, 2)) {
        ecrireC(l, Z.x + Z.w / 2, yt, MOYEN);
        yt += hl + 1;
      }
    } else ecrireC('(Survole une carte pour la lire)', Z.x + Z.w / 2, yt, SOMBRE);
    return true;
  }

  // Les lignes de balayage (légères : elles ne mangent pas les lettres), une
  // bande claire qui descend
  function tube(t) {
    g.fillStyle = '#000000';
    g.globalAlpha = 0.07;
    for (let y = 1; y < H; y += 2) g.fillRect(0, y, W, 1);
    const u = (t % 4) / 4;
    const haut = 18;
    const by = Math.round(-haut + u * (H + haut));
    g.fillStyle = MOYEN;
    for (let k = 0; k < haut; k++) {
      const yy = by + k;
      if (yy < 0 || yy >= H) continue;
      g.globalAlpha = 0.04 * Math.sin(((k + 0.5) / haut) * Math.PI);
      g.fillRect(0, yy, W, 1);
    }
    g.globalAlpha = 1;
  }

  // ----- Chaque image -----
  // (w, h) : la taille de l'écran (px de la toile du jeu) ; souris : {x, y}
  // dans l'écran, ou null ; allume : 0 → 1 (l'écran s'allume)
  function dessiner(m, dt, w, h, souris, allume = 1) {
    if (toile.width !== w || toile.height !== h) {
      toile.width = w;
      toile.height = h;
      g = toile.getContext('2d');
    }
    W = w;
    H = h;
    E.t += dt;
    const t = E.t;
    if (E.appui) E.appui.t -= dt;
    if (E.message && (E.message.t -= dt) <= 0) E.message = null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    sx = souris ? souris.x : -99;
    sy = souris ? souris.y : -99;
    zones = [];
    if (allume < 1) {
      // L'allumage : une ligne, qui s'ouvre
      g.fillStyle = '#000000';
      g.fillRect(0, 0, W, H);
      const ul = borne(allume / 0.45, 0, 1);
      const uh = borne((allume - 0.45) / 0.55, 0, 1);
      const l = Math.max(2, Math.round(W * ul));
      const hh = Math.max(1, Math.round(H * uh * uh));
      g.fillStyle = uh < 0.6 ? ECLAT : MOYEN;
      g.fillRect(Math.round((W - l) / 2), Math.round((H - hh) / 2), l, hh);
      return toile;
    }
    BH = HL() + 5;
    bureau();
    barre(m);
    icones();
    const zx = colonne + 8;
    const Z = { x: zx, y: BH + 5, w: W - zx - 6, h: H - BH - 5 - 6 };
    if (E.app) {
      const C2 = fenetre(Z.x, Z.y, Z.w, Z.h, TITRES[E.app]);
      if (E.app === 'boutique') boutique(m, t, C2);
      else if (E.app === 'atelier') atelier(m, t, C2);
      else if (E.app === 'machine') machine(m, t, C2);
      else if (E.app === 'croupier') croupier(m, t, C2);
    } else accueil(m, t, Z);
    donne(m, t);
    tube(t);
    // La souris (une main sur ce qui se clique), à l'échelle des lettres
    if (souris) {
      const sur = zones.some((z) => dedans(z.x, z.y, z.w, z.h));
      const c = sur ? main : fleche;
      g.drawImage(c, Math.round(sx - (sur ? 4 : 0)), Math.round(sy), c.width * 2, c.height * 2);
    }
    return toile;
  }

  // Un clic en (x, y) de l'écran : rend { op } (une action du jeu,
  // jeu/ordi.js), { local: 'thinkpad' | 'quitter' }, { son } ou null
  function clic(x, y) {
    sx = x;
    sy = y;
    let z = null;
    for (const c of zones) if (dedans(c.x, c.y, c.w, c.h)) z = c;
    if (!z) return null;
    const a = z.action;
    E.appui = { cle: JSON.stringify(a), t: 0.12 };
    if (a.local === 'app') {
      E.app = E.app === a.app ? null : a.app;
      E.defile = 0;
      return { son: 'menu' };
    }
    if (a.local === 'fermer') {
      E.app = null;
      return { son: 'menu' };
    }
    if (a.local === 'sel') {
      E.sel = a.i;
      return { son: 'menu' };
    }
    return a;
  }
  // Ce que l'action a donné (chez l'hôte : le son rendu par actionOrdi)
  function retour(op, son) {
    if (!op) return;
    if (son === 'vide' || son === 'refus') dire('Refusé', MOYEN);
    else if (op.app === 'boutique' && son === 'achat') dire('Commande passée', CLAIR);
    else if (op.app === 'atelier' && son === 'achat') dire(op.couteau ? 'Couteau réparé' : 'Arme améliorée', CLAIR);
  }

  return {
    toile,
    dessiner,
    clic,
    retour,
    // Échap : ferme la fenêtre ouverte (rend false s'il n'y en avait pas)
    echap() {
      if (!E.app) return false;
      E.app = null;
      return true;
    },
    molette(d) {
      if (E.app === 'atelier') E.defile = borne(E.defile + Math.sign(d), 0, E.defileMax);
    },
    // La souris est-elle sur quelque chose de cliquable ?
    survol: () => zones.some((z) => dedans(z.x, z.y, z.w, z.h)),
    // On se rassoit : l'accueil
    rallumer() {
      E.app = null;
      E.message = null;
    },
  };
}

// Les chiffres de la partie, sur le ThinkPad (le bilan de jeu/bilan.js,
// en cours) : dans g, sur w × h
export function dessinerStats(g, w, h, m, t) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = FOND;
  g.fillRect(0, 0, w, h);
  const b = bilanPartie(m);
  const hl = txt('Ag').height;
  const marge = Math.max(8, Math.round(w * 0.05));
  const x0 = marge;
  const x1 = w - marge;
  let y = marge;
  // L'en-tête, en vidéo inverse
  g.fillStyle = MOYEN;
  g.fillRect(x0 - 3, y, x1 - x0 + 6, hl + 2);
  g.drawImage(txt('Partie en cours', FOND), x0, y + 1);
  const temps = Math.round(b.temps);
  const chrono = `${Math.floor(temps / 60)}:${String(temps % 60).padStart(2, '0')}`;
  const ic = txt(chrono, FOND);
  g.drawImage(ic, x1 - ic.width, y + 1);
  y += hl + 8;
  const lignes = [
    ['Étage', `${b.etage} / ${b.etages}`],
    ['Zone', b.zone ? phrase(b.zone) : '-'],
    ['Ennemis abattus', b.abattus],
    ['Précision', b.precision == null ? '-' : `${Math.round(b.precision * 100)} %`],
    ['Coups reçus', b.coups],
    ['Argent ramassé', `${b.argent} $`],
    ['Mises gagnées', b.mises.gagnees + b.mises.perdues ? `${b.mises.gagnees} / ${b.mises.gagnees + b.mises.perdues}` : 'aucune'],
    ['Meilleure main', b.main ? phrase(b.main) : 'aucune'],
    ['Boss vaincus', b.boss],
  ];
  const lh = Math.min(hl + 5, Math.floor((h - y - marge - 2 * hl - 16) / lignes.length));
  for (const [libelle, valeur] of lignes) {
    const il = txt(libelle, MOYEN);
    g.drawImage(il, x0, y);
    const iv = txt(String(valeur), CLAIR);
    g.drawImage(iv, x1 - iv.width, y);
    g.fillStyle = SOMBRE;
    for (let x = x0 + il.width + 4 + ((x0 + il.width + 4) % 2); x < x1 - iv.width - 4; x += 2) g.fillRect(x, y + hl - 4, 1, 1);
    y += lh;
  }
  // Le rang, si la partie s'arrêtait là
  y += 3;
  g.fillStyle = SOMBRE;
  for (let x = x0; x < x1; x += 2) g.fillRect(x, y, 1, 1);
  y += 6;
  // (la lettre, en double, dans sa case)
  const c = 2 * hl + 1;
  g.fillStyle = LUEUR;
  g.fillRect(x0, y, c, c);
  g.fillStyle = MOYEN;
  for (const [a, b2, l, h2] of [[0, 0, c, 1], [0, c - 1, c, 1], [0, 0, 1, c], [c - 1, 0, 1, c]]) g.fillRect(x0 + a, y + b2, l, h2);
  const lettre = txt(b.rang, ECLAT);
  g.drawImage(lettre, Math.round(x0 + (c - lettre.width * 2) / 2), y + 1, lettre.width * 2, lettre.height * 2);
  g.drawImage(txt("Rang si tu t'arrêtais là", MOYEN), x0 + c + 10, y);
  g.drawImage(txt(`${b.nom}  ·  note ${b.note} / 100`, CLAIR), x0 + c + 10, y + hl + 1);
  // (le balayage)
  g.fillStyle = '#000000';
  g.globalAlpha = 0.07;
  for (let yy = 1; yy < h; yy += 2) g.fillRect(0, yy, w, 1);
  g.globalAlpha = 1;
  void t;
}

// L'écran de fin de partie (perdue ou gagnée). Le jeu tournait sur un
// Macintosh Plus (celui de la chambre en 3D, rendu/macplus.js) : à la fin,
// l'image du jeu reste un instant telle quelle, puis la caméra recule —
// c'était l'écran du Mac, posé sur le tapis d'une table de poker, dans le noir, sous
// une lampe (rendu/bilan-scene.js, en Three.js). L'image se brouille et
// s'éteint comme un vieux tube, un terminal vert s'ouvre pendant que la
// caméra revient face à l'écran, et le bilan de la partie (jeu/bilan.js)
// s'y écrit comme un rapport de mission : une ligne après l'autre, les
// chiffres qui défilent jusqu'à leur valeur, puis le rang (S à D) tombe et
// le nom de code s'écrit. Un record battu clignote en vidéo inverse.
// Victoire : des pièces d'or pleuvent dans le noir, derrière la table.
//
// Le texte est écrit en 2D : sur la texture de la dalle tant que la caméra
// bouge, puis à plat sur la toile, pixel pour pixel, dans le rectangle de
// l'écran (la caméra posée face à lui) : il reste net. Les coins arrondis
// du tube repassent par-dessus.

import { texteNet } from './texte.js';
import { bilanPartie, enregistrer } from '../jeu/bilan.js';

const NOIR = '#0a070d';
// Le phosphore : fond du terminal, lueur (contour des lettres), libellés,
// valeurs, mises en valeur
const FOND = '#03120a';
const LUEUR = '#0b3a1f';
const SOMBRE = '#14663a';
const MOYEN = '#2fc466';
const CLAIR = '#c4ffd8';
// (sans 3D : le format de l'écran du Mac, rendu/macplus.js)
const FORMAT = 0.19 / 0.148;

const lisse = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

// jouer(nom) : un son (src/son.js)
export function creerRenduBilan(toile, cfg, img, jouer = () => {}) {
  const ctx = toile.getContext('2d');
  let g = ctx; // (où l'on écrit : la toile, ou la texture du terminal)
  const C = cfg.bilan.ecran;
  let E = null; // l'écran en cours : { t, b (bilan), rec (records), sons, saute, M (moments), date, dernier, lueur }

  // La scène 3D, chargée puis préparée en arrière-plan pendant la partie
  // (null : pas encore ; false : pas de 3D ici, le terminal seul)
  let S = null;
  let module3d = null;
  const preparer = () => {
    if (S !== null || !module3d) return;
    try {
      S = module3d.creerScene(C);
    } catch (e) {
      console.warn('Écran de fin : pas de 3D', e);
      S = false;
    }
  };
  import('./bilan-scene.js')
    .then((mod) => {
      module3d = mod;
      (window.requestIdleCallback ?? ((f) => setTimeout(f, 800)))(preparer, { timeout: 4000 });
    })
    .catch((e) => {
      console.warn('Écran de fin : pas de 3D', e);
      S = false;
    });

  // La couleur moyenne d'une image (la lumière que l'écran jette autour)
  const petite = document.createElement('canvas');
  petite.width = 8;
  petite.height = 5;
  const gp = petite.getContext('2d', { willReadFrequently: true });
  function moyenne(src) {
    gp.drawImage(src, 0, 0, 8, 5);
    const d = gp.getImageData(0, 0, 8, 5).data;
    const c = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += d[i + k] / 40;
    return c;
  }

  // Les moments de l'écran (s depuis la fin) : le terminal ouvert, chaque
  // ligne, le rang, l'invite finale
  function moments(b) {
    const allume = C.allumage[1];
    const lignes = allume + 0.3;
    const n = b.lignes.length;
    const rang = lignes + n * C.ligne + C.compte + C.rang;
    return { allume, lignes, rang, fin: rang + 0.9 };
  }

  // Les lignes du bilan : [libellé, valeur (nombre ou texte), suffixe, record]
  function lignesDe(b, rec) {
    const N = rec.nouveaux;
    const temps = Math.round(b.temps);
    return [
      ['ETAGE', b.etage, ` / ${b.etages}`, N.has('etage')],
      ['ZONE', b.zone ?? '-', '', false],
      ['TEMPS', `${Math.floor(temps / 60)}:${String(temps % 60).padStart(2, '0')}`, '', N.has('temps')],
      ['ENNEMIS ABATTUS', b.abattus, '', N.has('abattus')],
      ['PRECISION', b.precision == null ? '-' : Math.round(b.precision * 100), b.precision == null ? '' : ' %', N.has('precision')],
      ['COUPS RECUS', b.coups, '', false],
      ['ARGENT RAMASSE', b.argent, ' $', N.has('argent')],
      ['MISES GAGNEES', b.mises.gagnees + b.mises.perdues ? `${b.mises.gagnees} / ${b.mises.gagnees + b.mises.perdues}` : 'AUCUNE', '', false],
      ['MEILLEURE MAIN', b.main ?? 'AUCUNE', '', false],
      b.victoire ? ['BOSS VAINCUS', b.boss, '', false] : ['TOMBE FACE A', b.cause ?? '?', '', false],
    ];
  }

  // Démarre l'écran (une fois par fin de partie) : le bilan, les records
  function demarrer(m) {
    const b = bilanPartie(m);
    const rec = enregistrer(cfg, b);
    b.lignes = lignesDe(b, rec);
    E = { t: 0, b, rec, sons: new Set(), saute: false, M: moments(b), date: dateDuJour(), dernier: null, lueur: null };
  }
  const dateDuJour = () => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`;
  };
  // Un son, une seule fois (et pas quand on a sauté l'animation) ; les
  // lignes (ligne0, ligne1…) font toutes le même bip
  function une(nom, quand) {
    if (!quand || E.sons.has(nom)) return;
    E.sons.add(nom);
    if (!E.saute) jouer(nom.startsWith('ligne') ? 'bilanLigne' : nom);
  }

  // Victoire : des pièces d'or tombent dans le noir (des positions tirées
  // du temps, sans état)
  function pieces(t, L, Hh) {
    for (let i = 0; i < 40; i++) {
      const v = 40 + ((i * 37) % 50);
      const y = ((t * v + i * 61) % (Hh + 20)) - 10;
      const x = (i * 97 + Math.sin(t + i) * 6) % L;
      const w = Math.max(1, Math.round(Math.abs(Math.cos(t * 6 + i)) * 3));
      ctx.globalAlpha = Math.min(1, t * 0.8) * 0.85;
      ctx.fillStyle = '#b07a2c';
      ctx.fillRect(Math.round(x - w), Math.round(y - 3), w * 2, 6);
      ctx.fillStyle = '#f4d58d';
      ctx.fillRect(Math.round(x - w), Math.round(y - 3), Math.max(1, w * 2 - 1), 5);
    }
    ctx.globalAlpha = 1;
  }

  // ----- L'image du jeu qui se brouille, puis s'éteint -----
  function brouiller(J, u) {
    const G = J.g;
    const W = J.W;
    const H = J.H;
    const src = E.dernier;
    G.fillStyle = '#000000';
    G.fillRect(0, 0, W, H);
    if (u < 0.6) {
      // Elle se déchire : des bandes décalées, des traits de couleur, des éclairs
      const v = u / 0.6;
      for (let y = 0; y < H; ) {
        const h = 2 + Math.floor(Math.random() * 14);
        const dx = Math.random() < 0.3 + v * 0.45 ? Math.round((Math.random() - 0.5) * W * 0.14 * (0.3 + v)) : 0;
        G.drawImage(src, 0, y, W, h, dx, y, W, h);
        y += h;
      }
      for (let i = 0; i < 3 + v * 8; i++) {
        G.globalAlpha = 0.4 + 0.5 * Math.random();
        G.fillStyle = ['#2fc466', '#ff4d5e', '#eafff1'][i % 3];
        G.fillRect(0, Math.floor(Math.random() * H), W, 1 + Math.floor(Math.random() * 3));
      }
      G.globalAlpha = Math.random() < 0.12 + v * 0.2 ? 0.3 : 0;
      G.fillStyle = '#eafff1';
      G.fillRect(0, 0, W, H);
      G.globalAlpha = 1;
      return;
    }
    // Il s'éteint comme un vieux tube : l'image s'écrase en une ligne qui
    // blanchit, la ligne se resserre en un point
    const v = (u - 0.6) / 0.4;
    const hv = Math.round(H * Math.pow(1 - Math.min(1, v / 0.55), 3));
    if (hv > 2) {
      G.drawImage(src, 0, 0, W, H, 0, Math.round((H - hv) / 2), W, hv);
      G.globalAlpha = Math.min(1, v * 2);
      G.fillStyle = '#eafff1';
      G.fillRect(0, Math.round((H - hv) / 2), W, hv);
      G.globalAlpha = 1;
    } else {
      const lv = v < 0.55 ? W : Math.max(2, Math.round(W * (1 - (v - 0.55) / 0.45) ** 2));
      G.fillStyle = '#eafff1';
      G.fillRect(Math.round((W - lv) / 2), Math.round(H / 2) - 1, lv, 2);
    }
  }

  // ----- Le texte du terminal -----
  const t5 = (texte, couleur, police = 'hud') => texteNet(texte, couleur, couleur === FOND ? null : LUEUR, police);
  // Vidéo inverse : un pavé vert, le texte en noir de tube
  function inverse(texte, x, y, police = 'hud') {
    const im = texteNet(texte, FOND, null, police);
    g.fillStyle = MOYEN;
    g.fillRect(x - 1, y - 1, im.width, im.height);
    g.drawImage(im, x - 1, y - 1);
  }
  // Pointillés d'un libellé à sa valeur
  function points(x0, x1, y) {
    g.fillStyle = SOMBRE;
    for (let x = x0 + ((2 - (x0 % 2)) % 2); x < x1; x += 2) g.fillRect(x, y, 1, 1);
  }
  // Une valeur à l'instant u (0 → 1) : les nombres défilent, les textes s'écrivent
  function valeurA(v, u) {
    if (typeof v === 'number') return String(Math.round(v * lisse(u)));
    const n = Math.ceil(v.length * borne(u * 2, 0, 1));
    return v.slice(0, n);
  }
  // La mise en page qui tient dans h px : interligne, taille du rang,
  // records, statut (les plus serrées : sur une toile étroite)
  function mise(h, n) {
    const L = [[11, 4, true, true], [10, 4, true, true], [10, 3, true, true], [9, 3, true, true], [8, 3, true, true], [9, 3, false, true], [8, 3, false, true], [8, 2, false, true], [7, 2, false, true], [7, 2, false, false]];
    for (const [lh, k, rec, statut] of L) {
      const rangH = 8 * k + 6; // (la lettre : 6 px de codec et son contour, × k)
      const total = 5 + 12 + (statut ? lh : 0) + 6 + n * lh + 6 + rangH + 5 + lh + (rec ? lh : 0) + 2;
      if (total <= h) return { lh, k, rec, statut, rangH };
    }
    return { lh: 7, k: 2, rec: false, statut: false, rangH: 22 };
  }

  // Le bilan dans le rectangle [ux0, uy0, ux1, uy1] (la vitre) ; le texte
  // se tient à `marge` px de ses bords (loin des coins arrondis du tube)
  function ecrire(t, [ux0, uy0, ux1, uy1], invite, marge = 0) {
    const b = E.b;
    const M = E.M;
    g.save();
    g.beginPath();
    g.rect(ux0, uy0, ux1 - ux0, uy1 - uy0);
    g.clip();
    g.fillStyle = FOND;
    g.fillRect(ux0, uy0, ux1 - ux0, uy1 - uy0);
    const [vx0, vy0, vx1, vy1] = [ux0 + marge, uy0 + marge, ux1 - marge, uy1 - marge];
    const W = vx1 - vx0;
    const H = vy1 - vy0;
    if (W < 40 || H < 40) return g.restore();
    const [a0, a1] = C.allumage;
    const u = (t - a0) / (a1 - a0);
    if (u < 1) {
      // Allumage : un point, une ligne qui s'étire, puis qui s'ouvre
      const ul = borne(u / 0.45, 0, 1);
      const uh = borne((u - 0.45) / 0.55, 0, 1);
      const l = Math.max(2, Math.round(W * lisse(ul)));
      const h = Math.max(1, Math.round(H * lisse(uh) * lisse(uh)));
      g.fillStyle = uh < 0.6 ? '#eafff1' : MOYEN;
      g.fillRect(Math.round(vx0 + (W - l) / 2), Math.round(vy0 + (H - h) / 2), l, h);
      g.restore();
      return;
    }
    const pad = 6;
    const x0 = vx0 + pad;
    const x1 = vx1 - pad;
    const n = b.lignes.length;
    // L'en-tête, en vidéo inverse : le titre et la date
    const titre = t5('RAPPORT DE MISSION', FOND);
    const date = t5(E.date, FOND);
    const haut = 5;
    const P = mise(H - haut + 5, n);
    let y = vy0 + haut;
    g.fillStyle = MOYEN;
    g.fillRect(x0 - 2, y, x1 - x0 + 4, 9);
    g.drawImage(titre, x0, y + 1);
    if (titre.width + date.width + 8 < x1 - x0) g.drawImage(date, x1 - date.width + 1, y + 1);
    y += 12;
    // Le statut, qui s'écrit
    if (P.statut) {
      const statut = b.victoire ? 'STATUT : LA BANQUE A SAUTE' : 'STATUT : MISSION ECHOUEE';
      const us = borne((t - M.allume) / 0.3, 0, 1);
      g.drawImage(t5(statut.slice(0, Math.ceil(statut.length * us)), CLAIR), x0 - 1, y);
      y += P.lh;
    }
    points(x0, x1, y + 1);
    y += 6;
    // Les lignes : libellé, pointillés, valeur (alignée à droite)
    for (let i = 0; i < n; i++) {
      const t0 = M.lignes + i * C.ligne;
      if (t < t0) break;
      const [libelle, valeur, suffixe, record] = b.lignes[i];
      const ul = borne((t - t0) / C.compte, 0, 1);
      const gl = t5(libelle, MOYEN);
      g.drawImage(gl, x0 - 1, y);
      let texte = valeurA(valeur, ul) + (ul >= 1 ? suffixe : '');
      // (trop long : coupé)
      const place = x1 - x0 - gl.width - 10;
      while (texte.length > 1 && t5(texte, CLAIR).width > place) texte = texte.slice(0, -1);
      const d = t5(texte, CLAIR);
      const xd = x1 - d.width + 1;
      if (record && ul >= 1 && Math.floor(t * 2.5) % 2 === 0) inverse(texte, xd + 1, y + 1);
      else g.drawImage(d, xd, y);
      points(x0 + gl.width + 1, xd - 2, y + 5);
      y += P.lh;
    }
    if (t < M.lignes + n * C.ligne) {
      // (le curseur, sous la dernière ligne écrite)
      if (Math.floor(t * 6) % 2 === 0) {
        g.fillStyle = CLAIR;
        g.fillRect(x0, y + 1, 4, 5);
      }
      return g.restore();
    }
    // Le rang : la lettre dans son cadre, qui tombe (elle grossit puis se pose)
    y = Math.max(y, vy0 + haut + 12 + (P.statut ? P.lh : 0) + 6 + n * P.lh);
    points(x0, x1, y + 1);
    y += 6;
    if (t >= M.rang) {
      const ur = borne((t - M.rang) / 0.14, 0, 1);
      const k = P.k + Math.round((1 - ur) * 3);
      const lettre = texteNet(b.rang, CLAIR, LUEUR, 'codec');
      const cote = P.rangH;
      const large = lettre.width * P.k + 6; // (le cadre : la lettre posée, et 3 px autour)
      g.fillStyle = MOYEN;
      g.fillRect(x0 - 1, y, large, cote);
      g.fillStyle = FOND;
      g.fillRect(x0, y + 1, large - 2, cote - 2);
      if (ur < 1) {
        g.fillStyle = '#eafff1';
        g.globalAlpha = 1 - ur;
        g.fillRect(x0, y + 1, large - 2, cote - 2);
        g.globalAlpha = 1;
      }
      const lw = lettre.width * k;
      const lh = lettre.height * k;
      g.imageSmoothingEnabled = false;
      g.drawImage(lettre, Math.round(x0 - 1 + (large - lw) / 2), Math.round(y + (cote - lh) / 2), lw, lh);
      // À droite : RANG, le nom de code qui s'écrit, la note
      const xr = x0 + large + 5;
      g.drawImage(t5('RANG', MOYEN), xr, y + 1);
      const nom = b.nom;
      const un = borne((t - M.rang - 0.2) / Math.max(0.2, nom.length * 0.04), 0, 1);
      const police = texteNet(nom, CLAIR, LUEUR, 'codec').width <= x1 - xr ? 'codec' : 'hud';
      const nm = texteNet(nom.slice(0, Math.ceil(nom.length * un)), CLAIR, LUEUR, police);
      if (un > 0) g.drawImage(nm, xr - 1, Math.round(y + cote / 2 - nm.height / 2));
      if (un >= 1) {
        const note = t5(`NOTE ${b.note} / 100`, MOYEN);
        g.drawImage(note, xr, y + cote - note.height);
      }
    }
    y += P.rangH + 5;
    // En bas : les records (s'il y a la place), puis l'invite
    if (t >= M.fin) {
      const R = E.rec.records;
      if (P.rec) {
        let r = t5(`PARTIES ${R.parties ?? 1}  VICTOIRES ${R.victoires ?? 0}  MEILLEUR RANG ${R.rang ?? b.rang}`, '#22995a');
        if (r.width > x1 - x0 + 2) r = t5(`PARTIES ${R.parties ?? 1}  VICTOIRES ${R.victoires ?? 0}  RANG MAX ${R.rang ?? b.rang}`, '#22995a');
        g.drawImage(r, x0 - 1, y);
        y += P.lh;
      }
      const p = t5(invite ? "> EN ATTENTE DE L'HOTE" : '> ENTREE : NOUVELLE PARTIE', CLAIR);
      g.drawImage(p, x0 - 1, y);
      if (Math.floor(t * 2.5) % 2 === 0) {
        g.fillStyle = CLAIR;
        g.fillRect(x0 + p.width, y + 1, 4, 5);
      }
    }
    g.restore();
  }

  // Les lignes de balayage et une bande qui descend
  function tube(t, [x0, y0, x1, y1]) {
    const W = x1 - x0;
    const H = y1 - y0;
    g.fillStyle = '#000000';
    g.globalAlpha = 0.22;
    for (let y = y0 + 1; y < y1; y += 2) g.fillRect(x0, y, W, 1);
    const u = (t % 3.2) / 3.2;
    const haut = 14;
    const by = Math.round(y0 - haut + u * (H + haut));
    g.fillStyle = MOYEN;
    for (let k = 0; k < haut; k++) {
      const yy = by + k;
      if (yy < y0 || yy >= y1) continue;
      g.globalAlpha = 0.07 * Math.sin(((k + 0.5) / haut) * Math.PI);
      g.fillRect(x0, yy, W, 1);
    }
    g.globalAlpha = 1;
  }
  // Le terminal entier (texte et balayage) dans un rectangle
  function terminal(t, r, invite, marge) {
    ecrire(t, r, invite, marge);
    if (t >= E.M.allume) tube(t, r);
  }

  // La marge du texte dans la vitre : ses coins restent dans l'arrondi du tube
  const marge = () => Math.max(6, Math.round(S.coin * 0.36));

  // Sans 3D : le terminal seul, au milieu du noir
  function sansScene(t, L, Hh, invite) {
    ctx.fillStyle = NOIR;
    ctx.globalAlpha = Math.min(1, (t - C.tenue) / 0.4);
    ctx.fillRect(0, 0, L, Hh);
    ctx.globalAlpha = 1;
    if (E.b.victoire) pieces(t, L, Hh);
    if (t < C.allumage[0]) return;
    let H = Math.round(C.hauteurEcran * Hh);
    let W = Math.round(H * FORMAT);
    if (W > 0.96 * L) {
      W = Math.round(0.96 * L);
      H = Math.round(W / FORMAT);
    }
    const x0 = Math.round((L - W) / 2);
    const y0 = Math.round((Hh - H) / 2);
    g = ctx;
    terminal(t, [x0, y0, x0 + W, y0 + H], invite, Math.round(0.05 * H));
  }

  // Chaque image, par-dessus tout ; options.invite : en ligne, chez un
  // invité (seul l'hôte relance la partie)
  function dessiner(m, dt, options = {}) {
    if (!(m.perdu || m.victoire)) {
      E = null;
      return;
    }
    if (!E) demarrer(m);
    E.t += dt;
    const t = E.t;
    const L = toile.width;
    const Hh = toile.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // D'abord le jeu tel quel : la mort se voit
    if (t < C.tenue) return;
    une('bilanRecul', true);
    if (S === null) preparer(); // (la fin arrive avant que la scène soit prête)
    if (!S) return sansScene(t, L, Hh, options.invite);
    S.dimensionner(L, Hh);
    const J = S.jeu;
    const [c0, c1] = C.coupure;
    const [a0, a1] = C.allumage;
    const lecture = C.camera[2];
    // Ce que montre la dalle, et la lumière qu'elle jette
    if (t < c0 && !E.saute) {
      // l'image du jeu, telle qu'elle est en ce moment sous l'écran de fin
      J.g.fillStyle = '#000000';
      J.g.fillRect(0, 0, J.W, J.H);
      J.g.drawImage(toile, J.x, J.y);
      S.montrer('jeu');
      const c = moyenne(toile);
      E.lueur = E.lueur ? E.lueur.map((v, i) => v + (c[i] - v) * 0.25) : c;
      S.eclairer(E.lueur, C.lueur);
    } else if (t < c1 && !E.saute) {
      if (!E.dernier) {
        E.dernier = document.createElement('canvas');
        E.dernier.width = J.W;
        E.dernier.height = J.H;
        E.dernier.getContext('2d').drawImage(J.toile, 0, 0);
      }
      const u = (t - c0) / (c1 - c0);
      brouiller(J, u);
      S.montrer('jeu');
      S.eclairer(E.lueur ?? [200, 220, 255], C.lueur * (u < 0.6 ? 0.4 + Math.random() * 0.9 : 1.6 * (1 - u)));
    } else if (t < a0) {
      S.montrer(null);
      S.eclairer(MOYEN, 0);
    } else {
      // le terminal : écrit sur la dalle tant que la caméra bouge
      const T = S.terminal;
      if (t < lecture) {
        T.g.fillStyle = '#000000';
        T.g.fillRect(0, 0, T.W, T.H);
        g = T.g;
        terminal(t, [T.x, T.y, T.x + T.l, T.y + T.h], options.invite, marge());
        g = ctx;
      }
      S.montrer('terminal', t < lecture);
      const ua = borne((t - a0) / (a1 - a0), 0, 1);
      S.eclairer(MOYEN, C.lueur * 0.8 * lisse(ua) * (ua < 1 ? 1.4 : 1));
    }
    // Le noir de la pièce (et les pièces d'or), puis la scène
    ctx.fillStyle = NOIR;
    ctx.fillRect(0, 0, L, Hh);
    if (E.b.victoire) pieces(t, L, Hh);
    S.cadrer(t);
    const image = S.rendre();
    // (une secousse quand le rang tombe)
    const dr = t - E.M.rang;
    const dy = dr > 0 && dr < 0.15 ? Math.round(Math.sin(dr * 70) * 2) : 0;
    ctx.drawImage(image, 0, dy);
    // La caméra est posée : le terminal à plat, pixel pour pixel, et les
    // coins arrondis du tube par-dessus (repris de l'image 3D, rangée par
    // rangée : ce qui est hors du quart de cercle)
    if (t >= lecture && t >= a0) {
      const [x0, y0, x1, y1] = S.rect;
      g = ctx;
      terminal(t, [x0, y0 + dy, x1, y1 + dy], options.invite, marge());
      const r = S.coin;
      for (let i = 0; i < r; i++) {
        const w = Math.ceil(r - Math.sqrt(Math.max(0, r * r - (r - i - 0.5) ** 2)));
        if (w <= 0) continue;
        for (const [x, y] of [[x0, y0 + i], [x1 - w, y0 + i], [x0, y1 - 1 - i], [x1 - w, y1 - 1 - i]]) ctx.drawImage(image, x, y, w, 1, x, y + dy, w, 1);
      }
    }
    une('ecranCoupe', t >= c0);
    une('tubeAllume', t >= a0);
    for (let i = 0; i < E.b.lignes.length; i++) une(`ligne${i}`, t >= E.M.lignes + i * C.ligne);
    une('bilanRang', t >= E.M.rang);
  }

  return {
    dessiner,
    // Tout est écrit : Entrée relance la partie
    complet: () => !!E && E.t >= E.M.fin,
    // Entrée pendant l'animation : tout tout de suite
    passer() {
      if (!E || E.t < 0.6) return; // (le clic du tir qui tuait : pas encore)
      E.saute = true;
      for (let i = 0; i < E.b.lignes.length; i++) E.sons.add(`ligne${i}`);
      for (const n of ['bilanRecul', 'ecranCoupe', 'tubeAllume', 'bilanRang']) E.sons.add(n);
      E.t = Math.max(E.t, E.M.fin);
    },
  };
}

// Dessin du lancer de dé (jeu/de.js), par-dessus le jeu, en coordonnées
// d'écran. Le dé est un vrai cube en 3D : chaque face visible est sa texture
// (pips) posée en perspective, ombrée selon la lumière, puis le tout est
// ramené en pixels nets (tout ou rien) avec un contour d'un pixel, comme un
// sprite. Le dé grossit ou rétrécit dans le calcul 3D lui-même : les pixels
// restent toujours carrés.
//
// Pendant le lancer : voile qui assombrit, traînée quand il va vite, ombre au
// sol, poussière à chaque rebond. Au résultat : petit saut, éclair blanc,
// onde, confettis, nom de l'effet qui tombe lettre par lettre, puis le dé
// s'envole se ranger en bas à gauche (interface : effet en cours, jauge).

import { texteNet, lettresNettes } from './texte.js';
import { biais, socle } from './biais.js';
import { FACES, qTourner, qAxe, qMul, qDe, imageA } from '../jeu/de.js';

const ENCRE = '#2e222f';
const CONTOUR = [10, 7, 13];
// Axes de la texture sur chaque face (u → droite, v → bas de la texture)
const AXES = FACES.map((n) => {
  const u = n[2] ? [1, 0, 0] : n[0] ? [0, 1, 0] : [0, 0, 1];
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return { u, v };
});
// Pips de chaque face sur une grille 3 × 3
const PIPS = [[[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]], [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]];

const LUMIERE = (() => {
  const l = [-0.5, 0.35, 0.8];
  const n = Math.hypot(...l);
  return l.map((c) => c / n);
})();

function texture(face, N, D) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = D.couleurs.face;
  g.fillRect(0, 0, N, N);
  // Bords arrondis : un liseré plus sombre, coins encore plus sombres
  g.fillStyle = D.couleurs.bord;
  g.fillRect(0, 0, N, 1);
  g.fillRect(0, N - 1, N, 1);
  g.fillRect(0, 0, 1, N);
  g.fillRect(N - 1, 0, 1, N);
  g.fillStyle = D.couleurs.coin;
  for (const [x, y] of [[0, 0], [N - 1, 0], [0, N - 1], [N - 1, N - 1], [1, 0], [0, 1], [N - 2, 0], [N - 1, 1], [0, N - 2], [1, N - 1], [N - 1, N - 2], [N - 2, N - 1]]) g.fillRect(x, y, 1, 1);
  const pas = Math.round(N / 4);
  const t = Math.max(2, Math.round(N / 5)); // taille d'un pip
  const pip = (cx, cy, taille, couleur, reflet) => {
    const x0 = Math.round(cx - taille / 2);
    const y0 = Math.round(cy - taille / 2);
    g.fillStyle = couleur;
    g.fillRect(x0 + 1, y0, taille - 2, taille);
    g.fillRect(x0, y0 + 1, taille, taille - 2);
    if (reflet) {
      g.fillStyle = reflet;
      g.fillRect(x0 + 1, y0 + 1, 1, 1);
    }
  };
  if (face === 1) pip(N / 2, N / 2, Math.round(N * 0.32), D.couleurs.un, '#ff9aa8');
  else for (const [i, j] of PIPS[face - 1]) pip(N / 2 + (i - 1) * pas, N / 2 + (j - 1) * pas, t, D.couleurs.pip ?? ENCRE, null);
  return c;
}

const lisse = (u) => u * u * (3 - 2 * u);
const enCloche = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const retour = (u, s = 2.2) => 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);

// options.hud = false (dé de destin) : pas d'interface ; après le résultat,
// le dé s'en va en tournoyant au lieu d'aller se ranger.
export function creerRenduDe(toile, D, options = {}) {
  const avecHud = options.hud !== false;
  const ctx = toile.getContext('2d');
  const N = D.arete;
  const h = N / 2;
  const textures = [1, 2, 3, 4, 5, 6].map((f) => texture(f, N, D));
  const S = Math.ceil(N * 1.8 * 1.6) + 6;
  const toileDe = document.createElement('canvas');
  toileDe.width = toileDe.height = S;
  const g = toileDe.getContext('2d', { willReadFrequently: true });
  const sp = Math.sin(D.vue);
  const cp = Math.cos(D.vue);
  // Projection d'un vecteur du plateau sur l'écran (vue de face et d'en haut)
  const P = (v, k) => [v[0] * k, (v[1] * sp - v[2] * cp) * k];

  const particules = [];
  const anneaux = [];

  const milieuDe = [0, 0]; // (rendre : le milieu des pixels pleins du dernier dé rendu)
  // Le dé orienté par q, à l'échelle k, dans toileDe (centré)
  function rendre(q, k, flash = 0) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, S, S);
    g.imageSmoothingEnabled = false;
    const c = S / 2;
    FACES.forEach((nl, i) => {
      const n = qTourner(q, nl);
      if (n[1] * cp + n[2] * sp <= 0.002) return; // face de dos
      const u = qTourner(q, AXES[i].u);
      const v = qTourner(q, AXES[i].v);
      const o = P([0, 1, 2].map((a) => (n[a] - u[a] - v[a]) * h), k);
      const a = P(u, k);
      const b = P(v, k);
      g.setTransform(a[0], a[1], b[0], b[1], c + o[0], c + o[1]);
      g.drawImage(textures[i], 0, 0);
      const l = n[0] * LUMIERE[0] + n[1] * LUMIERE[1] + n[2] * LUMIERE[2];
      const ombre = Math.max(0, Math.min(0.7, 0.55 - 0.6 * l));
      if (ombre > 0.01) {
        g.globalAlpha = ombre;
        g.fillStyle = ENCRE;
        g.fillRect(0, 0, N, N);
      }
      if (l > 0.8 || flash > 0) {
        g.globalAlpha = Math.min(1, Math.max(0, (l - 0.8) * 1.4) + flash);
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, N, N);
      }
      g.globalAlpha = 1;
    });
    // Pixels nets (tout ou rien) puis contour d'un pixel
    g.setTransform(1, 0, 0, 1, 0, 0);
    const im = g.getImageData(0, 0, S, S);
    const d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 100 ? 255 : 0;
    const plein = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) plein[i] = d[i * 4 + 3] ? 1 : 0;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        if (plein[i]) continue;
        if ((x > 0 && plein[i - 1]) || (x < S - 1 && plein[i + 1]) || (y > 0 && plein[i - S]) || (y < S - 1 && plein[i + S])) {
          d[i * 4] = CONTOUR[0];
          d[i * 4 + 1] = CONTOUR[1];
          d[i * 4 + 2] = CONTOUR[2];
          d[i * 4 + 3] = 255;
        }
      }
    g.putImageData(im, 0, 0);
    // (le milieu de ses pixels pleins : la carte du HUD centre le dé dessus)
    let [x0, y0, x1, y1] = [S, S, -1, -1];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++)
        if (d[(y * S + x) * 4 + 3]) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
    milieuDe[0] = x1 < 0 ? S / 2 : (x0 + x1 + 1) / 2;
    milieuDe[1] = x1 < 0 ? S / 2 : (y0 + y1 + 1) / 2;
    return toileDe;
  }

  // Centre du dé à l'écran pour une position du plateau
  const ecran = (im) => [im.x, im.y - im.z * cp];
  const poser = (x, y, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(toileDe, Math.round(x - S / 2), Math.round(y - S / 2));
    ctx.globalAlpha = 1;
  };

  function ombreSol(x, y, z, k = 1) {
    const haut = Math.min(1, z / 90);
    const rx = h * 1.35 * k * (1 - 0.4 * haut);
    const ry = rx * 0.42;
    ctx.globalAlpha = 0.38 * (1 - 0.6 * haut);
    ctx.fillStyle = '#0a070d';
    for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
      const l = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
      ctx.fillRect(Math.round(x - l), Math.round(y + dy), Math.round(l * 2), 1);
    }
    ctx.globalAlpha = 1;
  }

  function eclabousser(x, y, n, couleurs, force, haut = false) {
    for (let i = 0; i < n; i++) {
      const a = haut ? -Math.PI / 2 + (Math.random() - 0.5) * 2.6 : Math.random() < 0.5 ? Math.PI + (Math.random() - 0.5) * 0.9 : (Math.random() - 0.5) * 0.9;
      const v = force * (0.5 + Math.random() * 0.7);
      particules.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (haut ? 40 : 15), t: 0, vie: haut ? 0.7 + Math.random() * 0.5 : 0.25 + Math.random() * 0.2, couleur: couleurs[i % couleurs.length], taille: haut && Math.random() < 0.5 ? 2 : 1, gravite: haut ? 320 : 120, clignote: haut });
    }
  }

  function majParticules(dt) {
    for (const p of particules) {
      p.t += dt;
      p.vx *= Math.exp(-2.5 * dt);
      p.vy += p.gravite * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = particules.length - 1; i >= 0; i--) if (particules[i].t >= particules[i].vie) particules.splice(i, 1);
    for (const a of anneaux) a.t += dt;
    for (let i = anneaux.length - 1; i >= 0; i--) if (anneaux[i].t >= anneaux[i].vie) anneaux.splice(i, 1);
  }

  function dessinerParticules() {
    for (const p of particules) {
      const u = p.t / p.vie;
      if (p.clignote && u > 0.6 && Math.floor(p.t * 30) % 2) continue;
      ctx.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      ctx.fillStyle = p.couleur;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.taille, p.taille);
    }
    // Ondes : cercles d'un pixel qui s'élargissent
    for (const a of anneaux) {
      const u = a.t / a.vie;
      const r = a.r * (1 - Math.pow(1 - u, 3));
      ctx.globalAlpha = 1 - u;
      ctx.fillStyle = a.couleur;
      const n = Math.max(12, Math.round(r * 5));
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round(a.x + Math.cos(t) * r), Math.round(a.y + Math.sin(t) * r * 0.75), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Nom de l'effet, sous le dé : chaque lettre surgit à son tour avec un rebond
  function dessinerNom(F, cx, y, tr, fondu) {
    const k = 2;
    const mot = lettresNettes(F.nom, F.couleur);
    const x0 = Math.round(cx - (mot.largeur * k) / 2);
    for (const { image, x, i } of mot.lettres) {
      const u = Math.max(0, Math.min(1, (tr - 0.1 - i * 0.035) / 0.28));
      if (u <= 0) continue;
      const vague = F.face === 6 ? Math.round(Math.sin(tr * 9 - i * 0.7) * 1.5) : 0;
      const dy = Math.round((1 - retour(u)) * 12) + vague;
      ctx.globalAlpha = Math.min(1, u * 3) * fondu;
      ctx.drawImage(image, x0 + x * k, y + dy, image.width * k, image.height * k);
    }
    const tout = { height: mot.hauteur };
    const sous = texteNet(F.texte, '#f1e6cf');
    const us = Math.max(0, Math.min(1, (tr - 0.45) / 0.2));
    ctx.globalAlpha = us * fondu;
    ctx.drawImage(sous, Math.round(cx - sous.width / 2), Math.round(y + tout.height * k + 3 + (1 - us) * 4));
    ctx.globalAlpha = 1;
  }

  // Place du dé dans l'interface (bas gauche) : sur sa carte s'il en a une
  // (place, passée à dessiner : rendu/dessin.js deHud), sinon dans le coin
  let place = null;
  const centreCarte = () => [place.x + place.col / 2 + Math.round(((place.h - 1) * place.pente) / 2), place.y + place.h / 2];
  const hud = () => (place ? [centreCarte()[0], toile.height - (place.H - centreCarte()[1])] : [16, toile.height - 16]);
  const kHud = 0.6;
  let popHud = 0;
  let suivie = 0; // jauge affichée (rattrape la vraie)
  let tempsHud = 0;
  // Dé de l'interface : face `face` au-dessus, un peu tourné
  const qFace = (face, angle, penche = 0) => qMul(qAxe([1, 0, 0], penche), qMul(qAxe([0, 0, 1], angle), qDe(FACES[face - 1], [0, 0, 1])));

  // de : état (jeu/de.js), m : le monde (effet en cours), dt : temps réel,
  // cle : image de la touche du dé (ou null) ; carte : { place, cible } la
  // carte du dé de l'interface (rendu/dessin.js : sa place, et le contexte
  // de son panneau incliné, ou null : l'écran)
  function dessiner(de, m, dt, cle, carte = null) {
    place = carte?.place ?? null;
    majParticules(dt);
    tempsHud += dt;
    popHud = Math.max(0, popHud - dt);
    const L = toile.width;
    const H = toile.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Voile : le jeu s'assombrit pendant le ralenti
    if (de.ralenti > 0.01) {
      ctx.globalAlpha = de.ralenti * D.voile;
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(0, 0, L, H);
      ctx.globalAlpha = 1;
    }

    const l = de.lancer;
    if (l) {
      // Nouveaux rebonds : poussière et petite onde au point d'impact
      for (const c of l.chocs) {
        eclabousser(c.x, c.y, 4 + Math.round(c.choc * 6), ['#d8d0c4', '#9a90a8', '#f1e6cf'], 40 + 90 * c.choc);
        anneaux.push({ x: c.x, y: c.y, r: 6 + 10 * c.choc, t: 0, vie: 0.25, couleur: '#f1e6cf' });
      }
      l.chocs.length = 0;
      const fin = l.images.at(-1);
      if (l.tr < 0) {
        const im = imageA(l, l.t);
        const [x, y] = ecran(im);
        ombreSol(im.x, im.y, im.z);
        // Traînée quand il file
        const avant = imageA(l, l.t - 1 / 60);
        const vitesse = Math.hypot(im.x - avant.x, im.y - im.z * cp - (avant.y - avant.z * cp)) * 60;
        rendre(im.q, 1 + im.z * 0.003);
        if (vitesse > 140) {
          for (const [dt2, a] of [[0.045, 0.14], [0.025, 0.28]]) {
            const p = imageA(l, l.t - dt2);
            const [px, py] = ecran(p);
            poser(px, py, a);
          }
        }
        poser(x, y, Math.min(1, l.t / 0.05));
      } else {
        const tr = l.tr;
        const F = (l.faces ?? D.faces)[l.face - 1];
        const [x0, y0] = ecran(fin);
        if (!l.revele) {
          // Le résultat : éclair, onde, confettis
          l.revele = true;
          anneaux.push({ x: x0, y: y0, r: 46, t: 0, vie: 0.45, couleur: F.couleur });
          anneaux.push({ x: x0, y: y0, r: 28, t: -0.06, vie: 0.4, couleur: '#ffffff' });
          eclabousser(x0, y0 - 4, l.face === 6 ? 40 : 22, [F.couleur, '#ffffff', F.couleur, '#f4d58d'], 150, true);
        }
        // Éclair de tout l'écran, léger (plus fort au jackpot)
        if (tr < 0.18) {
          ctx.globalAlpha = (1 - tr / 0.18) * (l.face === 6 ? 0.35 : 0.15);
          ctx.fillStyle = l.face === 1 ? '#e0566c' : '#ffffff';
          ctx.fillRect(0, 0, L, H);
          ctx.globalAlpha = 1;
        }
        // Saut et gonflement, puis envol vers l'interface
        const saut = tr < 0.22 ? Math.sin((Math.PI * tr) / 0.22) * 7 : 0;
        const gonfle = tr < 0.05 ? (tr / 0.05) * 0.5 : 0.5 * Math.exp(-(tr - 0.05) * 8) * Math.cos((tr - 0.05) * 26);
        const u = Math.max(0, Math.min(1, (tr - D.envol) / (D.fin - D.envol)));
        const e = enCloche(u);
        const [hx, hy] = avecHud ? hud() : [x0, y0 - 30];
        const bx = x0 + (hx - x0) * e;
        const by = y0 + (hy - y0) * e - Math.sin(Math.PI * e) * (avecHud ? 40 : 0);
        const k = (1 + gonfle) * (1 - e) + (avecHud ? kHud : 0.05) * e;
        const q = qMul(qAxe([0, 0, 1], e * Math.PI * (avecHud ? 0.5 : 3)), fin.q);
        if (u < 0.5) ombreSol(fin.x, fin.y, saut, 1 - u * 2);
        rendre(q, k, tr < 0.12 ? 1 - tr / 0.12 : 0);
        poser(bx, by - saut);
        // Nom de l'effet au-dessus
        const fondu = tr > D.envol - 0.15 ? Math.max(0, 1 - (tr - D.envol + 0.15) / 0.25) : 1;
        if (fondu > 0) dessinerNom(F, x0, Math.round(y0 + N * 0.9 + 6), tr, fondu);
        if (u >= 1 || tr >= D.fin - dt) popHud = 0.25;
      }
    }
    dessinerParticules();

    // Interface : le dé rangé, l'effet en cours, la jauge
    const part = Math.min(1, m.charge / D.charge);
    if (part < suivie) suivie = part; // vidée par un lancer
    suivie += (part - suivie) * (1 - Math.exp(-5 * dt));
    if (avecHud && place && (!l || l.tr >= D.fin - 0.001)) dessinerCarte(de, m, cle, carte.cible ?? ctx);
    else if (avecHud && (!l || l.tr >= D.fin - 0.001)) {
      const [hx0, hy] = hud();
      const hx = hx0 + (de.refus > 0 ? Math.round(Math.sin(de.refus * 70) * 2 * (de.refus / 0.35)) : 0);
      const pret = de.plein;
      const pop = popHud > 0 ? Math.sin((popHud / 0.25) * Math.PI) * 0.25 : 0;
      const angle = 0.45 + (pret ? Math.sin(tempsHud * 1.7) * 0.25 : 0);
      const penche = pret ? Math.sin(tempsHud * 2.3) * 0.12 : 0;
      rendre(qFace(de.derniere, angle, penche), kHud + pop);
      poser(hx, hy - (pret ? Math.round(Math.abs(Math.sin(tempsHud * 3.4)) * 1.5) : 0), pret || m.chance ? 1 : 0.55);
      const xt = hx + 12;
      const lb = 44;
      const c = m.chance;
      // De bas en haut : la jauge (hy + 3), la barre de durée de l'effet juste
      // au-dessus, puis le nom de l'effet, posé sur la barre sans la toucher.
      const yj = hy + 3;
      if (c) {
        const yb = yj - 7;
        ctx.fillStyle = '#0a070d';
        ctx.fillRect(xt, yb, lb + 2, 4);
        ctx.fillStyle = '#3b2f46';
        ctx.fillRect(xt + 1, yb + 1, lb, 2);
        ctx.fillStyle = c.couleur;
        ctx.fillRect(xt + 1, yb + 1, Math.ceil((lb * c.t) / c.duree), 2);
        const nom = texteNet(c.nom, c.couleur);
        ctx.drawImage(nom, xt, yb - 1 - nom.height);
      }
      // Jauge : ce qui vient d'être gagné apparaît en blanc, puis se remplit
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(xt, yj - 1, lb + 2, 5);
      ctx.fillStyle = '#3b2f46';
      ctx.fillRect(xt + 1, yj, lb, 3);
      if (pret) {
        const lueur = 0.5 + 0.5 * Math.sin(tempsHud * 8);
        ctx.fillStyle = '#f4d58d';
        ctx.fillRect(xt + 1, yj, lb, 3);
        ctx.globalAlpha = lueur * 0.7;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(xt + 1, yj, lb, 1);
        ctx.globalAlpha = 1;
        if (cle) ctx.drawImage(cle, xt + lb + 5, Math.round(yj + 1 - cle.height / 2));
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(xt + 1, yj, Math.round(lb * part), 3);
        ctx.fillStyle = '#c9a65a';
        ctx.fillRect(xt + 1, yj, Math.round(lb * suivie), 3);
        ctx.fillStyle = '#f4d58d';
        ctx.fillRect(xt + 1, yj, Math.round(lb * suivie), 1);
      }
    }
    ctx.restore();
  }

  // Sur la carte du dé (rendu/dessin.js, dessinerPlaqueDe, qui a posé sa
  // plaque) : à gauche, le dé en 3D centré sur un socle un peu clair (il se
  // balance et sautille quand il est prêt, tremble quand on le lance trop
  // tôt) ; à droite, sur la même ligne, le ruban à cheval sur le bord haut
  // (DE, DE PRET avec la touche, ou le nom de l'effet en cours dans sa
  // couleur), la durée de l'effet en fine barre et la jauge en biais (ce
  // qui vient d'être gagné en blanc, puis l'or ; pleine : elle luit).
  // g : où dessiner (coordonnées de la carte).
  function dessinerCarte(de, m, cle, g) {
    const P = place;
    const vert = options.vert ?? '#3dff7f';
    const or = '#f4d58d';
    const pret = de.plein;
    const c = m.chance;
    const part = Math.min(1, m.charge / D.charge);
    // Le socle et le dé, centrés dans la colonne de gauche
    const [cx, cy] = centreCarte();
    socle(g, cx, cy, P.col - 4, P.h - 4, P.pente);
    const tremble = de.refus > 0 ? Math.round(Math.sin(de.refus * 70) * 2 * (de.refus / 0.35)) : 0;
    const pop = popHud > 0 ? Math.sin((popHud / 0.25) * Math.PI) * 0.2 : 0;
    // (il se balance toujours un peu, comme la mallette et la liasse ; plus fort prêt)
    const angle = 0.45 + Math.sin(tempsHud * 1.7) * (pret ? 0.25 : 0.1);
    const penche = Math.sin(tempsHud * 2.3) * (pret ? 0.12 : 0.05);
    rendre(qFace(de.derniere, angle, penche), kHud * 0.85 + pop);
    const sautille = pret ? Math.round(Math.abs(Math.sin(tempsHud * 3.4)) * 1.5) : 0;
    g.globalAlpha = pret || c ? 1 : 0.85;
    g.drawImage(toileDe, Math.round(cx + tremble - milieuDe[0]), Math.round(cy - sautille - milieuDe[1]));
    g.globalAlpha = 1;
    // Le ruban, à cheval sur le bord haut, au-dessus de la jauge
    const bx = P.x + P.col + 2;
    const lb = P.l - P.col - 8;
    const texte = c ? c.nom : pret ? 'DE PRET' : 'DE';
    const couleur = c ? c.couleur : pret ? or : vert;
    const t = texteNet(texte, '#0a070d', couleur, 'hud');
    const rx = bx + Math.round((P.h - 1) * P.pente) + 2;
    biais(g, rx, P.y - 5, t.width + 10, t.height + 3, -0.6, couleur);
    g.drawImage(t, rx + 4, P.y - 4);
    if (pret && cle) g.drawImage(cle, rx + t.width + 14, P.y - 5 + Math.round((t.height + 3 - cle.height) / 2));
    // La durée de l'effet (fine), puis la jauge, centrées dans la carte sous le ruban
    const yj = P.y + Math.round(P.h / 2) + 1;
    if (c) {
      biais(g, bx, yj - 4, lb, 2, -0.5, '#2c3438');
      biais(g, bx, yj - 4, Math.max(1, Math.ceil((lb * c.t) / c.duree)), 2, -0.5, c.couleur);
    }
    biais(g, bx, yj, lb, 4, -0.5, '#2c3438');
    if (pret) {
      biais(g, bx, yj, lb, 4, -0.5, or);
      g.globalAlpha = (0.5 + 0.5 * Math.sin(tempsHud * 8)) * 0.7;
      g.fillStyle = '#ffffff';
      g.fillRect(bx - 1, yj, lb, 1);
      g.globalAlpha = 1;
    } else {
      if (part > suivie) biais(g, bx, yj, Math.round(lb * part), 4, -0.5, '#ffffff');
      if (suivie > 0.005) biais(g, bx, yj, Math.round(lb * suivie), 4, -0.5, or);
    }
  }

  return { dessiner };
}

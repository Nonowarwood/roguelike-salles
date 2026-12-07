// La transmission du début (jeu/intro.js, CONFIG.briefing) : par-dessus la
// scène assombrie et rayée, deux écrans en biais dans le langage du HUD (la
// Dame de Pique à gauche, l'agent à droite : rendu/portraits.js), au milieu
// la console du canal (un pique, le numéro, le signal qui bat avec la voix,
// une flèche vers qui parle) ; dessous, la carte du dialogue : le ruban du
// nom, le texte qui s'écrit (police codec), ▼ quand la réplique est finie,
// et les touches. Les écrans s'allument comme un vieux tube (une ligne qui
// s'ouvre) et s'éteignent pareil quand la transmission se coupe.

import { texteNet, lettresNettes, enAscii } from './texte.js';
import { biais, plaque } from './biais.js';
import { portrait } from './portraits.js';

const NOIR = '#0a070d';
const VERT = '#3dff7f';
const VERT_SOMBRE = '#0f3d22';
const OR = '#f4d58d';
const TERNE = '#5f6b70';
const BLANC = '#f1e6cf';
const ECRAN = '#030c07';
const PENTE = -0.25; // (les cartes, comme le HUD)
const PENTE_ECRAN = -0.15; // (les écrans, moins penchés : le portrait est grand)
const K = 3; // (les portraits, pixels triplés)

const lisse = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// Le pique, en pixels (le canal ; le même que l'épingle de la dame)
const PIQUE = ['...x...', '..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', 'xx.x.xx', '...x...', '..xxx..'];

export function creerRenduBriefing(toile, cfg) {
  const ctx = toile.getContext('2d');
  const B = cfg.briefing;
  // Les lignes d'une réplique, coupées à la largeur (gardées)
  const coupes = new Map();
  function lignes(i, largeur) {
    const cle = `${i}|${largeur}`;
    if (coupes.has(cle)) return coupes.get(cle);
    const mots = enAscii(B.repliques[i].texte).split(' ');
    const L = [];
    let l = '';
    for (const m of mots) {
      const essai = l ? `${l} ${m}` : m;
      if (l && lettresNettes(essai, BLANC, NOIR, 'codec').largeur > largeur) {
        L.push(l);
        l = m;
      } else l = essai;
    }
    if (l) L.push(l);
    coupes.set(cle, L);
    return L;
  }

  // Un écran : le cadre en biais, le fond vert sombre rayé, le portrait
  // (allumé : `on` de 0 à 1, la ligne qui s'ouvre), plus pâle et brouillé
  // quand l'autre parle ; la bande claire qui descend sur celui qui parle
  function ecran(x, y, l, h, nom, on, parle, bouche, t) {
    plaque(ctx, x, y, l, h, PENTE_ECRAN, { accent: parle ? VERT : VERT_SOMBRE, filet: parle ? VERT : '#1f7a45', ombre: [3, 3] });
    // L'écran : tout l'intérieur de la carte, penché comme elle (en marches
    // d'un pixel) ; le portrait, droit, au milieu, et tout ce qui passe
    // dessus (lignes du tube, reflet, neige, l'allumage) rogné à sa forme
    const ix = x + 3;
    const iy = y + 3;
    const il = l - 6;
    const ih = h - 6;
    const rx = (r) => Math.round(ix + (ih - 1 - r) * PENTE_ECRAN); // (bord gauche de la rangée r)
    const forme = () => {
      ctx.beginPath();
      for (let r = 0; r < ih; r++) ctx.rect(rx(r), iy + r, il, 1);
    };
    const bx = rx(0); // (la boîte autour de l'écran)
    const bl = rx(ih - 1) + il - bx;
    ctx.save();
    forme();
    ctx.clip();
    ctx.fillStyle = ECRAN;
    ctx.fillRect(bx, iy, bl, ih);
    if (on <= 0) {
      ctx.restore();
      return;
    }
    // L'écran s'allume : une ligne qui s'ouvre en hauteur
    const hv = Math.max(1, Math.round(ih * lisse((on - 0.25) / 0.75)));
    const y0 = iy + Math.round((ih - hv) / 2);
    ctx.beginPath();
    ctx.rect(bx, y0, bl, hv);
    ctx.clip();
    const P = portrait(nom, bouche);
    const milieu = Math.round(rx((ih - 1) / 2) + il / 2); // (le milieu de la rangée du milieu)
    ctx.globalAlpha = parle ? 1 : 0.7;
    ctx.drawImage(P, Math.round(milieu - (P.width * K) / 2), iy + ih - P.height * K, P.width * K, P.height * K);
    ctx.globalAlpha = 1;
    // Lignes du tube, une sur deux ; le reflet clair qui descend
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let r = iy + 1; r < iy + ih; r += 2) ctx.fillRect(bx, r, bl, 1);
    if (parle) {
      const by = iy + Math.floor(((t * 22) % (ih + 10)) - 5);
      ctx.fillStyle = 'rgba(184,255,210,0.12)';
      ctx.fillRect(bx, by, bl, 3);
    } else {
      // (brouillé : quelques pixels de neige)
      ctx.fillStyle = 'rgba(184,255,210,0.18)';
      for (let k = 0; k < 10; k++) {
        const s = Math.sin(t * 91 + k * 12.9898) * 43758.5453;
        const u = s - Math.floor(s);
        const v = (s * 7.13) % 1;
        ctx.fillRect(bx + Math.floor(u * bl), iy + Math.floor(Math.abs(v) * ih), 2, 1);
      }
    }
    if (on < 1) {
      ctx.fillStyle = `rgba(240,255,244,${(1 - on) * 0.9})`;
      ctx.fillRect(bx, y0, bl, hv);
    }
    ctx.restore();
  }

  // Le ruban d'un nom, sous un écran (penché comme les cartes)
  function ruban(x, y, texte, couleur, fond) {
    const t = texteNet(enAscii(texte), couleur, fond, 'hud');
    biais(ctx, x + 1, y + 1, t.width + 8, t.height + 2, -0.6, NOIR);
    biais(ctx, x, y, t.width + 8, t.height + 2, -0.6, fond);
    ctx.drawImage(t, x + 3, y + 1);
    return t.width + 8;
  }

  function dessiner(I, L, Hh) {
    const S = I.briefing;
    if (!S || I.phase !== 'briefing') return;
    const t = S.t;
    const ouvre = lisse(t / 0.45);
    const coupe = S.fin != null ? lisse(S.fin / 0.4) : 0;
    const R = B.repliques[S.i];
    const ecrit = Math.floor(S.lettres);
    const fini = ecrit >= R.texte.length;
    const parleDame = R.qui === 'dame';
    const voix = !fini && t > 0.55; // (la bouche bouge, le signal bat)

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // La scène assombrie, rayée
    ctx.globalAlpha = 0.62 * ouvre * (1 - coupe);
    ctx.fillStyle = NOIR;
    ctx.fillRect(0, 0, L, Hh);
    ctx.globalAlpha = 0.18 * ouvre * (1 - coupe);
    for (let y = 0; y < Hh; y += 2) ctx.fillRect(0, y, L, 1);
    ctx.globalAlpha = 1;

    // Disposition
    const W = Math.min(L - 28, 360);
    const x0 = Math.round((L - W) / 2);
    const he = 32 * K + 8; // hauteur des écrans
    const le = 32 * K + 8 + Math.ceil(-(he - 1) * PENTE_ECRAN) + 4;
    const hd = 50; // hauteur de la carte du dialogue
    const total = he + 16 + hd;
    const y0 = Math.round((Hh - total) / 2) + 6;
    // (en se coupant : tout s'écrase sur une ligne, comme un tube éteint)
    if (coupe > 0) {
      const k = Math.max(0.02, 1 - coupe);
      const cy = y0 + total / 2;
      ctx.setTransform(1, 0, 0, k, 0, cy - cy * k);
    }
    // (en s'ouvrant : le tout glisse un peu vers le haut)
    const glisse = Math.round((1 - ouvre) * 8);

    // Les deux écrans
    const on = (d) => Math.max(0, Math.min(1, (t - d) / 0.4));
    const bouche = voix && Math.floor(t * 9) % 2 === 0;
    ecran(x0 + 6, y0 + glisse, le, he, 'dame', on(0.1), parleDame, parleDame && bouche, t);
    ecran(x0 + W - le - 6, y0 + glisse, le, he, 'agent', on(0.22), !parleDame, false, t);
    if (ouvre > 0.6) {
      ruban(x0 + 2, y0 + he - 4 + glisse, B.noms.dame, parleDame ? NOIR : TERNE, parleDame ? OR : '#1a1f22');
      ruban(x0 + W - le - 2, y0 + he - 4 + glisse, B.noms.agent, !parleDame ? NOIR : TERNE, !parleDame ? VERT : '#1a1f22');
    }

    // La console du canal, entre les deux
    const cx = x0 + W / 2;
    const cy = y0 + glisse + 18;
    ctx.globalAlpha = ouvre;
    const titre = texteNet('TRANSMISSION', VERT, NOIR, 'hud');
    ctx.drawImage(titre, Math.round(cx - titre.width / 2), cy);
    // Le pique et le numéro du canal
    const num = texteNet(B.canal, '#ffffff', NOIR, 'munitions');
    const lp = PIQUE[0].length;
    const largeur = lp + 4 + num.width;
    const nx = Math.round(cx - largeur / 2);
    const ny = cy + 12;
    ctx.fillStyle = OR;
    PIQUE.forEach((r, j) => [...r].forEach((c, i) => c === 'x' && ctx.fillRect(nx + i, ny + 1 + j, 1, 1)));
    ctx.drawImage(num, nx + lp + 4, ny);
    // Le signal : des barres qui montent, qui battent avec la voix
    const nb = 9;
    const bx = Math.round(cx - (nb * 4) / 2);
    const by = ny + 24;
    const niveau = voix ? 3 + Math.floor(Math.abs(Math.sin(t * 13.1) + Math.sin(t * 7.7)) * 3) : 2 + (Math.floor(t * 2) % 2);
    for (let k = 0; k < nb; k++) {
      const h = 2 + k;
      ctx.fillStyle = k < niveau ? (k > 6 ? OR : VERT) : '#1a2a20';
      ctx.fillRect(bx + k * 4, by - h, 3, h);
    }
    // La flèche vers qui parle
    if (Math.floor(t * 3) % 2 === 0 || fini) {
      ctx.fillStyle = parleDame ? OR : VERT;
      const fx = Math.round(cx + (parleDame ? -30 : 30));
      const fy = by - 4;
      for (let k = 0; k < 4; k++) ctx.fillRect(parleDame ? fx + k : fx - k, fy - k, 1, k * 2 + 1);
    }
    ctx.globalAlpha = 1;

    // La carte du dialogue
    const dy = y0 + he + 16 + glisse;
    plaque(ctx, x0, dy, W, hd, PENTE, { accent: parleDame ? OR : VERT, filet: VERT, ombre: [4, 4] });
    if (t > 0.4) {
      const lt = lignes(S.i, W - 30);
      let reste = ecrit;
      lt.forEach((l, k) => {
        const T = lettresNettes(l, BLANC, NOIR, 'codec');
        const lx = x0 + 10 + Math.round((hd - 1 - (8 + k * 11)) * PENTE) + 2;
        const ly = dy + 8 + k * 11;
        for (const c of T.lettres) if (c.i < reste) ctx.drawImage(c.image, lx + c.x, ly);
        reste -= l.length + 1; // (l'espace coupé)
      });
      // ▼ : la réplique est finie
      if (fini && Math.floor(t * 2.5) % 2 === 0) {
        ctx.fillStyle = VERT;
        const fx = x0 + W - 14;
        const fy = dy + hd - 10;
        for (let k = 0; k < 3; k++) ctx.fillRect(fx + k, fy + k, 5 - k * 2, 1);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Les touches, sous la carte
    if (coupe === 0 && t > 0.6) {
      const aide = texteNet('ENTREE : SUITE  -  ECHAP : PASSER', TERNE, NOIR, 'hud');
      ctx.drawImage(aide, Math.round(x0 + W - aide.width - 2), dy + hd + 6);
    }
    ctx.restore();
  }

  return { dessiner };
}

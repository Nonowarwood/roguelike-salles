// Menu pause, d'après « Simple Pause Menu for Gamemaker » de jasontomlee
// (CC BY 4.0, https://jasontomlee.itch.io/pause-menu-gamemaker-1-2) : écran
// presque noir, liste verticale en majuscules ; l'option choisie est grande,
// claire, avec une ombre, et décalée vers la droite ; les autres sont petites
// et s'assombrissent avec la distance. La liste glisse pour garder l'option
// choisie au même endroit. Tout est lissé (taille, couleur, position).
//
// Ce module ne fait que l'affichage et la navigation ; main.js décide de ce
// que fait chaque option (CONFIG.pause pour les réglages).

import { texteNet } from './texte.js';

export function creerPause(toile, P) {
  const ctx = toile.getContext('2d');
  const etat = {
    ouverte: false,
    fondu: 0, // 0 = fermée, 1 = ouverte
    choix: 0,
    glisse: 0, // `choix` lissé : taille et teinte des options
    defile: 0, // option calée à la hauteur P.hauteur (clavier, molette)
    defileLisse: 0,
    options: [],
  };

  const lisser = (v, cible, vitesse, dt) => v + (cible - v) * (1 - Math.exp(-vitesse * dt));

  function ouvrir() {
    etat.ouverte = true;
    etat.choix = etat.glisse = etat.defile = etat.defileLisse = 0;
  }
  const fermer = () => (etat.ouverte = false);
  // Le jeu reste figé tant que le menu n'a pas fini de s'effacer.
  const active = () => etat.ouverte || etat.fondu > 0.02;

  // Clavier et molette : la liste glisse pour garder l'option choisie en place.
  function deplacer(n, options) {
    const c = Math.max(0, Math.min(options.length - 1, etat.choix + n));
    const bouge = c !== etat.choix;
    etat.choix = c;
    etat.defile = c;
    return bouge;
  }

  // Où est chaque option : taille et teinte selon `glisse`, liste calée sur `defile`.
  function disposer(options, glisse, defile, f) {
    const L = toile.width;
    const H = toile.height;
    const items = options.map((texte, i) => {
      const d = Math.abs(i - glisse);
      const proche = Math.max(0, 1 - d); // 1 sur l'option choisie, 0 dès la voisine
      const k = (P.base ?? 1) * (1 + proche * (P.grand - 1));
      const lum = Math.round(d <= 1 ? P.gris[0] + (P.gris[1] - P.gris[0]) * d : d <= 2 ? P.gris[1] + (P.gris[2] - P.gris[1]) * (d - 1) : P.gris[2] + (P.gris[3] - P.gris[2]) * Math.min(1, d - 2));
      const t = texteNet(texte, proche > 0.5 ? P.vert ?? P.couleur : P.couleur, null);
      return { texte, k, lum, proche, t, l: Math.round(t.width * k), h: Math.round(t.height * k) };
    });
    const ys = [0];
    for (let i = 1; i < items.length; i++) ys.push(ys[i - 1] + items[i - 1].h / 2 + items[i].h / 2 + P.ecart);
    const a = Math.max(0, Math.min(items.length - 1, Math.floor(defile)));
    const b = Math.min(items.length - 1, a + 1);
    const decalY = Math.round(H * P.hauteur - (ys[a] + (ys[b] - ys[a]) * (defile - a)));
    const x0 = Math.round(L * P.gauche - (1 - f) * 12);
    items.forEach((it, i) => {
      it.x = Math.round(x0 + it.proche * P.retrait);
      it.y = Math.round(decalY + ys[i] - it.h / 2);
    });
    return items;
  }

  const dans = (it, x, y) => x >= it.x - 4 && x < it.x + it.l + 8 && y >= it.y - P.ecart / 2 && y < it.y + it.h + P.ecart / 2;

  // Option sous la souris (ou -1). On teste chaque option là où elle sera une
  // fois choisie : survoler ne fait pas défiler la liste, et l'option qui
  // grossit reste sous la souris (sinon le choix sauterait d'une option à
  // l'autre en boucle).
  function survol(x, y) {
    const o = etat.options;
    const essai = (i) => dans(disposer(o, i, etat.defileLisse, etat.fondu)[i], x, y);
    if (!o.length) return -1;
    if (essai(etat.choix)) return etat.choix;
    for (let i = 0; i < o.length; i++) if (i !== etat.choix && essai(i)) return i;
    return -1;
  }

  // `contenu(f)` : dessine autre chose que la liste (écran des touches) sur le même fond.
  function dessiner(options, dt, contenu = null) {
    etat.fondu = lisser(etat.fondu, etat.ouverte ? 1 : 0, P.vitesseFondu, dt);
    if (!etat.ouverte && etat.fondu < 0.02) etat.fondu = 0;
    if (etat.fondu === 0) return;
    etat.glisse = lisser(etat.glisse, etat.choix, P.vitesse, dt);
    etat.defileLisse = lisser(etat.defileLisse, etat.defile, P.vitesse, dt);
    etat.options = contenu ? [] : options;
    const f = etat.fondu;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = f * P.voile;
    ctx.fillStyle = P.fond;
    ctx.fillRect(0, 0, toile.width, toile.height);
    if (contenu) {
      ctx.restore();
      contenu(f);
      return;
    }
    for (const it of disposer(options, etat.glisse, etat.defileLisse, f)) {
      // Ombre sous l'option choisie
      if (it.proche > 0.5) {
        // Choisie : vert néon (comme dans Metal Gear), avec sa lueur et une flèche
        const v = texteNet(it.texte, P.vert ?? P.couleur, null);
        for (const [dx, dy, a] of [[-1, 0, 0.3], [1, 0, 0.3], [0, -1, 0.3], [0, 1, 0.3], [-2, 0, 0.12], [2, 0, 0.12], [0, -2, 0.12], [0, 2, 0.12]]) {
          ctx.globalAlpha = f * a * it.proche;
          ctx.drawImage(v, it.x + dx, it.y + dy, it.l, it.h);
        }
        ctx.globalAlpha = f;
        ctx.drawImage(texteNet(it.texte, P.ombre, null), it.x + 1, it.y + 1, it.l, it.h);
        ctx.fillStyle = P.vert ?? P.couleur;
        const ay = Math.round(it.y + it.h / 2);
        const n = Math.max(3, Math.round(it.h * 0.45)); // flèche à la taille du texte
        const ax = it.x - n - 5 + Math.round(Math.sin(performance.now() / 160));
        for (let r = 0; r < n; r++) ctx.fillRect(ax + r, ay - n + 1 + r, 1, 2 * (n - r) - 1);
      }
      // Gris = le texte clair plus ou moins transparent sur le fond presque noir
      ctx.globalAlpha = f * (it.lum / 255);
      ctx.drawImage(it.t, it.x, it.y, it.l, it.h);
    }
    ctx.restore();
  }

  return { etat, ouvrir, fermer, active, deplacer, survol, dessiner };
}

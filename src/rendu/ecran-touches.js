// Écran « TOUCHES » du menu pause : même allure que le menu (liste qui glisse,
// ligne choisie en vert, les autres sombres), avec à droite les deux touches
// de chaque action, écrites avec notre police (etiquetteTouche). La touche
// choisie est en négatif ; celle qu'on est en train de changer clignote.
// En bas, un grand clavier (« Simple Keys », rendu/clavier.js) et la souris :
// les touches attribuées y sont allumées, celles de l'action choisie en clair
// cernées de vert ; une touche tenue enfoncée s'enfonce aussi à l'écran.
//
// Ce module dessine et dit où sont les choses ; main.js gère les entrées.

import { texteNet } from './texte.js';
import { ACTIONS, nomTouche } from '../touches.js';
import { etiquetteTouche } from './clavier.js';

const HAUT_LISTE = 30; // sous le titre

// Le clavier (positions physiques, event.code) : rangées, puis les flèches à part
const RANGEES = [
  ['Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Enter'],
  ['ShiftLeft', 'IntlBackslash', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight'],
  ['ControlLeft', 'AltLeft', 'Space', 'AltRight', 'ControlRight'],
];
const PAS_RANGEE = 17;

export function creerEcranTouches(toile, P, clavier) {
  const ctx = toile.getContext('2d');
  const etat = {
    ouvert: false,
    choix: 0, // ligne : une action, puis RÉINITIALISER, RETOUR
    colonne: 0, // touche principale (0) ou secondaire (1)
    glisse: 0, // `choix` lissé : taille et teinte des lignes
    defile: 0, // première ligne montrée en haut ; ne bouge que si la ligne choisie sortirait de l'écran
    defileLisse: 0,
    ecoute: null, // { id, place } pendant qu'on attend une touche
    temps: 0,
    message: null, // { texte, t }
    largeurs: [], // largeur des deux touches de chaque ligne (dernière image)
    bas: Infinity, // haut de la bande d'aide : la liste passe dessous
  };
  const lignes = [...ACTIONS.map((a) => a.nom), 'RÉINITIALISER', 'RETOUR'];
  const nbLignes = lignes.length;

  function ouvrir() {
    etat.ouvert = true;
    etat.choix = etat.colonne = etat.glisse = etat.defile = etat.defileLisse = 0;
    etat.ecoute = null;
  }
  const fermer = () => {
    etat.ouvert = false;
    etat.ecoute = null;
  };
  // Clavier et molette (la liste suit si la ligne sort de l'écran, voir dessiner)
  function deplacer(n) {
    const c = Math.max(0, Math.min(nbLignes - 1, etat.choix + n));
    const bouge = c !== etat.choix;
    etat.choix = c;
    return bouge;
  }
  const action = () => ACTIONS[etat.choix] ?? null; // null sur RÉINITIALISER / RETOUR
  const dire = (texte) => (etat.message = { texte, t: 1.6 });

  const lisser = (v, cible, vitesse, dt) => v + (cible - v) * (1 - Math.exp(-vitesse * dt));
  const colonnes = () => {
    const x = Math.round(toile.width * P.touches.colonnes);
    return [x, x + P.touches.ecartColonnes];
  };
  const xLabel = () => Math.round(toile.width * P.touches.gauche);

  // Où est chaque ligne : taille et teinte selon `glisse`, liste calée sur `defile`.
  function disposer(glisse, defile) {
    const items = lignes.map((texte, i) => {
      const d = Math.abs(i - glisse);
      const proche = Math.max(0, 1 - d);
      const k = (P.base ?? 1) * (1 + proche * ((P.touches.grand ?? P.grand) - 1));
      const lum = Math.round(d <= 1 ? P.gris[0] + (P.gris[1] - P.gris[0]) * d : d <= 2 ? P.gris[1] + (P.gris[2] - P.gris[1]) * (d - 1) : P.gris[2] + (P.gris[3] - P.gris[2]) * Math.min(1, d - 2));
      const t = texteNet(texte, proche > 0.5 ? P.vert ?? P.couleur : P.couleur, null);
      const l = Math.round(t.width * k);
      const h = Math.round(t.height * k);
      return { texte, k, lum, proche, t, l, h, haut: Math.max(t.height * k, i < ACTIONS.length ? 16 : 0) };
    });
    const ys = [0];
    for (let i = 1; i < items.length; i++) ys.push(ys[i - 1] + items[i - 1].haut / 2 + items[i].haut / 2 + P.touches.ecart);
    const a = Math.max(0, Math.min(items.length - 1, Math.floor(defile)));
    const b = Math.min(items.length - 1, a + 1);
    const decalY = Math.round(toile.height * P.touches.hauteur - (ys[a] + (ys[b] - ys[a]) * (defile - a)));
    const xl = xLabel();
    items.forEach((it, i) => {
      it.cy = decalY + ys[i];
      it.x = Math.round(xl + it.proche * P.retrait);
      it.y = Math.round(it.cy - it.h / 2);
    });
    return items;
  }

  // Ce qui est sous la souris dans la ligne i (une touche, sinon le nom), ou null
  function viser(it, i, x, y) {
    if (y >= etat.bas || y < HAUT_LISTE) return null; // sous la bande d'aide, sur le titre
    const xc = colonnes();
    const ky = Math.round(it.cy - 8);
    for (let place = 1; place >= 0; place--) {
      if (i >= ACTIONS.length) break;
      const l = Math.max(etat.largeurs[i]?.[place] ?? 17, 30) + 4;
      if (x >= xc[place] - 2 && x < xc[place] - 2 + l && y >= ky - 2 && y < ky + 18) return { ligne: i, place };
    }
    const xl = xLabel();
    const yh = it.cy - it.haut / 2 - P.touches.ecart / 2;
    if (x >= xl - 4 && x < xl - 4 + Math.max(it.l + 8, xc[0] - xl - 8) && y >= yh && y < yh + it.haut + P.touches.ecart) return { ligne: i, place: -1 };
    return null;
  }

  // Ligne ou touche sous la souris. On teste chaque ligne là où elle sera une
  // fois choisie : survoler ne fait pas défiler la liste, et la ligne qui
  // grossit reste sous la souris (sinon le choix sauterait en boucle).
  function survol(x, y) {
    const essai = (i) => viser(disposer(i, etat.defileLisse)[i], i, x, y);
    const b = essai(etat.choix);
    if (b) return b;
    for (let i = 0; i < nbLignes; i++) {
      if (i === etat.choix) continue;
      const c = essai(i);
      if (c) return c;
    }
    return null;
  }

  // f : opacité du menu (fondu) ; liaisons, disposition, enfoncee(code) : état des touches
  function dessiner(f, dt, liaisons, disposition, enfoncee) {
    etat.temps += dt;
    if (etat.message && (etat.message.t -= dt) <= 0) etat.message = null;
    etat.glisse = lisser(etat.glisse, etat.choix, P.vitesse, dt);
    // La liste défile d'une ligne si la ligne choisie passerait sous la bande
    // d'aide ou sur le titre ; sinon elle reste en place (souris).
    const vise = disposer(etat.choix, etat.defile)[etat.choix];
    if (vise.cy + vise.haut / 2 > etat.bas - 4 && etat.defile < nbLignes - 1) etat.defile++;
    else if (vise.cy - vise.haut / 2 < HAUT_LISTE && etat.defile > 0) etat.defile--;
    etat.defileLisse = lisser(etat.defileLisse, etat.defile, P.vitesse, dt);
    const L = toile.width;
    const H = toile.height;
    const xCol = colonnes();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // Titre
    ctx.globalAlpha = f * 0.45;
    ctx.drawImage(texteNet('TOUCHES', P.couleur, null), xLabel(), 14);

    disposer(etat.glisse, etat.defileLisse).forEach((it, i) => {
      if (it.cy < -20 || it.cy > H + 20) return;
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
      ctx.globalAlpha = f * (it.lum / 255);
      ctx.drawImage(it.t, it.x, it.y, it.l, it.h);

      // Les deux touches de l'action
      const A = ACTIONS[i];
      if (!A) return;
      const choisie = i === etat.choix;
      etat.largeurs[i] = [];
      for (let place = 0; place < 2; place++) {
        const code = liaisons[A.id][place];
        const ecoute = etat.ecoute && etat.ecoute.id === A.id && etat.ecoute.place === place;
        const clair = choisie && etat.colonne === place;
        let im;
        if (ecoute) im = etiquetteTouche('?', P.vert, Math.floor(etat.temps * 4) % 2 === 1);
        else if (code) im = etiquetteTouche(nomTouche(code, disposition), P.vert, clair || enfoncee(code));
        else im = etiquetteTouche('-', P.vert, clair, !clair);
        ctx.globalAlpha = f * (choisie ? 1 : 0.7);
        ctx.drawImage(im, xCol[place], Math.round(it.cy - im.height / 2));
        etat.largeurs[i][place] = im.width;
      }
    });

    // Aide en bas de l'écran
    const aide = etat.message
      ? etat.message.texte
      : etat.ecoute
        ? 'Appuie sur une touche ou un bouton de souris · Échap : annuler'
        : action()
          ? 'Entrée / clic : changer · ← → : colonne · Suppr : effacer · Échap : retour'
          : 'Entrée / clic : valider · Échap : retour';
    const t = texteNet(aide, etat.message ? '#f4d58d' : P.couleur, null, 'hud');
    // Bande sombre : la liste passe dessous au lieu de chevaucher le clavier et l'aide
    const hc = 5 * PAS_RANGEE + 4;
    const avecClavier = H >= 250;
    const haut = H - t.height - 20 - (avecClavier ? hc + 8 : 0);
    etat.bas = haut - 8;
    const fondu = ctx.createLinearGradient(0, haut - 16, 0, haut);
    fondu.addColorStop(0, 'rgba(4, 4, 6, 0)');
    fondu.addColorStop(1, P.fond);
    ctx.globalAlpha = f;
    ctx.fillStyle = fondu;
    ctx.fillRect(0, haut - 16, L, 16);
    ctx.fillStyle = P.fond;
    ctx.fillRect(0, haut, L, H - haut);
    ctx.globalAlpha = f * (etat.message ? 0.9 : 0.4);
    ctx.drawImage(t, Math.round((L - t.width) / 2), H - t.height - 10);
    if (avecClavier) dessinerClavier(f, haut + 4, liaisons, disposition, enfoncee);
    ctx.restore();
  }

  // Le grand clavier et la souris, centrés ; y : haut du clavier
  function dessinerClavier(f, y0, liaisons, disposition, enfoncee) {
    const A = action();
    const utilisees = new Set(Object.values(liaisons).flat().filter(Boolean));
    const choisies = new Set(A ? liaisons[A.id].filter(Boolean) : []);
    if (etat.ecoute) choisies.clear();
    const clign = Math.floor(etat.temps * 3) % 2 === 0;
    // (rangée des chiffres : le chiffre, pas le caractère AZERTY que le pack n'a pas)
    const nom = (code) => (/^Digit\d$/.test(code) ? code.slice(5) : nomTouche(code, disposition));
    const images = RANGEES.map((r) => r.map((code) => [code, clavier.image(code, nom(code), choisies.has(code), enfoncee(code))]));
    const largeurs = images.map((r) => r.reduce((n, [, im]) => n + im.width, 0));
    const fleches = 3 * 17;
    const souris = 26;
    const lc = Math.max(...largeurs);
    const total = lc + 8 + fleches + 10 + souris;
    const x0 = Math.round((toile.width - total) / 2);
    // Une touche : éteinte si elle ne sert à rien, claire et cernée de vert si
    // elle est à l'action choisie
    const poser = (code, im, x, y) => {
      if (choisies.has(code)) {
        ctx.globalAlpha = f * (clign ? 0.9 : 0.5);
        ctx.fillStyle = P.vert;
        ctx.fillRect(x - 1, y - 1, im.width + 2, im.height + 2);
      }
      ctx.globalAlpha = f * (utilisees.has(code) ? 1 : 0.3);
      ctx.drawImage(im, x, y);
    };
    images.forEach((r, i) => {
      let x = x0 + (i === 4 ? Math.round((lc - largeurs[4]) / 2) : 0);
      for (const [code, im] of r) {
        poser(code, im, x, y0 + i * PAS_RANGEE);
        x += im.width;
      }
    });
    // Flèches en T inversé
    const xf = x0 + lc + 8;
    const yb = y0 + 4 * PAS_RANGEE;
    for (const [code, dx, dy] of [['ArrowUp', 17, -PAS_RANGEE], ['ArrowLeft', 0, 0], ['ArrowDown', 17, 0], ['ArrowRight', 34, 0]]) {
      poser(code, clavier.image(code, nomTouche(code, disposition), choisies.has(code), enfoncee(code)), xf + dx, yb + dy);
    }
    // La souris : boutons gauche, droit et molette
    const xs = xf + fleches + 10;
    const ys = y0 + 2 * PAS_RANGEE - 4;
    const bouton = (code, x, y, l, h) => {
      const sel = choisies.has(code);
      const sert = utilisees.has(code);
      ctx.globalAlpha = f * (sel ? (clign ? 0.9 : 0.5) : 0);
      ctx.fillStyle = P.vert;
      ctx.fillRect(x - 1, y - 1, l + 2, h + 2);
      ctx.globalAlpha = f * (sert || sel ? 1 : 0.3);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(x, y, l, h);
      ctx.fillStyle = enfoncee(code) ? '#2c2b34' : sel ? '#d8d6cb' : '#45444f';
      ctx.fillRect(x + 1, y + 1, l - 2, h - 2);
      ctx.fillStyle = sel ? '#ffffff' : '#5c5b68';
      ctx.fillRect(x + 1, y + 1, l - 2, 1);
    };
    ctx.globalAlpha = f;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(xs + 1, ys, souris - 2, 40);
    ctx.fillRect(xs, ys + 1, souris, 38);
    ctx.fillStyle = '#34333d';
    ctx.fillRect(xs + 1, ys + 15, souris - 2, 23);
    ctx.fillStyle = '#45444f';
    ctx.fillRect(xs + 2, ys + 16, souris - 4, 1);
    bouton('SourisGauche', xs + 1, ys + 1, 11, 14);
    bouton('SourisDroite', xs + souris - 12, ys + 1, 11, 14);
    bouton('SourisMilieu', xs + 11, ys + 3, 4, 7);
    ctx.globalAlpha = f;
  }

  return { etat, ouvrir, fermer, deplacer, action, survol, dire, dessiner, nbLignes };
}

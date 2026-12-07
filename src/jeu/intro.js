// L'entrée en jeu (CONFIG.intro) : la caméra serrée sur la porte du haut de
// la planque, la porte s'ouvre, le héros sort de l'ombre de l'embrasure et
// avance de quelques pas, la porte claque derrière lui ; la transmission
// (CONFIG.briefing, rendu/briefing.js), puis la caméra recule et
// l'interface revient. Pendant ce temps, main.js lui prend les commandes.
//
// État : { t (temps de la scène), phase ('porte' | 'briefing' | 'dezoom'),
// tz (temps du dézoom), briefing (null, ou { i : réplique, lettres : déjà
// écrites, t, fin : la transmission se coupe }), x, y0 (le héros) }.

// La porte du haut de la planque : son milieu (rendu/bureau.js, le 3e
// panneau du mur, PLAN.murs) ; le héros paraît sur le seuil
export const PORTE = { x: 240, seuil: -2 };

const lisse = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const entre = (t, [debut, duree]) => Math.max(0, Math.min(1, (t - debut) / duree));

export function creerIntro(cfg, avecBriefing) {
  return { t: 0, phase: 'porte', tz: 0, avecBriefing: avecBriefing && cfg.briefing.actif, briefing: null, sons: [] };
}

// Avance la scène de dt ; rend ce que main.js applique à l'image :
// { porte (0 fermée → 1 ouverte), cache (le héros pas encore là), y (pieds
// du héros, ou null), marche (il marche), zoom, noir (0 → 1), bandes (0 → 1),
// hud (opacité de l'interface), camera (point visé, ou null : la caméra
// suit le héros), fini }
export function majIntro(I, cfg, dt) {
  const C = cfg.intro;
  I.sons.length = 0;
  const avant = I.t;
  if (I.phase === 'porte') I.t += dt;
  const t = I.t;
  const passe = (s) => avant < s && t >= s; // (un instant franchi pendant l'image : un son)
  if (passe(C.ouvre[0])) I.sons.push('porteOuvre');
  if (passe(C.ferme[0] + C.ferme[1])) I.sons.push('porteFerme');
  const finPorte = C.ferme[0] + C.ferme[1] + C.attente;
  if (I.phase === 'porte' && t >= finPorte) {
    if (I.avecBriefing) {
      I.phase = 'briefing';
      I.briefing = { i: 0, lettres: 0, t: 0, fin: null };
      I.sons.push('appel');
    } else I.phase = 'dezoom';
  }
  if (I.phase === 'briefing') majBriefing(I, cfg, dt);
  if (I.phase === 'dezoom') I.tz += dt;

  const ouvre = lisse(entre(t, C.ouvre));
  const ferme = entre(t, C.ferme);
  const porte = ouvre * (1 - ferme * ferme); // (elle claque : de plus en plus vite)
  const u = entre(t, C.marche);
  const marche = u > 0 && u < 1;
  // (il ralentit sur les derniers pas)
  const y = PORTE.seuil + C.marche[2] * (u < 0.75 ? u / 0.75 * 0.85 : 0.85 + 0.15 * lisse((u - 0.75) / 0.25));
  const d = I.phase === 'dezoom' ? lisse(I.tz / C.dezoom) : 0;
  const fini = I.phase === 'dezoom' && I.tz >= C.dezoom;
  return {
    porte,
    cache: t < C.paraitre,
    y: I.phase === 'porte' ? y : null,
    marche,
    zoom: 1 + (C.zoom - 1) * (1 - d),
    noir: 1 - lisse(t / C.noir),
    bandes: 1 - d,
    hud: d,
    camera: I.phase === 'dezoom' ? null : { x: PORTE.x, y: PORTE.seuil + 4 },
    fini,
  };
}

// La transmission : les lettres s'écrivent ; à la dernière réplique
// terminée et validée, elle se coupe (fin), puis le dézoom
function majBriefing(I, cfg, dt) {
  const B = I.briefing;
  B.t += dt;
  if (B.fin != null) {
    B.fin += dt;
    if (B.fin >= 0.45) I.phase = 'dezoom';
    return;
  }
  if (B.t < 0.55) return; // (l'écran s'allume)
  const texte = cfg.briefing.repliques[B.i].texte;
  const avant = Math.floor(B.lettres);
  B.lettres = Math.min(texte.length, B.lettres + dt * cfg.briefing.lettres);
  // (un petit bip de voix toutes les deux lettres, pas sur les espaces)
  const n = Math.floor(B.lettres);
  if (n > avant && n % 2 === 0 && texte[n - 1] && texte[n - 1].trim()) I.sons.push(cfg.briefing.repliques[B.i].qui === 'dame' ? 'voixDame' : 'voixAgent');
}

// Entrée, clic, Espace : la réplique s'écrit d'un coup, ou on passe à la
// suivante ; Échap : la transmission se coupe. Hors transmission, Échap ou
// Entrée sautent la scène.
export function toucheIntro(I, cfg, code) {
  const valider = ['Enter', 'NumpadEnter', 'Space', 'SourisGauche', 'KeyE'].includes(code);
  if (I.phase === 'briefing') {
    const B = I.briefing;
    if (B.fin != null) return true;
    if (code === 'Escape') {
      B.fin = 0;
      I.sons.push('coupure');
      return true;
    }
    if (!valider || B.t < 0.55) return valider;
    const texte = cfg.briefing.repliques[B.i].texte;
    if (B.lettres < texte.length) B.lettres = texte.length;
    else if (B.i + 1 < cfg.briefing.repliques.length) {
      B.i++;
      B.lettres = 0;
      I.sons.push('suite');
    } else {
      B.fin = 0;
      I.sons.push('coupure');
    }
    return true;
  }
  if (I.phase === 'porte' && (code === 'Escape' || valider)) {
    // (sauter la porte : il est déjà entré ; la transmission reste)
    const C = cfg.intro;
    I.t = Math.max(I.t, C.ferme[0] + C.ferme[1] + C.attente - 0.01);
    return true;
  }
  return code === 'Escape';
}

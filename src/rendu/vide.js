// Le vide autour de la salle (CONFIG.vide) : au lieu d'un aplat noir, un
// abîme peint, calculé par la carte graphique dans la passe de lumière
// (lumiere.js : les pixels que rien n'a couverts — alpha 0 sur la toile —
// prennent cette couleur ; nuages, brume et étalonnage de la nuit ne s'y
// appliquent pas, le bloom, l'étalonnage final et la vignette si).
//
// L'idée : la salle flotte au-dessus d'un gouffre de peinture épaisse qui
// tourne lentement autour d'elle, comme l'œil d'une tempête.
//  - La peinture : un champ déformé plusieurs fois par lui-même (chaque
//    couche ondule selon la précédente), enroulé en spirale autour du centre
//    de la salle, puis ramené à 5 tons (la palette de l'étage) avec une trame
//    de Bayer 4 × 4 entre deux tons : des aplats nets et des fondus tramés,
//    comme du pixel art peint à la main.
//  - La profondeur : le vide ne suit la caméra qu'en partie (parallaxe) ; la
//    salle y projette une grande ombre douce vers le bas (son masque de sol,
//    flouté) ; des poussières montent de l'abîme et scintillent, sur deux plans
//    qui défilent à des vitesses différentes.
//  - Le jeu : en combat le vide s'agite (il tourne plus vite, plus contrasté),
//    face au boss il vire au rouge sombre ; la lumière du héros et des tirs
//    éclaire un peu la peinture quand ils passent près du bord.

// Code GLSL inséré dans le shader de la lumière (avant son main). Il utilise
// hasard() et trame() de ce shader.
export const VIDE_GLSL = `
uniform float uVide;          // 0 : pas de vide peint (aplat uFondVide)
uniform vec3 uFondVide;
uniform vec3 uVidePal[5];     // du plus sombre au plus clair
uniform vec3 uVideEclat;      // les poussières
uniform float uVideTemps;     // temps propre du vide (accéléré en combat)
uniform float uVideAgite;     // 0 calme … 1 combat
uniform float uVideParallaxe; // part du mouvement de la salle que suit le vide
uniform float uVideEchelle;   // taille des volutes (pixels)
uniform float uVideTrame;     // largeur de la lisière tramée entre deux tons (0 à 1)
uniform vec2 uSalleTaille;    // W, H de la salle (pixels du monde)
uniform sampler2D uMasque;    // sol de la salle (1 = sol), une case par texel, 2 cases de bord vides
uniform vec2 uMasqueTaille;   // texels (nx + 4, ny + 4)
uniform float uTuile;         // pixels par case

vec3 paletteVide(float lev) {
  vec3 c = uVidePal[0];
  c = mix(c, uVidePal[1], step(0.5, lev));
  c = mix(c, uVidePal[2], step(1.5, lev));
  c = mix(c, uVidePal[3], step(2.5, lev));
  c = mix(c, uVidePal[4], step(3.5, lev));
  return c;
}

// Sol de la salle autour du point du monde w (lecture lissée : 0 dehors, 1 dedans)
float solVide(vec2 w) {
  return texture2D(uMasque, (w / uTuile + 2.0) / uMasqueTaille).r;
}

// Ombre de la salle : son sol flouté (trois anneaux de lectures, jusqu'à
// ~70 px), décalé vers le bas (la lumière vient d'en haut). Les murs
// dépassent du sol d'une quinzaine de pixels : l'ombre doit aller bien au-delà.
float ombreSalle(vec2 w) {
  vec2 o = w - vec2(8.0, 26.0);
  float s = solVide(o) * 0.16;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982 + 0.39;
    vec2 d = vec2(cos(a), sin(a));
    s += solVide(o + d * 20.0) * 0.045 + solVide(o + d * 42.0) * 0.035 + solVide(o + d * 70.0) * 0.025;
  }
  return smoothstep(0.0, 0.6, s);
}

// La peinture : volutes déformées par elles-mêmes, enroulées autour du centre
float peinture(vec2 q, float t) {
  float r = length(q);
  float a = t * 0.05 + 1.1 / (0.55 + r) + r * 0.12;
  float ca = cos(a);
  float sa = sin(a);
  vec2 p = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y) * 1.6;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    p += vec2(sin(p.y * 1.35 + t * (0.31 + fi * 0.07) + fi * 1.7), cos(p.x * 1.2 - t * (0.27 + fi * 0.05) + fi * 2.3)) * (0.62 / (1.0 + fi * 0.5));
  }
  float v = 0.5 + 0.5 * sin(p.x * 0.85 + p.y * 0.65 + t * 0.12);
  float w = 0.5 + 0.5 * sin(p.x * 0.31 - p.y * 0.43 + 1.9);
  return v * 0.78 + w * 0.22;
}

// Une couche de poussières : une sur quelques cases de s pixels, qui monte
vec3 poussieres(vec2 g, float s, float vitesse, float sel, float force) {
  g.y += uVideTemps * vitesse;
  vec2 cell = floor(g / s);
  float h = hasard(cell + sel);
  if (h > 0.3) return vec3(0.0);
  vec2 pos = floor(vec2(hasard(cell + sel + 3.1), hasard(cell + sel + 7.7)) * (s - 4.0)) + 2.0;
  pos.x += floor(sin(uVideTemps * 0.6 + h * 40.0) * 1.5 + 0.5); // elles ondulent en montant
  vec2 f = floor(g - cell * s);
  float sc = 0.5 + 0.5 * sin(uVideTemps * (1.3 + h * 4.0) + h * 70.0);
  vec2 d = abs(f - pos);
  float k = 0.0;
  if (d.x + d.y < 0.5) k = 0.35 + 0.65 * sc;
  else if (h < 0.05 && d.x + d.y < 1.5 && sc > 0.75) k = (sc - 0.75) * 2.0; // les plus vives font une croix
  return uVideEclat * k * force;
}

// pix : pixel de la toile (y vers le bas) ; origine : où tombe l'origine du monde
vec3 couleurVide(vec2 pix, vec2 origine, vec2 taille) {
  if (uVide < 0.5) return uFondVide;
  vec2 w = pix - origine; // point du monde
  vec2 centreSalle = origine + uSalleTaille * 0.5;
  // Centre des volutes : entre le centre de l'écran et celui de la salle — le
  // vide ne suit qu'une part (uVideParallaxe) du mouvement de la salle
  vec2 centre = mix(taille * 0.5, centreSalle, uVideParallaxe);
  float v = peinture((pix - centre) / uVideEchelle, uVideTemps);
  v = pow(v, 1.55 - uVideAgite * 0.3);
  // Plus clair loin de la salle, très sombre dessous (son ombre)
  float loin = smoothstep(40.0, 260.0, length(pix - centreSalle) - length(uSalleTaille) * 0.35);
  v *= 0.72 + 0.28 * loin;
  float os = ombreSalle(w);
  v *= 1.0 - 0.85 * os;
  v = clamp(v * (1.0 + uVideAgite * 0.25), 0.0, 1.0);

  // Aplats nets, et une lisière tramée étroite (uVideTrame : part de chaque
  // ton) entre deux tons
  float lev = floor(v * 4.6 - 0.3 + 0.5 + (trame(pix) - 0.5) * uVideTrame);
  vec3 c = paletteVide(clamp(lev, 0.0, 4.0));

  // Poussières : deux plans (les plus proches suivent plus la caméra)
  float om = 1.0 - os * 0.9;
  c += poussieres(pix - origine * 0.45, 29.0, 5.0 + uVideAgite * 4.0, 0.0, 0.45) * om;
  c += poussieres(pix - origine * 0.75, 41.0, 9.0 + uVideAgite * 6.0, 13.0, 0.9) * om;
  return c;
}
`;

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// État du vide d'une image à l'autre : palette (fondue d'un étage à l'autre,
// vers celle du boss en combat contre lui), agitation, temps propre
export function creerEtatVide(cfg) {
  const V = cfg.vide;
  const pal = V.palettes[0].couleurs.map(hexRgb).flat();
  const eclat = hexRgb(V.palettes[0].eclat);
  const etat = { pal: new Float32Array(pal), eclat, agite: 0, boss: 0, temps: 0 };
  // m : le monde ; dt : secondes
  etat.maj = (m, dt) => {
    const d = m.salle.descr;
    const combat = m.salle.etat === 'combat' && !d?.videe;
    const boss = combat && d?.type === 'boss' ? 1 : 0;
    const k = 1 - Math.exp(-dt * 1.5);
    etat.agite += ((combat ? 1 : 0) - etat.agite) * k;
    etat.boss += (boss - etat.boss) * k;
    etat.temps += dt * (1 + etat.agite * V.agitation);
    const P = V.palettes[Math.min(V.palettes.length - 1, (m.etage?.numero ?? 1) - 1)];
    const cible = P.couleurs.map(hexRgb).flat();
    const cibleEclat = hexRgb(P.eclat);
    const B = V.boss.couleurs.map(hexRgb).flat();
    const kp = 1 - Math.exp(-dt * 0.8); // fondu de palette (changement d'étage)
    for (let i = 0; i < 15; i++) {
      const c = cible[i] + (B[i] - cible[i]) * etat.boss;
      etat.pal[i] += (c - etat.pal[i]) * kp;
    }
    const BE = hexRgb(V.boss.eclat);
    for (let i = 0; i < 3; i++) etat.eclat[i] += (cibleEclat[i] + (BE[i] - cibleEclat[i]) * etat.boss - etat.eclat[i]) * kp;
  };
  return etat;
}

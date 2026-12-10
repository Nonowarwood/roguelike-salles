// Le vide autour de la salle (CONFIG.vide) : au lieu d'un aplat noir, un
// ciel de nuages pastel, calculé par la carte graphique dans la passe de
// lumière (lumiere.js : les pixels que rien n'a couverts — alpha 0 sur la
// toile — prennent cette couleur ; nuages, brume et étalonnage de la nuit ne
// s'y appliquent pas, le bloom, l'étalonnage final et la vignette si).
//
// L'idée : la salle est une île posée sur une mer de nuages.
//  - Les nappes : un fond uni (le 1er ton de la palette), puis trois nappes
//    de nuages de plus en plus claires (2e, 3e, 4e tons), chacune un bruit
//    déformé par lui-même et coupé à un seuil : des plaques aux bords nets
//    (une lisière tramée d'un ou deux pixels), au cœur qui s'éclaircit vers
//    le 5e ton. Elles sont un peu transparentes : on voit celles du dessous.
//  - La profondeur : chaque nappe suit la caméra à sa façon (la plus haute
//    le plus) et dérive à sa vitesse ; la salle y projette une ombre douce
//    vers le bas (son masque de sol, flouté) ; des poussières claires
//    montent et scintillent, sur deux plans.
//  - Le bord de l'île : une lisière émiettée tout autour de ce qui est
//    dessiné (un rebord crème en damier, puis des points sombres côté vide),
//    voir lisiere() plus bas.
//  - Le jeu : en combat les nuages filent plus vite et couvrent plus de ciel,
//    face au boss ils virent au rouge sombre ; la lumière du héros et des tirs
//    éclaire un peu les nuages quand ils passent près du bord.

import { zoneDe } from '../jeu/zones.js';

// Code GLSL inséré dans le shader de la lumière (avant son main). Il utilise
// uMonde, uTaille, hasard(), bruit() et trame() de ce shader.
export const VIDE_GLSL = `
uniform float uVide;          // 0 : pas de vide peint (aplat uFondVide)
uniform vec3 uFondVide;
uniform vec3 uVidePal[5];     // fond, trois nappes, cœur des nappes
uniform vec3 uVideEclat;      // les poussières
uniform float uVideTemps;     // temps propre du vide (accéléré en combat)
uniform float uVideAgite;     // 0 calme … 1 combat
uniform float uVideParallaxe; // part du mouvement de la caméra que suit la nappe du milieu
uniform float uVideEchelle;   // taille des nuages (pixels)
uniform float uVideTrame;     // largeur de la lisière tramée au bord d'une nappe (0 : net)
uniform float uVideOmbre;     // force de l'ombre de la salle (0 à 1)
uniform vec3 uLisClair;       // lisière : le rebord
uniform vec3 uLisGris;        //           le damier du rebord
uniform vec3 uLisSombre;      //           les points côté vide
uniform float uLisLargeur;    // largeur moyenne du rebord (pixels ; 0 : pas de lisière)
uniform float uLisHaut;       // jusqu'où elle monte au-dessus de la salle (px ; 0 : 3 tuiles, la face des murs)
uniform float uLisOnde;       // la largeur ondule de ± uLisOnde px au fil du temps
uniform float uLisReflet;     // force des reflets qui courent le long du bord (0 à 1)
uniform vec3 uLisVif;         //           la couleur de ces reflets
uniform float uVideFigures;   // à la place des poussières : 1 des enseignes de cartes (le casino), 2 des papiers (la planque)
uniform vec3 uVideRouge;      // la seconde couleur des figures (cœurs et carreaux ; post-it)
uniform vec2 uSalleTaille;    // W, H de la salle (pixels du monde)
uniform sampler2D uMasque;    // sol de la salle (1 = sol), une case par texel, 2 cases de bord vides
uniform vec2 uMasqueTaille;   // texels (nx + 4, ny + 4)
uniform float uTuile;         // pixels par case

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

float fbmVide(vec2 q) {
  return bruit(q) * 0.55 + bruit(q * 2.03 + 11.3) * 0.3 + bruit(q * 4.07 + 3.7) * 0.15;
}

// Une nappe : un bruit déformé par deux autres, qui glisse et se tord lentement
float nappe(vec2 q, float t, float graine) {
  vec2 d = vec2(fbmVide(q * 0.8 + vec2(t * 0.045, graine)), fbmVide(q * 0.8 + vec2(graine + 5.2, -t * 0.04)));
  return fbmVide(q + (d - 0.5) * 1.8 + vec2(t * 0.025 + graine, -t * 0.015));
}

// Pose la nappe i (0 : la plus basse) sur la couleur c, au pixel pix
vec3 poserNappe(vec3 c, vec2 pix, vec2 origine, float i, vec3 ton) {
  float par = uVideParallaxe * (0.55 + i * 0.45);
  vec2 g = pix - origine * par;
  float ech = uVideEchelle * (1.25 - i * 0.2);
  float n = nappe(g / ech, uVideTemps * (0.8 + i * 0.35), i * 17.3);
  float seuil = 0.56 + i * 0.03 - uVideAgite * 0.04;
  // Bord net, tramé sur une bande étroite (en unités du bruit, pour ~1 à 2 px)
  float bande = uVideTrame * 0.006;
  float a = step(trame(floor(pix)) + 0.03, clamp((n - seuil) / max(bande, 0.0001) + 0.5, 0.0, 1.0));
  // Cœur : vers le 5e ton, doucement (les plus hautes nappes s'éclairent plus)
  float coeur = smoothstep(seuil, seuil + 0.16, n) * (0.4 + i * 0.25);
  vec3 col = mix(ton, uVidePal[4], coeur);
  return mix(c, col, a * (0.82 + i * 0.06));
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
  return k * force * vec3(1.0);
}

// Les enseignes de cartes, en 7 × 7 : une rangée (0 en haut) de l'enseigne
// e (0 cœur, 1 carreau, 2 pique, 3 trèfle), ses pixels en bits (64 : à gauche)
float rangeeEnseigne(float e, float y) {
  if (e < 0.5) { if (y < 0.5) return 54.0; if (y < 2.5) return 127.0; if (y < 3.5) return 62.0; if (y < 4.5) return 28.0; if (y < 5.5) return 8.0; return 0.0; }
  if (e < 1.5) { if (y < 0.5) return 8.0; if (y < 1.5) return 28.0; if (y < 2.5) return 62.0; if (y < 3.5) return 127.0; if (y < 4.5) return 62.0; if (y < 5.5) return 28.0; return 8.0; }
  if (e < 2.5) { if (y < 0.5) return 8.0; if (y < 1.5) return 28.0; if (y < 2.5) return 62.0; if (y < 3.5) return 127.0; if (y < 4.5) return 91.0; if (y < 5.5) return 8.0; return 28.0; }
  if (y < 1.5) return 28.0; if (y < 2.5) return 91.0; if (y < 3.5) return 127.0; if (y < 4.5) return 91.0; if (y < 5.5) return 8.0; return 28.0;
}
// Les papiers de la planque, en 7 × 7 : e 0 et 1 une feuille écrite, 2 un
// trombone, 3 un post-it (corne pliée)
float rangeePapier(float e, float y) {
  if (e < 1.5) { if (y < 0.5 || y > 5.5) return 126.0; if (y < 1.5 || y > 4.5) return 66.0; return mod(y, 2.0) < 0.5 ? 90.0 : 66.0; }
  if (e < 2.5) { if (y < 0.5 || y > 5.5) return 56.0; if (y < 1.5) return 68.0; return 84.0; }
  if (y < 4.5) return 126.0; if (y < 5.5) return 124.0; return 120.0;
}
// Une couche de figures : une sur quelques cases de s pixels, qui monte en
// ondulant et scintille (rgb : sa couleur, a : sa présence)
vec4 enseignes(vec2 g, float s, float vitesse, float sel, float force) {
  g.y += uVideTemps * vitesse;
  vec2 cell = floor(g / s);
  float h = hasard(cell + sel);
  if (h > 0.2) return vec4(0.0);
  vec2 pos = floor(vec2(hasard(cell + sel + 3.1), hasard(cell + sel + 7.7)) * (s - 12.0)) + 2.0;
  pos.x += floor(sin(uVideTemps * 0.5 + h * 40.0) * 2.0 + 0.5);
  vec2 f = floor(g - cell * s) - pos;
  if (f.x < 0.0 || f.y < 0.0 || f.x > 6.0 || f.y > 6.0) return vec4(0.0);
  float e = floor(hasard(cell + sel + 1.7) * 4.0);
  float papier = step(1.5, uVideFigures);
  float rangee = papier > 0.5 ? rangeePapier(e, f.y) : rangeeEnseigne(e, f.y);
  float bit = mod(floor(rangee / pow(2.0, 6.0 - f.x) + 0.001), 2.0);
  if (bit < 0.5) return vec4(0.0);
  float sc = 0.5 + 0.5 * sin(uVideTemps * (0.9 + h * 3.0) + h * 70.0);
  bool second = papier > 0.5 ? e > 2.5 : e < 1.5;
  return vec4(second ? uVideRouge : uVideEclat, (0.2 + 0.8 * sc) * force);
}

// pix : pixel de la toile (y vers le bas) ; origine : où tombe l'origine du monde
vec3 couleurVide(vec2 pix, vec2 origine, vec2 taille) {
  if (uVide < 0.5) return uFondVide;
  vec2 w = pix - origine; // point du monde
  vec3 c = uVidePal[0];
  c = poserNappe(c, pix, origine, 0.0, uVidePal[1]);
  // L'ombre de la salle tombe sur la nappe du bas, les autres passent devant
  float os = ombreSalle(w);
  c *= 1.0 - uVideOmbre * os;
  c = poserNappe(c, pix, origine, 1.0, uVidePal[2]);
  c = poserNappe(c, pix, origine, 2.0, uVidePal[3]);
  c *= 1.0 - uVideOmbre * 0.45 * os;

  // Poussières : deux plans (les plus proches suivent plus la caméra)
  float om = 1.0 - os * 0.9;
  vec3 e = uVideEclat - c; // vers la couleur des poussières
  if (uVideFigures > 0.5) {
    // (des figures sur deux plans, et quelques poussières)
    c += e * poussieres(pix - origine * 0.45, 29.0, 5.0 + uVideAgite * 4.0, 0.0, 0.3) * om;
    vec4 a = enseignes(pix - origine * 0.55, 47.0, 4.0 + uVideAgite * 3.0, 5.0, 0.45);
    c = mix(c, a.rgb, a.a * om);
    vec4 b = enseignes(pix - origine * 0.8, 61.0, 7.0 + uVideAgite * 5.0, 19.0, 0.9);
    c = mix(c, b.rgb, b.a * om);
    return c;
  }
  c += e * poussieres(pix - origine * 0.45, 29.0, 5.0 + uVideAgite * 4.0, 0.0, 0.45) * om;
  c += e * poussieres(pix - origine * 0.75, 41.0, 9.0 + uVideAgite * 6.0, 13.0, 0.9) * om;
  return c;
}

// La lisière de l'île (pixel p de la toile, y vers le haut ; w : point du
// monde) : la distance au plus proche pixel plein de la toile (cherchée sur
// 8 rayons, jusqu'à 6 px). Contre lui, le rebord : crème, son dernier rang
// en damier crème / gris ; juste après, des points sombres un pixel sur deux.
// Sa largeur change par petits bouts de bord (émietté). Seulement autour de
// la salle (pas autour d'un éclat perdu dans le vide). Renvoie la couleur en
// rgb et sa présence en a.
float pleinEn(vec2 p) { return step(0.6, texture2D(uMonde, p / uTaille).a); }
vec4 lisiere(vec2 p, vec2 w) {
  if (uVide < 0.5 || uLisLargeur < 0.5) return vec4(0.0);
  float marge = uTuile * 2.0;
  if (w.x < -marge || w.y < -max(marge * 3.0, uLisHaut) || w.x > uSalleTaille.x + marge || w.y > uSalleTaille.y + marge) return vec4(0.0);
  float d = 0.0;
  for (int k = 1; k <= 6; k++) {
    float f = float(k);
    float s = pleinEn(p + vec2(f, 0.0)) + pleinEn(p - vec2(f, 0.0)) + pleinEn(p + vec2(0.0, f)) + pleinEn(p - vec2(0.0, f))
      + pleinEn(p + vec2(f, f)) + pleinEn(p - vec2(f, f)) + pleinEn(p + vec2(f, -f)) + pleinEn(p + vec2(-f, f));
    if (s > 0.0) { d = f; break; }
  }
  if (d < 0.5) return vec4(0.0);
  // Largeur de ce bout de bord (3 px de long) : la moyenne, un de moins,
  // un ou deux de plus
  float h = hasard(floor(w / 3.0) + 0.5);
  float l = uLisLargeur + (h < 0.3 ? -1.0 : h > 0.92 ? 2.0 : h > 0.7 ? 1.0 : 0.0);
  // Animée : la largeur ondule (un bruit qui défile le long du bord, comme
  // une flamme néon ; par pas de 2 px pour rester en gros pixels)
  float t = uVideTemps;
  vec2 q = floor(w / 2.0) * 2.0;
  l += (bruit(q * 0.09 + vec2(t * 0.7, -t * 0.45)) + bruit(q * 0.21 - vec2(t * 1.3, t * 0.8)) * 0.5 - 0.75) * 2.0 * uLisOnde;
  l = max(l, 1.0);
  // et des reflets clairs courent tout autour, en bandes diagonales
  float vague = smoothstep(0.82, 1.0, sin((w.x - w.y) * 0.03 - t * 2.2) * 0.5 + 0.5)
              + smoothstep(0.9, 1.0, sin((w.x + w.y * 0.7) * 0.018 + t * 1.3) * 0.5 + 0.5) * 0.6;
  vec3 clair = mix(uLisClair, uLisVif, min(1.0, vague) * uLisReflet);
  float damier = mod(floor(w.x) + floor(w.y), 2.0);
  if (d < l) return vec4(clair, 1.0);
  if (d < l + 0.5) return vec4(mix(clair, uLisGris, damier), 1.0);
  if (d < l + 1.5) return damier > 0.5 ? vec4(uLisSombre, 1.0) : vec4(uLisGris, 0.45);
  return vec4(0.0);
}
`;

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// État du vide d'une image à l'autre : palette (fondue d'un étage à l'autre,
// vers celle du boss en combat contre lui), agitation, temps propre
export function creerEtatVide(cfg) {
  const V = cfg.vide;
  const pal = V.palettes[0].couleurs.map(hexRgb).flat();
  const eclat = hexRgb(V.palettes[0].eclat);
  // les lisières, en couleurs 0 → 1 : celle de la planque, celle de chaque décor
  const lis = (L) => ({ largeur: L.largeur, clair: hexRgb(L.clair), gris: hexRgb(L.gris), sombre: hexRgb(L.sombre), onde: L.onde ?? 0, reflet: L.reflet ?? 0, vif: hexRgb(L.vif ?? '#edfff2') });
  const lisBase = lis(V.lisiere);
  const lisDecors = Object.fromEntries(Object.entries(V.decors ?? {}).map(([k, D]) => [k, lis(D.lisiere ?? V.lisiere)]));
  const rouges = Object.fromEntries(Object.entries(V.decors ?? {}).map(([k, D]) => [k, hexRgb(D.rouge ?? '#e0566c')]));
  // actif : le vide est peint (la planque, un décor de CONFIG.vide.decors)
  const etat = { pal: new Float32Array(pal), eclat, agite: 0, boss: 0, temps: 0, actif: false, cle: null, lisiere: lisBase, figures: 0, rouge: hexRgb('#e0566c') };
  // m : le monde ; dt : secondes
  etat.maj = (m, dt) => {
    const d = m.salle.descr;
    const nom = m.etage?.planque ? 'planque' : m.etage?.decor;
    const D = nom ? V.decors?.[nom] : null;
    etat.actif = !!m.etage?.planque || !!D;
    etat.lisiere = D ? lisDecors[nom] : lisBase;
    etat.figures = { cartes: 1, bureau: 2 }[D?.figures] ?? 0;
    if (D) etat.rouge = rouges[nom];
    const combat = m.salle.etat === 'combat' && !d?.videe;
    const boss = combat && d?.type === 'boss' ? 1 : 0;
    const k = 1 - Math.exp(-dt * 1.5);
    etat.agite += ((combat ? 1 : 0) - etat.agite) * k;
    etat.boss += (boss - etat.boss) * k;
    etat.temps += dt * (1 + etat.agite * V.agitation);
    // (le casino : les couleurs de la zone de l'étage, CONFIG.zones)
    const Zv = nom === 'casino' ? zoneDe(cfg, m.etage?.numero)?.vide : null;
    const P = Zv ? { ...D, ...Zv } : D ?? V.palettes[Math.min(V.palettes.length - 1, (m.etage?.numero ?? 1) - 1)];
    const cible = P.couleurs.map(hexRgb).flat();
    const cibleEclat = hexRgb(P.eclat);
    const B = V.boss.couleurs.map(hexRgb).flat();
    // fondu de palette (changement d'étage) ; d'un décor à l'autre : d'un coup
    const cle = nom && D ? nom : 'base';
    const kp = cle !== etat.cle ? 1 : 1 - Math.exp(-dt * 0.8);
    etat.cle = cle;
    for (let i = 0; i < 15; i++) {
      const c = cible[i] + (B[i] - cible[i]) * etat.boss;
      etat.pal[i] += (c - etat.pal[i]) * kp;
    }
    const BE = hexRgb(V.boss.eclat);
    for (let i = 0; i < 3; i++) etat.eclat[i] += (cibleEclat[i] + (BE[i] - cibleEclat[i]) * etat.boss - etat.eclat[i]) * kp;
  };
  return etat;
}

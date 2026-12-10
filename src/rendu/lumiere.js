// Copié du premier jeu (Moutons de poussière, src/rendu/lumiere.js), une seule
// retouche : le bloom ignore en partie le blanc (uBlanc), parce qu'ici le
// héros et les jetons sont blancs et brilleraient en permanence.
//
// Lumière en WebGL : une passe sur la carte graphique, posée entre le dessin du
// monde et ce qui doit rester lisible (chiffres de dégâts, flèches, rougeur).
//
// Le monde est d'abord dessiné en Canvas 2D sur la petite toile (1 pixel = 1
// pixel du jeu). On envoie cette image au GPU, et un « fragment shader » calcule
// chaque pixel en deux temps :
//  1. la nuit est un étalonnage des couleurs (comme les tables de couleurs de
//     Graveyard Keeper) : plus sombre, moins saturée, bleutée, mais les ombres
//     ne tombent jamais dans le noir ;
//  2. les lumières sont des taches floues additionnées (chute douce, sans
//     anneaux) ; là où elles tombent, le pixel retrouve ses vraies couleurs,
//     un peu teintées, avec un léger halo près des sources.
//  3. les ombres : celles des nuages (un bruit qui glisse avec le vent) et
//     celles des objets (décor, personnages, objets : voir ombres.js, lues dans
//     l'alpha de la toile) ont exactement le même rendu.
//  4. l'ambiance de l'étage (CONFIG.ambiance) : des rayons de soleil qui
//     entrent par des brèches des murs (ombrés par les murs intérieurs) ; la brume de jour,
//     qui s'éclaire dans les rayons ; des poussières qui flottent et
//     scintillent (plus vives dans les rayons) ; puis, au post-traitement,
//     un lavis de couleur (la scène tirée vers un dégradé de deux teintes).
//     Le vide n'en reçoit rien (l'alpha de la scène le marque, uMarque).
// Un grain d'un demi-niveau de couleur évite les bandes dans les dégradés sombres.
//
// Sans WebGL (vieux navigateur, carte graphique refusée), `pret` vaut false et
// le jeu s'affiche comme avant.

import { VIDE_GLSL } from './vide.js';

export const MAX_LUMIERES = 64;

const SOMMETS = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const PIXELS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float; // la brume suit le monde : grandes coordonnées
#else
precision mediump float;
#endif
uniform sampler2D uMonde;
uniform vec2 uTaille;          // taille de la toile (pixels du jeu)
uniform vec3 uAmbiante;        // couleur du ciel (1, 1, 1 = plein jour)
uniform float uGris;           // désaturation de la nuit (0 à 1)
uniform float uNuit;           // 0 = jour, 1 = pleine nuit
uniform vec3 uFond;            // couleur que gardent les ombres la nuit
uniform float uTeinte;         // part de la couleur des lumières sur ce qu'elles éclairent
uniform float uHalo;           // halo additif près des sources
uniform float uFlash;          // éclair qui illumine tout l'écran
uniform vec2 uOrigine;         // où tombe l'origine du monde sur la toile
uniform float uTemps;
uniform float uBrume;          // force de la brume (0 = pas de brume)
uniform float uNuages;         // force des ombres de nuages (0 = aucune)
uniform float uOmbres;         // force des ombres des objets (0 = aucune)
uniform vec3 uTeinteOmbre;     // couleur par laquelle une ombre pleine multiplie
uniform float uNuagesEch;      // taille des nuages (pixels)
uniform vec2 uNuagesVit;       // vitesse des nuages (pixels par seconde)
uniform vec3 uBrumeCoul;
uniform float uBrumeEch;       // taille des nappes (pixels)
uniform vec2 uBrumeVit;        // vitesse des nappes (pixels par seconde)
uniform float uRayons;         // force des rayons (0 = aucun)
uniform vec3 uRayonsCoul;
uniform vec2 uRayonsDir;       // sens des rayons (vecteur unité, y vers le bas)
uniform float uRayonsLarg;     // écart moyen entre deux brèches (pixels)
uniform float uRayonsVit;      // vitesse de leur respiration
uniform float uBrumeMur;       // brume en plus le long des murs (0 à 1)
uniform sampler2D uSilhouettes; // ombres portées des sprites (alpha), à l'échelle de l'écran (dessin.js)
uniform float uSilForce;        // combien elles coupent les rayons (0 : pas d'ombres)
uniform float uAssombrir;      // la salle plus sombre hors des rayons et des lumières (0 à 1)
uniform float uPoussiere;      // part des cases qui ont une poussière (0 = aucune)
uniform vec3 uPoussiereCoul;
uniform float uMarque;         // 1 : l'alpha dit « salle » (1) ou « vide » (0), pour le post-traitement
uniform int uN;
uniform vec4 uLum[${MAX_LUMIERES}];  // x, y (origine en bas à gauche), rayon, intensité
uniform vec3 uCoul[${MAX_LUMIERES}];

float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float hasard(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
// Trame ordonnée (Bayer 4 × 4) : un seuil entre 0 et 1 par pixel, en motif régulier.
float trame2(vec2 a) { a = mod(a, 2.0); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float trame(vec2 a) { return trame2(floor(a * 0.5)) * 0.25 + trame2(a); }
float bruit(vec2 q) {
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hasard(i), hasard(i + vec2(1.0, 0.0)), f.x), mix(hasard(i + vec2(0.0, 1.0)), hasard(i + vec2(1.0, 1.0)), f.x), f.y);
}
${VIDE_GLSL}
void main() {
  vec2 p = floor(gl_FragCoord.xy) + 0.5;
  vec4 m = texture2D(uMonde, p / uTaille);
  vec3 c = m.rgb;

  // Taches de lumière floues : (1 - d²)², douce au centre comme au bord.
  vec3 teinte = vec3(0.0);
  float niveau = 0.0;
  float coeur = 0.0;
  for (int i = 0; i < ${MAX_LUMIERES}; i++) {
    if (i >= uN) break;
    vec4 s = uLum[i];
    vec2 e = (p - s.xy) / s.z;
    float d2 = dot(e, e);
    if (d2 >= 1.0) continue;
    float a = (1.0 - d2);
    a *= a;
    teinte += uCoul[i] * a * s.w;
    niveau += a * s.w;
    coeur += a * a * s.w;
  }
  teinte /= max(niveau, 0.0001);

  // Le vide (vide.js) : là où rien n'a été dessiné (alpha 0), ou en partie
  // derrière ce qui est à moitié transparent. Les lumières proches l'éclairent
  // un peu ; ni nuit, ni nuages, ni brume. Contre la salle, sa lisière.
  vec3 vide = vec3(0.0);
  if (m.a < 0.999) {
    vec2 pv = vec2(p.x, uTaille.y - p.y);
    vide = couleurVide(pv, uOrigine, uTaille);
    vec4 li = lisiere(p, floor(pv - uOrigine));
    vide = mix(vide, li.rgb, li.a);
    vide *= 1.0 + clamp(niveau, 0.0, 1.5) * 0.2;
    vide += teinte * coeur * 0.035;
    if (m.a < 0.004) {
      vide = mix(vide, vide * 1.25 + vec3(0.06, 0.08, 0.12), uFlash);
      gl_FragColor = vec4(vide + (grain(p) - 0.5) / 255.0, 1.0 - uMarque);
      return;
    }
  }

  // Nuit étalonnée
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 nuit = mix(c, vec3(lum), uGris) * uAmbiante;
  nuit = max(nuit, uFond * (0.6 + lum));

  // Éclairé : les vraies couleurs, un peu teintées par la lumière
  vec3 jour = c * mix(vec3(1.0), teinte, uTeinte);
  float k = clamp(niveau, 0.0, 1.0);
  vec3 r = mix(nuit, jour, k);
  r += teinte * (coeur * uHalo * uNuit + max(niveau - 1.0, 0.0) * 0.25);

  // Ombres : celles des nuages (un bruit à grande échelle qui glisse avec le
  // vent) et celles des objets (alpha de la toile : 1 = rien, 0,5 = pleine).
  // Une ombre assombrit et refroidit un peu ; la nuit, plus légère près des
  // lumières. En pixel art : trois paliers (rien, demi-ombre, ombre), passés
  // de l'un à l'autre par une trame de Bayer 4 × 4 accrochée aux pixels du
  // monde. Nuage et objet ne s'additionnent pas : on garde la plus forte.
  vec2 wp = vec2(p.x - uOrigine.x, uTaille.y - p.y - uOrigine.y);
  float seuil = trame(floor(wp));
  float oc = 0.0;
  if (uNuages > 0.0) {
    vec2 wn = wp / uNuagesEch - uNuagesVit * uTemps / uNuagesEch;
    float n = bruit(wn) * 0.7 + bruit(wn * 2.3 + 5.7) * 0.3;
    oc = floor(smoothstep(0.47, 0.59, n) * 2.0 + seuil) / 2.0 * uNuages;
  }
  // (+ 0,02 : l'alpha arrive en 8 bits ; une ombre pleine doit rester pleine)
  float oo = clamp((1.0 - m.a) * 2.0 + 0.02, 0.0, 1.0);
  oo = floor(oo * 2.0 + seuil) / 2.0 * uOmbres;
  float o = max(oc, oo) * (1.0 - k * 0.5 * uNuit);
  r *= mix(vec3(1.0), uTeinteOmbre, o);

  // Brume : deux bruits doux qui glissent en sens contraires, accrochés au
  // monde (elle ne suit pas la caméra) ; plus légère dans la lumière.
  float b = 0.0;
  if (uBrume > 0.0) {
    vec2 w = vec2(p.x - uOrigine.x, uTaille.y - p.y - uOrigine.y) / uBrumeEch;
    vec2 v = uBrumeVit * uTemps / uBrumeEch;
    b = bruit(w - v) * 0.6 + bruit(w * 2.3 + v * 1.6 + 7.3) * 0.4;
    // (plus épaisse le long des murs : là où le sol s'arrête à moins de ~30 px)
    float mur = 0.0;
    if (uBrumeMur > 0.0) {
      float sol = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        sol += solVide(wp + vec2(cos(a), sin(a)) * 30.0);
      }
      mur = smoothstep(0.1, 0.7, 1.0 - sol / 8.0) * uBrumeMur;
    }
    b = smoothstep(0.42 - mur * 0.4, 0.82, b + mur * 0.25) * uBrume * (1.0 + mur * 1.5) * (1.0 - k * 0.6);
    r = mix(r, uBrumeCoul * uAmbiante, b);
  }

  // Rayons de lumière : le soleil (sens uRayonsDir) passe par des brèches
  // dans les murs (ceux du haut et de gauche, de son côté). Pour un pixel,
  // on remonte vers le soleil jusqu'au premier mur : s'il est au bord de la
  // salle et que ce rayon-là passe par une brèche, il est éclairé. Les
  // brèches se rangent le long de la coordonnée en travers du faisceau (s) :
  // une case de uRayonsLarg px sur deux ou trois en a une, plus ou moins
  // large. Le faisceau part net du mur, s'élargit en pénombre et s'estompe
  // en avançant ; un mur intérieur (pilier, bloc) le coupe : son ombre. Tous
  // respirent ensemble, lentement (un nuage passe devant le soleil).
  float ray = 0.0;
  if (uRayons > 0.0) {
    vec2 d = uRayonsDir;
    // Remonter jusqu'au premier mur (pas de 8 px, puis on affine ; au-delà de
    // 384 px, le faisceau s'est déjà éteint)
    float t = -1.0;
    for (int i = 1; i <= 48; i++) {
      float ti = float(i) * 8.0;
      if (solVide(wp - d * ti) < 0.5) { t = ti; break; }
    }
    if (t > 0.0) {
      float t0 = t - 8.0;
      for (int j = 0; j < 3; j++) {
        float tm = (t0 + t) * 0.5;
        if (solVide(wp - d * tm) < 0.5) t = tm; else t0 = tm;
      }
      vec2 entree = wp - d * t;
      // (entré par un mur du bord, côté soleil : sinon, l'ombre d'un mur intérieur)
      float bord = max(step(entree.y, uTuile * 0.6) * step(0.0, d.y), step(entree.x, uTuile * 0.6) * step(0.0, d.x));
      bord = max(bord, max(step(uSalleTaille.y - uTuile * 0.6, entree.y) * step(d.y, 0.0), step(uSalleTaille.x - uTuile * 0.6, entree.x) * step(d.x, 0.0)));
      float sv = dot(wp, vec2(-d.y, d.x));
      float cel = floor(sv / uRayonsLarg);
      float h1 = hasard(vec2(cel, 7.1) + uSalleTaille * 0.013);
      if (bord > 0.5 && h1 < 0.55) {
        float h2 = hasard(vec2(cel, 3.7));
        float h3 = hasard(vec2(cel, 9.3));
        float milieu = (cel + 0.25 + 0.5 * h2) * uRayonsLarg;
        float demi = uRayonsLarg * (0.12 + 0.2 * h3);
        float flou = 1.5 + t * 0.06;
        ray = 1.0 - smoothstep(demi - flou, demi + flou, abs(sv - milieu));
        ray *= exp(-t / 220.0) * smoothstep(0.0, 10.0, t) * (1.0 - smoothstep(200.0, 370.0, t));
        ray *= 0.85 + 0.15 * sin(uTemps * 0.35 * uRayonsVit + h2 * 6.0);
      }
    }
    // (les ombres portées des personnages, cartons… coupent le faisceau)
    if (uSilForce > 0.0) ray *= 1.0 - texture2D(uSilhouettes, p / uTaille).a * uSilForce;
    ray *= uRayons;
  }
  // (hors des rayons et des lumières : plus sombre, pour qu'ils ressortent)
  r *= 1.0 - uAssombrir * (1.0 - clamp(ray * 3.0 + k * 0.8, 0.0, 1.0));
  r += uRayonsCoul * ray * (0.8 + 1.2 * b) * (0.6 + 0.6 * dot(c, vec3(0.299, 0.587, 0.114)));

  // Poussières : une case sur ~1/uPoussiere en a une, qui flotte autour de
  // son milieu (le champ entier dérive) ; un pixel, qui scintille, plus vif
  // dans un rayon ; une sur six est une petite croix
  if (uPoussiere > 0.0) {
    const float C = 20.0;
    vec2 q = wp + vec2(uTemps * 3.0, -uTemps * 1.7);
    vec2 cel = floor(q / C);
    float h = hasard(cel + 31.7);
    if (h < uPoussiere) {
      vec2 centre = (cel + 0.5) * C + vec2(sin(uTemps * 0.6 + h * 40.0), cos(uTemps * 0.45 + h * 17.0)) * C * 0.3;
      vec2 e = floor(q) - floor(centre);
      float croix = step(h, uPoussiere / 6.0);
      float sur = step(abs(e.x) + abs(e.y), croix * 1.0 + 0.5) * (1.0 - step(0.5, abs(e.x) * abs(e.y)));
      float coeur = step(abs(e.x) + abs(e.y), 0.5);
      float vif = (0.45 + 0.55 * (0.5 + 0.5 * sin(uTemps * (1.5 + h * 3.0) + h * 60.0))) * (0.7 + ray * 3.0);
      r = mix(r, uPoussiereCoul, clamp(sur * vif * (0.55 + 0.45 * coeur), 0.0, 1.0));
    }
  }

  // Ce qui est à moitié transparent par-dessus le vide (poussières, éclats)
  r = mix(vide, r, m.a);

  // Éclair : tout l'écran blanchit un instant, en bleu froid
  r = mix(r, c * 1.25 + vec3(0.06, 0.08, 0.12), uFlash);

  r += (grain(p) - 0.5) / 255.0;
  gl_FragColor = vec4(r, 1.0);
}
`;

// ---------- Post-traitement (U.post) ----------
// Trois petites passes à mi-résolution de la toile (déjà petite) pour le
// bloom, puis une passe finale : bloom + étalonnage + vignette. Le tout coûte
// quelques dixièmes de milliseconde : on travaille sur ~1/16 des pixels de l'écran.

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

// Bloom, étape 1 : ne garde que ce qui brille vraiment (gemmes, tirs, éclats,
// flashs blancs), sur une toile deux fois plus petite. La lecture lissée au
// centre d'un bloc 2 × 2 en fait la moyenne. On se fie au canal le plus fort
// (une couleur pure et vive brille autant qu'un blanc), avec un genou doux.
const EXTRAIT = `${PRECISION}
uniform sampler2D uTex;
uniform vec2 uTaille;
uniform float uSeuil;
uniform float uGenou;
uniform float uBlanc;  // 0 : le blanc brille comme le reste ; 1 : seules les couleurs brillent
void main() {
  vec3 c = texture2D(uTex, gl_FragCoord.xy / uTaille).rgb;
  float m = max(c.r, max(c.g, c.b));
  float k = smoothstep(uSeuil, uSeuil + uGenou, m);
  float sat = (m - min(c.r, min(c.g, c.b))) / max(m, 0.001);
  k *= mix(1.0, smoothstep(0.15, 0.6, sat), uBlanc);
  gl_FragColor = vec4(c * k * k, 1.0);
}
`;

// Bloom, étape 2 : flou gaussien séparé (9 points en 5 lectures lissées),
// une fois à l'horizontale, une fois à la verticale.
const FLOU = `${PRECISION}
uniform sampler2D uTex;
uniform vec2 uTaille;
uniform vec2 uPas;   // direction × étalement, en fraction de texture
void main() {
  vec2 p = gl_FragCoord.xy / uTaille;
  vec3 c = texture2D(uTex, p).rgb * 0.2270270;
  c += texture2D(uTex, p + uPas * 1.3846154).rgb * 0.3162162;
  c += texture2D(uTex, p - uPas * 1.3846154).rgb * 0.3162162;
  c += texture2D(uTex, p + uPas * 3.2307692).rgb * 0.0702703;
  c += texture2D(uTex, p - uPas * 3.2307692).rgb * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}
`;

// Passe finale : la scène + son bloom, puis l'étalonnage « automne » :
//  - contraste en S doux (les ombres creusent, les lumières montent) ;
//  - vibrance : les couleurs ternes gagnent en saturation, pas les vives ;
//  - ombres refroidies (bleu-violet), lumières réchauffées (or) ;
//  - vignette légère qui ramène l'œil au centre.
// Le bloom est ajouté en « écran » (1 - (1 - a)(1 - b)) : il ne brûle jamais en blanc pur.
const COMPOSE = `${PRECISION}
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uTaille;
uniform float uBloomForce;
uniform float uContraste;
uniform float uVibrance;
uniform vec3 uFroid;
uniform vec3 uChaud;
uniform float uVignette;
uniform sampler2D uFlou;    // la scène floutée (à mi-résolution)
uniform float uFlouBord;    // flou des bords de l'écran (0 = aucun)
uniform float uMono;        // lavis de l'ambiance (0 = aucun)
uniform vec3 uMonoSombre;   // ce que deviennent les ombres
uniform vec3 uMonoClair;    // ce que deviennent les lumières
uniform int uNbPal;         // palette imposée (CONFIG.palette) : nombre de couleurs (0 = aucune)
uniform vec3 uPal[64];
uniform float uTrame;       // force du tramage (matrice de Bayer 4 × 4) avant d'arrondir
// Matrice de Bayer 4 × 4, de 0 à 1 (sans tableau : GLSL ES 1.0)
float bayer(vec2 p) {
  vec2 a = mod(p, 2.0);
  vec2 b = mod(floor(p / 2.0), 2.0);
  float v1 = 2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y; // 0 2 3 1
  float v2 = 2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y;
  return (4.0 * v1 + v2 + 0.5) / 16.0;
}
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = floor(gl_FragCoord.xy) + 0.5;
  vec2 uv = p / uTaille;
  vec4 sc = texture2D(uScene, uv);
  vec3 c = sc.rgb;
  // Bords flous : la scène floutée gagne vers les coins (l'œil reste au centre)
  if (uFlouBord > 0.0) {
    vec2 qb = uv - 0.5;
    qb.x *= uTaille.x / uTaille.y;
    c = mix(c, texture2D(uFlou, uv).rgb, uFlouBord * smoothstep(0.3, 0.85, length(qb) * 1.25));
  }
  // Lavis : la salle (pas le vide, alpha 0) tirée vers un dégradé de deux
  // teintes selon sa clarté ; les couleurs vives en gardent plus
  if (uMono > 0.0) {
    float l0 = dot(c, vec3(0.299, 0.587, 0.114));
    float s0 = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    vec3 lavis = mix(uMonoSombre, uMonoClair, smoothstep(0.0, 1.0, l0));
    c = mix(c, lavis, uMono * sc.a * (1.0 - 0.6 * smoothstep(0.35, 0.8, s0)));
  }
  vec3 b = texture2D(uBloom, uv).rgb * uBloomForce;
  c = 1.0 - (1.0 - c) * (1.0 - clamp(b, 0.0, 1.0));

  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), uContraste);

  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, 1.0 + uVibrance * (1.0 - sat));

  float o = 1.0 - smoothstep(0.0, 0.55, l);
  float h = smoothstep(0.45, 1.0, l);
  c += uFroid * o + uChaud * h;

  vec2 q = uv - 0.5;
  q.x *= uTaille.x / uTaille.y;
  c *= 1.0 - uVignette * smoothstep(0.4, 1.0, length(q) * 1.25);

  // Palette imposée : chaque pixel prend la couleur la plus proche de la
  // palette, après un léger tramage (les dégradés deviennent des trames)
  if (uNbPal > 0) {
    vec3 t = clamp(c + (bayer(floor(gl_FragCoord.xy)) - 0.5) * uTrame, 0.0, 1.0);
    vec3 best = uPal[0];
    float dmin = 1e9;
    for (int i = 0; i < 64; i++) {
      if (i >= uNbPal) break;
      vec3 d = t - uPal[i];
      float rm = 0.5 * (t.r + uPal[i].r);
      float e = (2.0 + rm) * d.r * d.r + 4.0 * d.g * d.g + (3.0 - rm) * d.b * d.b;
      if (e < dmin) { dmin = e; best = uPal[i]; }
    }
    gl_FragColor = vec4(best, 1.0);
    return;
  }
  c += (grain(p + 17.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}
`;

export function creerLumiere() {
  const toile = document.createElement('canvas');
  const gl = toile.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) return { pret: false };

  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  // Un programme et ses uniformes (le sommet « a » toujours en 0).
  const programme = (source, noms) => {
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, SOMMETS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, source));
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const u = {};
    for (const nom of noms) u[nom] = gl.getUniformLocation(prog, nom);
    return { prog, u };
  };
  let principal;
  try {
    principal = programme(PIXELS, ['uMonde', 'uTaille', 'uAmbiante', 'uGris', 'uNuit', 'uFond', 'uTeinte', 'uHalo', 'uFlash', 'uOrigine', 'uTemps', 'uBrume', 'uNuages', 'uOmbres', 'uTeinteOmbre', 'uNuagesEch', 'uNuagesVit', 'uBrumeCoul', 'uBrumeEch', 'uBrumeVit', 'uN', 'uLum', 'uCoul', 'uVide', 'uFondVide', 'uVidePal', 'uVideEclat', 'uVideTemps', 'uVideAgite', 'uVideParallaxe', 'uVideEchelle', 'uVideTrame', 'uVideOmbre', 'uLisClair', 'uLisGris', 'uLisSombre', 'uLisLargeur', 'uLisOnde', 'uLisReflet', 'uLisVif', 'uLisHaut', 'uVideFigures', 'uVideRouge', 'uSalleTaille', 'uMasque', 'uMasqueTaille', 'uTuile', 'uRayons', 'uRayonsCoul', 'uRayonsDir', 'uRayonsLarg', 'uRayonsVit', 'uPoussiere', 'uPoussiereCoul', 'uMarque', 'uAssombrir', 'uBrumeMur', 'uSilhouettes', 'uSilForce']);
  } catch (e) {
    console.warn('Lumière WebGL indisponible :', e);
    return { pret: false };
  }
  const u = principal.u;
  gl.useProgram(principal.prog);
  gl.uniform1i(u.uMonde, 0);

  // Un grand triangle qui couvre tout l'écran.
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const nouvelleTexture = (filtre) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtre);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); // le bas de l'image en y = 0, comme gl_FragCoord
  const texture = nouvelleTexture(gl.NEAREST);

  // Masque de la salle pour le vide (son ombre) : une case par texel, lu
  // lissé, avec 2 cases vides tout autour (dehors = 0). Sur l'unité 2.
  const texMasque = nouvelleTexture(gl.LINEAR);
  gl.uniform1i(u.uMasque, 2);
  const texSil = nouvelleTexture(gl.NEAREST);
  gl.uniform1i(u.uSilhouettes, 4);
  let masqueCharge = null;
  function chargerMasque(M) {
    if (!M || M === masqueCharge) return;
    masqueCharge = M;
    const l = M.nx + 4;
    const h = M.ny + 4;
    const d = new Uint8Array(l * h);
    for (let r = 0; r < M.ny; r++) for (let c = 0; c < M.nx; c++) d[(r + 2) * l + c + 2] = M.sol[r * M.nx + c] ? 255 : 0;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texMasque);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); // (rangée 0 = haut de la salle, comme le monde)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, l, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, d);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(principal.prog);
    gl.uniform2f(u.uMasqueTaille, l, h);
    gl.uniform1f(u.uTuile, M.T);
  }

  // Post-traitement : ses programmes et ses toiles intermédiaires (textures
  // lissées, pour les moyennes du bloom). Sans eux, on reste sur la seule lumière.
  let post = null;
  try {
    const cible = () => {
      const tex = nouvelleTexture(gl.LINEAR);
      const fbo = gl.createFramebuffer();
      return { tex, fbo, l: 0, h: 0 };
    };
    post = {
      extrait: programme(EXTRAIT, ['uTex', 'uTaille', 'uSeuil', 'uGenou', 'uBlanc']),
      flou: programme(FLOU, ['uTex', 'uTaille', 'uPas']),
      compose: programme(COMPOSE, ['uScene', 'uBloom', 'uTaille', 'uBloomForce', 'uContraste', 'uVibrance', 'uFroid', 'uChaud', 'uVignette', 'uMono', 'uMonoSombre', 'uMonoClair', 'uFlou', 'uFlouBord', 'uNbPal', 'uPal', 'uTrame']),
      scene: cible(),
      a: cible(),
      b: cible(),
      fa: cible(), // (la scène floutée, pour les bords)
      fb: cible(),
    };
  } catch (e) {
    console.warn('Post-traitement WebGL indisponible :', e);
    post = null;
  }
  // (Re)taille une cible ; false si la carte graphique la refuse.
  const tailler = (c, l, h) => {
    if (c.l === l && c.h === h) return true;
    gl.bindTexture(gl.TEXTURE_2D, c.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    c.l = l;
    c.h = h;
    return ok;
  };
  // Dessine `p` dans la cible `c` (null : la toile), en lisant `tex`.
  const passe = (p, c, l, h, tex) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, c ? c.fbo : null);
    gl.viewport(0, 0, l, h);
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u.uTex ?? p.u.uScene, 0);
    gl.uniform2f(p.u.uTaille, l, h);
  };

  let tl = 0;
  let th = 0;

  // source : la petite toile du monde ; lum / coul : n lumières (x, y en pixels
  // de la toile, origine en haut à gauche) ; ciel : { ambiante, gris, nuit, fond, teinte, halo, flash,
  // nuages, ombres, teinteOmbre, … }. L'alpha de `source` porte les ombres des objets (ombres.js).
  // reglage : le post-traitement (U.post, avec `bloom` déjà dosé selon la nuit), ou null.
  function appliquer(source, lum, coul, n, ciel, reglage = null) {
    const w = source.width;
    const h = source.height;
    if (toile.width !== w || toile.height !== h) {
      toile.width = w;
      toile.height = h;
    }
    const hl = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    let fx = reglage && post;
    if (fx && !(tailler(post.scene, w, h) && tailler(post.a, hl, hh) && tailler(post.b, hl, hh) && tailler(post.fa, hl, hh) && tailler(post.fb, hl, hh))) {
      console.warn('Post-traitement WebGL : toiles intermédiaires refusées');
      post = null;
      fx = null;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, fx ? post.scene.fbo : null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(principal.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (w !== tl || h !== th) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      tl = w;
      th = h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
    // y retourné : le shader compte depuis le bas.
    for (let i = 0; i < n; i++) lum[i * 4 + 1] = h - lum[i * 4 + 1];
    gl.uniform2f(u.uTaille, w, h);
    gl.uniform3fv(u.uAmbiante, ciel.ambiante);
    gl.uniform1f(u.uGris, ciel.gris);
    gl.uniform1f(u.uNuit, ciel.nuit);
    gl.uniform3fv(u.uFond, ciel.fond);
    gl.uniform1f(u.uTeinte, ciel.teinte);
    gl.uniform1f(u.uHalo, ciel.halo);
    gl.uniform1f(u.uFlash, ciel.flash);
    gl.uniform2f(u.uOrigine, ciel.origine[0], ciel.origine[1]);
    gl.uniform1f(u.uTemps, ciel.temps);
    gl.uniform1f(u.uBrume, ciel.brume);
    gl.uniform1f(u.uNuages, ciel.nuages);
    gl.uniform1f(u.uOmbres, ciel.ombres);
    gl.uniform3fv(u.uTeinteOmbre, ciel.teinteOmbre);
    if (ciel.nuages > 0) {
      gl.uniform1f(u.uNuagesEch, ciel.nuagesEch);
      gl.uniform2fv(u.uNuagesVit, ciel.nuagesVit);
    }
    if (ciel.brume > 0) {
      gl.uniform3fv(u.uBrumeCoul, ciel.brumeCoul);
      gl.uniform1f(u.uBrumeEch, ciel.brumeEch);
      gl.uniform2fv(u.uBrumeVit, ciel.brumeVit);
    }
    // Le vide (ciel.vide : { actif, fond, pal, eclat, temps, agite, parallaxe, echelle, salle: [W, H], masque })
    const V = ciel.vide;
    gl.uniform1f(u.uVide, V?.actif ? 1 : 0);
    gl.uniform3fv(u.uFondVide, V?.fond ?? [0, 0, 0]);
    // (le masque de la salle sert aussi aux rayons et à la brume des murs)
    if (V?.masque) {
      chargerMasque(V.masque);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texMasque);
      gl.activeTexture(gl.TEXTURE0);
    }
    if (V?.actif) {
      gl.uniform3fv(u.uVidePal, V.pal);
      gl.uniform3fv(u.uVideEclat, V.eclat);
      gl.uniform1f(u.uVideTemps, V.temps);
      gl.uniform1f(u.uVideAgite, V.agite);
      gl.uniform1f(u.uVideParallaxe, V.parallaxe);
      gl.uniform1f(u.uVideEchelle, V.echelle);
      gl.uniform1f(u.uVideTrame, V.trame);
      gl.uniform1f(u.uVideOmbre, V.ombre);
      gl.uniform3fv(u.uLisClair, V.lisiere.clair);
      gl.uniform3fv(u.uLisGris, V.lisiere.gris);
      gl.uniform3fv(u.uLisSombre, V.lisiere.sombre);
      gl.uniform1f(u.uLisLargeur, V.lisiere.largeur);
      gl.uniform1f(u.uLisOnde, V.lisiere.onde);
      gl.uniform1f(u.uLisReflet, V.lisiere.reflet);
      gl.uniform1f(u.uLisHaut, V.lisiere.haut ?? 0);
      gl.uniform3fv(u.uLisVif, V.lisiere.vif ?? [0.93, 1, 0.95]);
      gl.uniform1f(u.uVideFigures, V.figures ?? 0);
      gl.uniform3fv(u.uVideRouge, V.rouge ?? [0.88, 0.34, 0.42]);
      gl.uniform2fv(u.uSalleTaille, V.salle);
    }
    // Ambiance (ciel.rayons / ciel.poussieres : { force | densite, couleur, … } ou absents)
    const R = ciel.rayons;
    gl.uniform1f(u.uRayons, R?.force ?? 0);
    if (R?.force > 0) {
      gl.uniform3fv(u.uRayonsCoul, R.couleur);
      const a = (R.angle * Math.PI) / 180;
      gl.uniform2f(u.uRayonsDir, Math.cos(a), Math.sin(a));
      gl.uniform1f(u.uRayonsLarg, R.ecart);
      gl.uniform1f(u.uRayonsVit, R.vitesse);
    }
    gl.uniform1f(u.uAssombrir, R?.assombrir ?? 0);
    gl.uniform2fv(u.uSalleTaille, V?.salle ?? [0, 0]);
    gl.uniform1f(u.uBrumeMur, V?.masque ? ciel.brumeMur ?? 0 : 0);
    // Ombres portées des sprites (ciel.silhouettes : { toile, force } ou null)
    const Si = R?.force > 0 ? ciel.silhouettes : null;
    gl.uniform1f(u.uSilForce, Si ? Si.force : 0);
    if (Si) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, texSil);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Si.toile);
      gl.activeTexture(gl.TEXTURE0);
    }
    const Po = ciel.poussieres;
    gl.uniform1f(u.uPoussiere, Po?.densite ?? 0);
    if (Po?.densite > 0) gl.uniform3fv(u.uPoussiereCoul, Po.couleur);
    gl.uniform1f(u.uMarque, fx ? 1 : 0);
    gl.uniform1i(u.uN, n);
    if (n) {
      gl.uniform4fv(u.uLum, lum.subarray(0, MAX_LUMIERES * 4));
      gl.uniform3fv(u.uCoul, coul.subarray(0, MAX_LUMIERES * 3));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!fx) return toile;

    // Bloom : extrait (scène → a), flou horizontal (a → b), vertical (b → a).
    const B = reglage.bloom;
    const bloom = B && B.force > 0;
    if (bloom) {
      passe(post.extrait, post.a, hl, hh, post.scene.tex);
      gl.uniform1f(post.extrait.u.uSeuil, B.seuil);
      gl.uniform1f(post.extrait.u.uGenou, B.genou);
      gl.uniform1f(post.extrait.u.uBlanc, B.blanc ?? 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (let i = 0; i < (B.passes ?? 1); i++) {
        const e = B.etalement * (i + 1);
        passe(post.flou, post.b, hl, hh, post.a.tex);
        gl.uniform2f(post.flou.u.uPas, e / hl, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        passe(post.flou, post.a, hl, hh, post.b.tex);
        gl.uniform2f(post.flou.u.uPas, 0, e / hh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    // Bords flous : la scène réduite de moitié et floutée (fb → fa), deux fois
    const flouBord = reglage.flouBord ?? 0;
    if (flouBord > 0) {
      let src = post.scene.tex;
      for (let i = 0; i < 2; i++) {
        const e = 1.4 * (i + 1);
        passe(post.flou, post.fb, hl, hh, src);
        gl.uniform2f(post.flou.u.uPas, e / hl, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        passe(post.flou, post.fa, hl, hh, post.fb.tex);
        gl.uniform2f(post.flou.u.uPas, 0, e / hh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        src = post.fa.tex;
      }
    }

    // Finale : scène + bloom, étalonnage, vignette → la toile.
    const C = post.compose;
    const E = reglage.etalonnage;
    passe(C, null, w, h, post.scene.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, post.a.tex);
    gl.uniform1i(C.u.uBloom, 1);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, post.fa.tex);
    gl.uniform1i(C.u.uFlou, 3);
    gl.uniform1f(C.u.uFlouBord, flouBord);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(C.u.uBloomForce, bloom ? B.force : 0);
    gl.uniform1f(C.u.uContraste, E.contraste);
    gl.uniform1f(C.u.uVibrance, E.vibrance);
    gl.uniform3fv(C.u.uFroid, E.ombres);
    gl.uniform3fv(C.u.uChaud, E.lumieres);
    gl.uniform1f(C.u.uVignette, reglage.vignette);
    const Mo = reglage.mono;
    gl.uniform1f(C.u.uMono, Mo?.force ?? 0);
    if (Mo?.force > 0) {
      gl.uniform3fv(C.u.uMonoSombre, Mo.sombre);
      gl.uniform3fv(C.u.uMonoClair, Mo.clair);
    }
    // (reglage.palette : { couleurs: Float32Array rvb 0–1, n, trame } ou null)
    const Pa = reglage.palette;
    gl.uniform1i(C.u.uNbPal, Pa ? Pa.n : 0);
    if (Pa) {
      gl.uniform3fv(C.u.uPal, Pa.couleurs);
      gl.uniform1f(C.u.uTrame, Pa.trame);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    return toile;
  }

  return { pret: true, appliquer, post: () => !!post };
}

// Ciel à l'instant t (secondes de partie), entre les étapes de `cycle` :
// [[t, [r, v, b], gris], …] (dernière étape gardée ensuite). Renvoie [r, v, b, gris].
export function cielA(cycle, t) {
  const val = (e) => [...e[1], e[2] ?? 0];
  if (t <= cycle[0][0]) return val(cycle[0]);
  for (let i = 1; i < cycle.length; i++) {
    if (t < cycle[i][0]) {
      const a = val(cycle[i - 1]);
      const b = val(cycle[i]);
      const k = (t - cycle[i - 1][0]) / (cycle[i][0] - cycle[i - 1][0]);
      const lisse = k * k * (3 - 2 * k);
      return a.map((v, j) => v + (b[j] - v) * lisse);
    }
  }
  return val(cycle[cycle.length - 1]);
}

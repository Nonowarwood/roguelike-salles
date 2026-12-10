// La scène 3D de l'écran de fin (rendu/bilan.js), rendue par Three.js (sur
// la carte graphique) à la résolution du jeu, sans lissage : ses pixels
// restent nets, comme le reste. Chargée à part (import dynamique), en
// arrière-plan pendant la partie.
//
// Le Macintosh Plus de la chambre (rendu/macplus.js) est posé sur le tapis
// vert d'une table de poker, dans le noir, sous une lampe : des piles de
// jetons, deux cartes retournées, un dé rouge. Sa vitre montre ce qu'on y
// colle : l'image du jeu (au début, elle remplit la toile : le jeu tournait
// sur cet écran), puis le terminal du bilan. L'écran éclaire le tapis de sa
// couleur (une lumière rectangulaire).
//
// La caméra suit trois poses (CONFIG.bilan.ecran) : `depart` (face à la
// dalle, l'image du jeu pile sur la toile), `plan` (le plan large, de trois
// quarts, un peu au-dessus) et `lecture` (face à l'écran, qui prend
// `hauteurEcran` de la toile). Chaque grandeur (distance, angle, hauteur,
// point visé) passe par ses clés en douceur, sans dépasser, et pas toutes
// au même instant : le mouvement ne s'arrête jamais net avant la fin.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { macPlus, VITRE } from './macplus.js';

// Une valeur qui passe par ses clés [[t, v]…] (cubique de Hermite) : pente
// nulle aux bouts et aux extremums (elle ne dépasse pas), sinon la moyenne
// harmonique des pentes voisines
function courbe(cles, t) {
  const n = cles.length;
  if (t <= cles[0][0]) return cles[0][1];
  if (t >= cles[n - 1][0]) return cles[n - 1][1];
  let i = 0;
  while (t > cles[i + 1][0]) i++;
  const pente = (j) => {
    if (j === 0 || j === n - 1) return 0;
    const d0 = (cles[j][1] - cles[j - 1][1]) / (cles[j][0] - cles[j - 1][0]);
    const d1 = (cles[j + 1][1] - cles[j][1]) / (cles[j + 1][0] - cles[j][0]);
    return d0 * d1 <= 0 ? 0 : 2 / (1 / d0 + 1 / d1);
  };
  const [t0, v0] = cles[i];
  const [t1, v1] = cles[i + 1];
  const h = t1 - t0;
  const u = (t - t0) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * pente(i) * h + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * pente(i + 1) * h;
}

// Une petite texture dessinée à la main
function texture(l, h, dessin, { net = false } = {}) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  dessin(c.getContext('2d'), l, h);
  const T = new THREE.CanvasTexture(c);
  T.colorSpace = THREE.SRGBColorSpace;
  if (net) {
    T.magFilter = THREE.NearestFilter;
    T.minFilter = THREE.NearestFilter;
    T.generateMipmaps = false;
  }
  return T;
}
const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

// Le tapis : feutre vert moucheté, un carreau de 256 px répété (assez fin
// pour rester net de près)
function tapis() {
  const T = texture(256, 256, (g, l, h) => {
    g.fillStyle = '#1d5c38';
    g.fillRect(0, 0, l, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.04)';
      g.fillRect(Math.floor(Math.random() * l), Math.floor(Math.random() * h), 1 + (i % 2), 1);
    }
  });
  T.wrapS = THREE.RepeatWrapping;
  T.wrapT = THREE.RepeatWrapping;
  T.repeat.set(7, 7);
  T.anisotropy = 4;
  return mat({ map: T, roughness: 1 });
}

// Un jeton de casino : sa tranche rayée de blanc, sa face à liseré
function materiauxJeton(couleur, rayure = '#f2eee4') {
  const tranche = texture(64, 4, (g, l, h) => {
    g.fillStyle = couleur;
    g.fillRect(0, 0, l, h);
    g.fillStyle = rayure;
    for (let i = 0; i < 8; i++) g.fillRect(i * 8 + 2, 0, 4, h);
  }, { net: true });
  const face = texture(32, 32, (g) => {
    g.fillStyle = couleur;
    g.fillRect(0, 0, 32, 32);
    g.strokeStyle = rayure;
    g.lineWidth = 3;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.arc(16, 16, 13.5, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(16, 16, 8, 0, Math.PI * 2);
    g.stroke();
  });
  return [mat({ map: tranche, roughness: 0.6 }), mat({ map: face, roughness: 0.6 }), mat({ map: face, roughness: 0.6 })];
}
function pile(M, n, [x, z], desordre = 0.0015) {
  const G = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.0195, 0.0195, 0.0033, 24);
  for (let i = 0; i < n; i++) {
    const j = new THREE.Mesh(geo, M);
    j.position.set(x + (Math.random() - 0.5) * desordre, 0.0033 * (i + 0.5), z + (Math.random() - 0.5) * desordre);
    j.rotation.y = Math.random() * Math.PI;
    j.castShadow = true;
    j.receiveShadow = true;
    G.add(j);
  }
  return G;
}

// Une carte retournée : dos rouge à croisillons, bord blanc
function carte(x, z, angle, y = 0) {
  const dos = texture(64, 90, (g, l, h) => {
    g.fillStyle = '#f4f0e6';
    g.fillRect(0, 0, l, h);
    g.fillStyle = '#a8232c';
    g.fillRect(4, 4, l - 8, h - 8);
    g.strokeStyle = '#d9545b';
    g.lineWidth = 1;
    for (let k = -h; k < l + h; k += 6) {
      g.beginPath();
      g.moveTo(k, 4);
      g.lineTo(k + h, h + 4);
      g.moveTo(k + h, 4);
      g.lineTo(k, h + 4);
      g.stroke();
    }
    g.strokeStyle = '#f4f0e6';
    g.strokeRect(7.5, 7.5, l - 15, h - 15);
  });
  const blanc = mat({ color: '#f4f0e6', roughness: 0.7 });
  const C = new THREE.Mesh(new THREE.BoxGeometry(0.0635, 0.0006, 0.0889), [blanc, blanc, mat({ map: dos, roughness: 0.7 }), blanc, blanc, blanc]);
  C.position.set(x, y + 0.0003, z);
  C.rotation.y = angle;
  C.castShadow = true;
  C.receiveShadow = true;
  return C;
}

// Le dé rouge, points blancs (une face par côté de la boîte)
function de(x, z, angle) {
  const faces = [1, 6, 2, 5, 3, 4].map((n) =>
    texture(32, 32, (g) => {
      g.fillStyle = '#c62f32';
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = '#fbf3e4';
      const P = { 1: [[16, 16]], 2: [[9, 9], [23, 23]], 3: [[8, 8], [16, 16], [24, 24]], 4: [[9, 9], [23, 9], [9, 23], [23, 23]], 5: [[8, 8], [24, 8], [16, 16], [8, 24], [24, 24]], 6: [[9, 7], [23, 7], [9, 16], [23, 16], [9, 25], [23, 25]] }[n];
      for (const [px, py] of P) {
        g.beginPath();
        g.arc(px, py, 3, 0, Math.PI * 2);
        g.fill();
      }
    }),
  );
  const D = new THREE.Mesh(new RoundedBoxGeometry(0.019, 0.019, 0.019, 2, 0.0035), faces.map((map) => mat({ map, roughness: 0.35 })));
  D.position.set(x, 0.0095, z);
  D.rotation.y = angle;
  D.castShadow = true;
  D.receiveShadow = true;
  return D;
}

export function creerScene(C) {
  const toile = document.createElement('canvas');
  const R = new THREE.WebGLRenderer({ canvas: toile, antialias: false, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  R.setClearColor(0x000000, 0);
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 0.9;
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  const mac = macPlus();
  scene.add(mac.groupe);

  // La table : le tapis, et son bourrelet de cuir sombre
  const sol = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), tapis());
  sol.rotation.x = -Math.PI / 2;
  sol.receiveShadow = true;
  scene.add(sol);
  const bord = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 96), mat({ color: '#2a1712', roughness: 0.55 }));
  bord.rotation.x = Math.PI / 2;
  bord.position.y = 0.02;
  bord.receiveShadow = true;
  scene.add(bord);
  // la ligne d'or des mises, en arc devant le Mac
  const ligne = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.507, 96, 1, 0.22 * Math.PI, 0.56 * Math.PI), mat({ color: '#b8923c', roughness: 0.5, metalness: 0.3 }));
  ligne.rotation.x = -Math.PI / 2;
  ligne.rotation.z = Math.PI;
  ligne.position.set(0, 0.0004, -0.17);
  ligne.receiveShadow = true;
  scene.add(ligne);
  // Les jetons, les cartes, le dé
  scene.add(pile(materiauxJeton('#b8282e'), 9, [0.235, 0.075]));
  scene.add(pile(materiauxJeton('#26232d', '#d9c27a'), 6, [0.275, 0.025]));
  scene.add(pile(materiauxJeton('#eeeae0', '#2d5fa8'), 4, [0.265, 0.115]));
  scene.add(pile(materiauxJeton('#b8282e'), 3, [0.3, 0.08]));
  scene.add(carte(-0.255, 0.12, 0.35));
  scene.add(carte(-0.238, 0.135, -0.12, 0.0006));
  scene.add(de(-0.205, 0.2, 0.7));

  // Les lumières : la lampe au-dessus de la table (chaude, des ombres ;
  // devant le Mac, que son ombre tombe derrière lui et pas sur les cartes),
  // un peu de bleu de nuit partout, et l'écran
  const lampe = new THREE.SpotLight('#ffd29a', 5, 3, 0.6, 0.8, 2);
  lampe.position.set(-0.08, 0.85, 0.45);
  lampe.target.position.set(0, 0, 0.02);
  lampe.castShadow = true;
  lampe.shadow.mapSize.set(1024, 1024);
  lampe.shadow.bias = -0.0004;
  lampe.shadow.normalBias = 0.001;
  lampe.shadow.camera.near = 0.3;
  lampe.shadow.camera.far = 1.6;
  scene.add(lampe, lampe.target);
  scene.add(new THREE.HemisphereLight('#5468a8', '#120a0c', 0.45));
  const lueur = new THREE.RectAreaLight('#ffffff', 0, VITRE.visible[0], VITRE.visible[1]);
  scene.add(lueur);

  // La dalle, dans le monde : son centre, sa normale (vers nous), son haut
  scene.updateMatrixWorld(true);
  const D = mac.dalle;
  const centre = D.getWorldPosition(new THREE.Vector3());
  const q = D.getWorldQuaternion(new THREE.Quaternion());
  const normale = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const haut = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  // (devant le cadre : l'entonnoir, derrière elle, n'en reçoit rien)
  lueur.position.copy(centre).addScaledVector(normale, 0.027);
  lueur.lookAt(centre.clone().add(normale));

  const camera = new THREE.PerspectiveCamera(C.champ, 16 / 9, 0.01, 10);
  const demi = Math.tan(THREE.MathUtils.degToRad(C.champ) / 2);

  // Les deux textures de la dalle : l'image du jeu, le terminal
  const surface = (l, h, mip) => {
    const c = document.createElement('canvas');
    c.width = l;
    c.height = h;
    const T = new THREE.CanvasTexture(c);
    T.colorSpace = THREE.SRGBColorSpace;
    T.magFilter = THREE.NearestFilter;
    T.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    T.generateMipmaps = mip;
    return { toile: c, g: c.getContext('2d'), T, W: l, H: h };
  };

  let taille = null;
  const S = {
    toile,
    jeu: null, // { toile, g, T, W, H, x, y } : l'image du jeu y va en (x, y)
    terminal: null, // { toile, g, T, W, H, x, y, l, h } : l'ouverture en (x, y), l × h
    rect: null, // le rectangle de l'écran (l'ouverture) à la lecture [x0, y0, x1, y1]
    coin: 0, // … le rayon de ses coins (px)
    cles: null,

    // La toile change de taille : les poses, les textures
    dimensionner(L, Hh) {
      if (taille === `${L}x${Hh}`) return;
      taille = `${L}x${Hh}`;
      R.setSize(L, Hh, false);
      camera.aspect = L / Hh;
      camera.updateProjectionMatrix();
      const [LP, HP] = VITRE.plan; // le plan collé
      const [LE, HE, RE] = VITRE.visible; // l'ouverture visible (coins arrondis)
      // Départ : l'image du jeu (à son format, au milieu de la vitre, ses
      // coins dans l'ouverture arrondie) remplit la toile, un pixel du jeu
      // par pixel
      const a = L / Hh;
      const dedans = (x, y) => {
        const dx = x - (LE / 2 - RE);
        const dy = y - (HE / 2 - RE);
        return x <= LE / 2 && y <= HE / 2 && (dx <= 0 || dy <= 0 || Math.hypot(dx, dy) <= RE);
      };
      let fh = 0;
      for (let pas = HE / 2; pas > 1e-6; pas /= 2) if (dedans(((fh + pas) * a) / 2, (fh + pas) / 2)) fh += pas;
      const ppm = Hh / fh;
      const Tw = Math.round(LP * ppm);
      const Th = Math.round(HP * ppm);
      S.jeu?.T.dispose();
      S.jeu = { ...surface(Tw, Th, true), x: Math.round((Tw - L) / 2), y: Math.round((Th - Hh) / 2) };
      const d0 = fh / 2 / demi;
      const P0 = centre.clone().addScaledVector(normale, d0);
      // Lecture : l'écran prend `hauteurEcran` de la toile (ou tient en largeur), un peu au-dessus du milieu
      const k = Math.min((C.hauteurEcran * Hh) / HE, (0.96 * L) / LE); // px par m
      const d2 = Hh / (2 * demi * k);
      const T2 = centre.clone().addScaledVector(haut, -(C.decalage * Hh) / k);
      const P2 = T2.clone().addScaledVector(normale, d2);
      // Le plan large : de trois quarts, au-dessus
      const pl = C.plan;
      const T1 = new THREE.Vector3(...pl.cible);
      // (toile étroite : plus loin, que le Mac et les jetons tiennent en largeur)
      const distance = Math.max(pl.distance, pl.largeur / (2 * demi * a));
      const P1 = T1.clone().add(new THREE.Vector3(Math.cos(pl.elevation) * Math.sin(pl.azimut), Math.sin(pl.elevation), Math.cos(pl.elevation) * Math.cos(pl.azimut)).multiplyScalar(distance));
      // Les clés de chaque grandeur (autour de l'axe vertical du Mac)
      const cyl = (P) => [Math.hypot(P.x, P.z), Math.atan2(P.x, P.z), P.y];
      const [t0, t1, t2] = C.camera;
      const [c0, c1, c2] = [P0, P1, P2].map(cyl);
      const dec = pl.decalages; // (chaque grandeur atteint le plan large à son heure)
      S.cles = {
        r: [[t0, c0[0]], [t1 + dec[0], c1[0]], [t2, c2[0]]],
        a: [[t0, c0[1]], [t1 + dec[1], c1[1]], [t2, c2[1]]],
        y: [[t0, c0[2]], [t1 + dec[2], c1[2]], [t2, c2[2]]],
        cible: [0, 1, 2].map((i) => [[t0, centre.getComponent(i)], [t1, T1.getComponent(i)], [t2, T2.getComponent(i)]]),
      };
      // Le rectangle de l'écran (l'ouverture), à la lecture
      camera.position.copy(P2);
      camera.lookAt(T2);
      camera.updateMatrixWorld(true);
      const W = Math.round(LE * k);
      const H = Math.round(HE * k);
      const c = centre.clone().project(camera);
      const x0 = Math.round(((c.x + 1) / 2) * L - W / 2);
      const y0 = Math.round(((1 - c.y) / 2) * Hh - H / 2);
      S.rect = [x0, y0, x0 + W, y0 + H];
      S.coin = Math.round(RE * k);
      // (la texture du terminal couvre tout le plan ; l'ouverture y va en (x, y))
      S.terminal?.T.dispose();
      const Pw = Math.round(LP * k);
      const Ph = Math.round(HP * k);
      S.terminal = { ...surface(Pw, Ph, true), x: Math.round((Pw - W) / 2), y: Math.round((Ph - H) / 2), l: W, h: H };
    },

    // La caméra à l'instant t
    cadrer(t) {
      const K = S.cles;
      const r = courbe(K.r, t);
      const a = courbe(K.a, t);
      camera.position.set(r * Math.sin(a), courbe(K.y, t), r * Math.cos(a));
      camera.lookAt(courbe(K.cible[0], t), courbe(K.cible[1], t), courbe(K.cible[2], t));
    },

    // Ce que montre la dalle : 'jeu', 'terminal' ou rien (noire) ; `change` :
    // la texture a été redessinée
    montrer(quoi, change = true) {
      const T = quoi === 'jeu' ? S.jeu.T : quoi === 'terminal' ? S.terminal.T : null;
      if (mac.ecran.map !== T) {
        mac.ecran.map = T;
        mac.ecran.color.set(T ? '#ffffff' : '#000000');
        mac.ecran.needsUpdate = true;
      }
      if (T && change) T.needsUpdate = true;
    },

    // La lumière de l'écran : sa couleur ('#rrggbb' ou [r, g, b]) et sa force
    eclairer(couleur, force) {
      if (Array.isArray(couleur)) lueur.color.setRGB(couleur[0] / 255, couleur[1] / 255, couleur[2] / 255, THREE.SRGBColorSpace);
      else lueur.color.set(couleur);
      lueur.intensity = force;
    },

    rendre() {
      R.render(scene, camera);
      return toile;
    },
  };
  // (les shaders compilés d'avance : pas d'à-coup à la première fin)
  S.dimensionner(640, 360);
  S.cadrer(C.camera[1]);
  R.compile(scene, camera);
  return S;
}

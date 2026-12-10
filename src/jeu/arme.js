// Les armes du héros (CONFIG.armes) : celle en main tourne autour de la main
// pour viser le curseur, tire au clic (plus vite en cliquant qu'en gardant le
// bouton, sauf pour les armes automatiques), se recharge seule quand le
// chargeur est vide (ou avec R). Chaque arme garde son chargeur.
//
// Pendant une roulade l'arme se range (elle rétrécit vite et s'efface), puis
// ressort à l'atterrissage avec un petit rebond ; même chose quand on change
// d'arme. `visible` va de 0 (rangée) à 1 (en main). La recharge continue
// pendant la roulade, mais pas après un changement d'arme.
//
// On ne porte que les armes rangées dans la mallette (jeu/mallette.js) :
// touches 1 à 9 et molette suivent leur ordre dans la mallette.

import { particule, douille, nouvelId, impact } from './particules.js';
import { bonusChance } from './de.js';
import { armesDe, statsArme, accessoiresArme } from './mallette.js';
import { modsTir, niveauAtout } from './atouts.js';
import { puiser, reserve, aSec, armeSuivanteChargee, direASec } from './munitions.js';
import { proprietesBalle, traitArme, rechargeChoc, detonerAiguilles, novaFeu } from './effets-tir.js';
import { synergie } from './synergies.js';
import { compter } from './bilan.js';

export function creerArme(armes) {
  return {
    choix: 0,
    chargeurs: armes.map((A) => A.chargeur),
    rafale: null, // balles d'une rafale qui restent à tirer ({ reste, t })
    chauffe: 0, // 0 → 1 : la mitrailleuse chauffe en tirant
    froid: 0, // secondes sans tirer (la chauffe retombe)
    chargeTir: 0, // secondes de charge (arme à charge, clic gardé)
    compte: 0, // tirs de l'arme en main (lance-grenade : une sur `tous`)
    attente: 0,
    attenteMaintenu: 0,
    tampon: 0,
    recharge: 0, // secondes restantes de recharge (0 = prêt)
    etat: 'repos', // repos | tir | recharge
    tEtat: 0,
    recul: 0,
    angle: 0,
    retourne: false,
    visible: 1,
    calme: 0, // secondes sans bouger, tirer ni recharger (pour l'idle)
    frenesie: null, // crans de frénésie (Rageur) : { n, t (s avant d'en perdre un) }
    dernierIon: null, // dernière balle de l'Ioniseur ({ id, t }) : la suivante s'y relie
    salve: 0, // rafale en cours (Patrouille) : son numéro
    sortie: 1, // 0 → 1 pendant que l'arme ressort (pour le rebond)
    pivot: { x: 0, y: 0 },
    bouche: { x: 0, y: 0 },
  };
}

// (avec ses accessoires montés : cf. statsArme)
export const armeEnMain = (m) => statsArme(m, m.arme.choix);

// Point (px, py) de la case de l'arme, placé dans le monde.
// (pièces-arme.js : la longueur dont le silencieux dépasse du canon, en px de la planche)
const ALLONGE_SILENCIEUX = 6;

export function pointArme(A, a, px, py) {
  const k = A.taille ?? 1; // l'arme est réduite autour de la poignée
  const lx = (px - A.pivot[0]) * k - a.recul;
  const ly = (py - A.pivot[1]) * k * (a.retourne ? -1 : 1);
  const c = Math.cos(a.angle);
  const s = Math.sin(a.angle);
  return { x: a.pivot.x + lx * c - ly * s, y: a.pivot.y + lx * s + ly * c };
}

function lancerRecharge(m, a) {
  const A = armeEnMain(m);
  if (a.recharge > 0 || a.chargeurs[a.choix] >= A.chargeur) return;
  if (reserve(m, a.choix) <= 0) return; // (plus rien en réserve : rien à mettre dedans)
  a.recharge = a.rechargeTotale = A.recharge * bonusChance(m).recharge;
  a.etat = 'recharge';
  a.tEtat = 0;
  m.evenements.push({ type: 'recharge' });
  if (traitArme(m.cfg, a.choix).aiguilles) detonerAiguilles(m, m.P?.id); // (Oursin : les aiguilles sautent)
}

// Prend en main l'arme `choix` (numéro dans CONFIG.armes)
export function changerArme(m, a, choix) {
  if (choix == null || choix === a.choix) return;
  a.choix = choix;
  a.recharge = 0;
  a.etat = 'repos';
  a.tEtat = 0;
  a.recul = 0;
  a.rafale = null;
  a.chauffe = 0;
  a.chargeTir = 0;
  a.visible = 0; // la nouvelle arme sort en douceur
  a.sortie = 0;
  m.evenements.push({ type: 'changeArme' });
}

// c : { cx, cy (viseur), tirAppui, tirMaintenu, recharger, arme (numéro), armeSuivante (+1/−1) }
export function majArme(m, a, j, dt, c) {
  const portees = armesDe(m);
  if (m.essai != null && !portees.includes(m.essai)) portees.push(m.essai); // arme d'un présentoir (planque)
  if (portees.length && !portees.includes(a.choix)) changerArme(m, a, portees[0]); // rangée hors de la mallette
  if (c.arme >= 0 && c.arme < portees.length) changerArme(m, a, portees[c.arme]);
  if (c.armeSuivante && portees.length) {
    const n = portees.length;
    const k = portees.indexOf(a.choix);
    changerArme(m, a, portees[(((k < 0 ? 0 : k + c.armeSuivante) % n) + n) % n]);
  }
  const A = armeEnMain(m);
  // (grand chargeur retiré : les balles en trop s'en vont avec lui)
  if (a.chargeurs[a.choix] > A.chargeur) a.chargeurs[a.choix] = A.chargeur;
  const G = m.cfg.maniement;
  const cote = Math.cos(j.visee) >= 0 ? 1 : -1;
  a.retourne = cote < 0;
  a.pivot.x = j.x + cote * G.main[0];
  a.pivot.y = j.y + G.main[1] - j.z;
  a.angle = Math.atan2(c.cy - a.pivot.y, c.cx - a.pivot.x);
  // (un silencieux prolonge le canon : la balle part de son bout)
  const allonge = G.piecesEnMain && accessoiresArme(m, a.choix).bouche === 'silencieux' ? ALLONGE_SILENCIEUX / (A.taille ?? 1) : 0;
  a.bouche = pointArme(A, a, A.bouche[0] + allonge, A.bouche[1]);

  // Rangée pendant la roulade, le coup de couteau (jeu/couteau.js) et
  // l'entrée en jeu (m.rangee : jeu/intro.js), en main sinon
  if (j.roulade || m.P?.couteau?.t != null || m.rangee) {
    a.visible = Math.max(0, a.visible - dt / G.ranger);
    a.sortie = 0;
  } else {
    a.visible = Math.min(1, a.visible + dt / G.sortir);
    a.sortie = a.visible;
  }

  a.attente -= dt;
  a.attenteMaintenu -= dt;
  a.tampon = Math.max(0, a.tampon - dt);
  a.recul = Math.max(0, a.recul - dt * 25);
  a.calme = j.bouge || j.roulade || a.etat !== 'repos' || a.recharge > 0 || a.visible < 1 || c.tirMaintenu ? 0 : a.calme + dt;
  a.tEtat += dt;
  if (a.etat === 'tir' && (!A.images?.tir || a.tEtat * A.images.tir[2] >= A.images.tir[1])) a.etat = 'repos';

  if (a.recharge > 0) {
    a.recharge -= dt;
    if (a.recharge <= 0) {
      a.recharge = 0;
      // (la réserve donne ce qu'elle a : CONFIG.munitions)
      a.chargeurs[a.choix] += puiser(m, a.choix, A.chargeur - a.chargeurs[a.choix]);
      a.etat = 'repos';
      m.evenements.push({ type: 'pret' });
      rechargeChoc(m); // (atout « recharge choc »)
    }
  }
  if (c.recharger) lancerRecharge(m, a);
  if (c.tirAppui) a.tampon = 0.1;
  const Tr = traitArme(m.cfg, a.choix);
  // Chauffe : elle retombe quand on ne tire plus
  a.froid += dt;
  if (Tr.chauffe && a.froid > 0.25) a.chauffe = Math.max(0, a.chauffe - dt / Tr.chauffe.temps);
  // Surchauffe (arme à énergie) : sans tirer, le chargeur remonte seul ; en
  // recharge (surchauffée), le canon fume
  if (Tr.surchauffe) {
    if (a.recharge > 0) {
      if (Math.random() < dt * 25) particule(m, { x: a.bouche.x, y: a.bouche.y, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 25, vie: 0.45, couleur: Math.random() < 0.3 ? A.balle?.couleur ?? '#ffffff' : '#c9c2d4', frein: 2 });
    } else if (a.froid > Tr.surchauffe.delai && a.chargeurs[a.choix] < A.chargeur) {
      a.regen = (a.regen ?? 0) + dt * Tr.surchauffe.regen;
      const n = Math.floor(a.regen);
      a.regen -= n;
      a.chargeurs[a.choix] = Math.min(A.chargeur, a.chargeurs[a.choix] + n);
    }
  }
  // Frénésie : un cran tombe toutes les `duree` s sans tuer ; tant qu'elle
  // dure, le canon crache des braises (plus il y a de crans, plus il y en a)
  if (a.frenesie) {
    const F = Tr.frenesie ?? { duree: 2.5 };
    if ((a.frenesie.t -= dt) <= 0) {
      a.frenesie.n--;
      a.frenesie.t = F.duree;
      if (a.frenesie.n <= 0) a.frenesie = null;
    }
    if (a.frenesie && Tr.frenesie && Math.random() < dt * 6 * a.frenesie.n) particule(m, { x: a.bouche.x, y: a.bouche.y, vx: (Math.random() - 0.5) * 20, vy: -25 - Math.random() * 25, vie: 0.35, couleur: Math.random() < 0.5 ? '#ff5a3a' : '#fff3b0', frein: 2 });
  }
  // Dernière balle (Sang-froid) : elle luit au bout du canon
  if (Tr.derniere && a.chargeurs[a.choix] === 1 && a.recharge <= 0 && Math.random() < dt * 14) particule(m, { x: a.bouche.x + (Math.random() - 0.5) * 3, y: a.bouche.y + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 12, vy: -12 - Math.random() * 10, vie: 0.25, couleur: Math.random() < 0.6 ? '#ffd23f' : '#ffffff', frein: 3 });
  if (j.roulade || a.visible < 0.6) {
    a.chargeTir = 0;
    return; // pas de tir arme rangée
  }

  // Rafale : les balles qui restent partent l'une après l'autre
  if (a.rafale) {
    a.rafale.t -= dt;
    if (a.rafale.t <= 0) {
      if (a.recharge > 0 || a.chargeurs[a.choix] <= 0) a.rafale = null;
      else {
        a.rafale.reste--;
        a.rafale.t += Tr.rafale.ecart;
        tirer(m, a, A, j, c, { suite: true });
        if (a.rafale && a.rafale.reste <= 0) a.rafale = null;
      }
    }
    return;
  }

  // Arme à charge : on garde le clic (elle se charge), on relâche (elle tire)
  if (Tr.charge) {
    a.tampon = 0;
    if (a.recharge > 0) {
      a.chargeTir = 0;
      return;
    }
    if (c.tirMaintenu && a.attente <= 0) {
      if (a.chargeurs[a.choix] <= 0) return aVide(m, a);
      const avant = a.chargeTir;
      a.chargeTir = Math.min(Tr.charge.duree, a.chargeTir + dt);
      const k = a.chargeTir / Tr.charge.duree;
      // Des étincelles convergent vers le canon ; chargée : elle crépite en blanc
      if (Math.random() < dt * (10 + 30 * k)) {
        const an = Math.random() * Math.PI * 2;
        const r = 10 + Math.random() * 8;
        particule(m, { x: a.bouche.x + Math.cos(an) * r, y: a.bouche.y + Math.sin(an) * r, vx: -Math.cos(an) * r * 5, vy: -Math.sin(an) * r * 5, vie: 0.18, couleur: k >= 1 ? '#ffffff' : A.balle?.couleur ?? '#7fe9ff', frein: 2 });
      }
      if (avant < Tr.charge.duree && a.chargeTir >= Tr.charge.duree) {
        m.evenements.push({ type: 'pret' });
        for (let i = 0; i < 10; i++) particule(m, { x: a.bouche.x, y: a.bouche.y, vx: Math.cos((i / 10) * 6.28) * 50, vy: Math.sin((i / 10) * 6.28) * 50, vie: 0.25, couleur: '#ffffff', frein: 5 });
      }
      return;
    }
    if (a.chargeTir > 0) {
      const k = a.chargeTir / Tr.charge.duree;
      a.chargeTir = 0;
      tirer(m, a, A, j, c, { charge: k });
    }
    return;
  }

  const veut = (a.tampon > 0 || c.tirMaintenu) && a.attente <= 0 && (a.tampon > 0 || a.attenteMaintenu <= 0);
  if (!veut || a.recharge > 0) return;
  a.tampon = 0;
  if (a.chargeurs[a.choix] <= 0) return aVide(m, a);
  tirer(m, a, A, j, c);
}

// On tire à vide : la recharge part, ou (plus de réserve) on passe à une
// arme qui a encore des balles
function aVide(m, a) {
  m.evenements.push({ type: 'vide' });
  if (aSec(m, a.choix)) {
    const ref = armeSuivanteChargee(m, armesDe(m), a.choix);
    direASec(m);
    if (ref != null) changerArme(m, a, ref);
    a.attente = 0.3;
    return;
  }
  lancerRecharge(m, a);
}

// Genre de tir d'une arme (rendu/tirs.js : la balle, l'éclair, les impacts) :
// d'après son bruit (plasma, mousse, chevrotine, lourd, sourd), sinon sa famille
const GENRES = { plasma: 'plasma', mousse: 'mousse', chevrotine: 'plomb', lourd: 'lourd', sourd: 'sourd' };
export const genreTir = (A) => GENRES[A.son] ?? (A.famille === 'fusil' ? 'fusil' : 'pistolet');

// o : { suite (une balle de rafale après la 1re), charge (0 à 1 : arme à charge) }
function tirer(m, a, A, j, c, o = {}) {
  const genre = genreTir(A);
  const b = a.bouche;
  const Tr = traitArme(m.cfg, a.choix);
  // La balle part de la bouche vers le viseur (le canon est un peu au-dessus
  // de la main : sans ça, elle passerait à côté) ; viseur trop près : droit devant.
  const loin = Math.hypot(c.cx - a.pivot.x, c.cy - a.pivot.y) > 40;
  const vise = loin ? Math.atan2(c.cy - b.y, c.cx - b.x) : a.angle;
  // Fusil à pompe : `plombs` balles d'un coup, en éventail, vitesses un peu différentes.
  const plombs = A.plombs ?? 1;
  const B = bonusChance(m);
  // Atouts (jeu/atouts.js) : dernière balle, critique ; rebonds, perce, froid
  const derniere = !B.infini && a.chargeurs[a.choix] === 1;
  const T = modsTir(m, derniere);
  // Lance-grenade : une balle sur `tous`
  a.compte = (a.compte ?? 0) + 1;
  const grenade = Tr.grenade && a.compte % Tr.grenade.tous === 0;
  // Charge : dégâts et taille selon le temps gardé
  const kCharge = o.charge != null ? 1 + (Tr.charge.max - 1) * o.charge * o.charge : 1;
  // Frénésie (Rageur) : plus fort et plus rapide à chaque cran
  const fr = Tr.frenesie ? a.frenesie?.n ?? 0 : 0;
  const kFrenesie = fr ? 1 + Tr.frenesie.degats * fr : 1;
  // Dernière balle (Sang-froid) ; fin de chargeur (Fusil de bord) : elles explosent
  const ultime = !!Tr.derniere && derniere;
  const finChargeur = !!Tr.finChargeur && !B.infini && a.chargeurs[a.choix] <= Tr.finChargeur.n;
  // Salve (Patrouille) : les balles d'une même rafale portent son numéro
  if (Tr.salve && !o.suite) a.salve = nouvelId();
  // Double mise (atout) : une 2e balle de temps en temps
  const dbl = niveauAtout(m, 'double');
  const double = dbl && !o.suite && Math.random() < m.cfg.atouts.liste.double.chance * dbl;
  // Double canon : deux balles côte à côte
  const canons = Tr.jumelle ? [-Tr.jumelle / 2, Tr.jumelle / 2] : [0];
  let angle = vise;
  const dispersion = A.dispersion * (Tr.charge && o.charge >= 1 ? 0.3 : 1); // (accessoires compris, cf. armeEnMain)
  const tirs = [];
  for (const dec of canons) for (let i = 0; i < plombs; i++) tirs.push({ dec, ecart: 0 });
  if (double) for (const t of [...tirs]) tirs.push({ ...t, ecart: 0.12, double: true });
  for (const [it, t] of tirs.entries()) {
    angle = vise + t.ecart + (Math.random() * 2 - 1) * dispersion;
    let v = A.vitesseBalle * (plombs > 1 ? 0.85 + Math.random() * 0.3 : 1);
    const crit = Math.random() < T.crit + (Tr.crit ?? 0) || (t.double && synergie(m, 'quitte')) || ultime;
    let degats = Math.max(1, Math.round(A.degats * B.degats * T.degats * kCharge * kFrenesie * (ultime ? Tr.derniere.fois : 1) * (crit ? m.cfg.atouts.critique : 1)));
    if (synergie(m, 'transperce')) degats = Math.round(degats * 1.5);
    const { props, effet: effet0 } = proprietesBalle(m, a.choix, A, T, { derniere });
    let effet = effet0;
    let gB = genre;
    let gros = o.charge != null ? 1 + (Tr.charge.taille - 1) * o.charge : fr >= 3 ? 1.5 : null;
    if (ultime) {
      props.perce = 99;
      gros = 1.6;
      effet = 'derniere';
    }
    if (finChargeur) {
      props.explose = { rayon: Tr.finChargeur.rayon, part: Tr.finChargeur.part, sprite: 'petiteExplosion' };
      effet = 'explose';
    }
    if (Tr.salve) props.salve = { id: a.salve, n: Tr.rafale.n, fois: Tr.salve.fois };
    // Singularité (Aimant) : le plomb du milieu seulement
    if (Tr.singularite && it === 0) {
      props.singularite = Tr.singularite;
      effet = 'singularite';
    }
    // Ions (Ioniseur) : la balle se relie à la précédente
    if (Tr.ions && a.dernierIon && m.temps - a.dernierIon.t < 0.3) props.lien = a.dernierIon.id;
    let portee = A.portee;
    if (grenade) {
      props.explose = { rayon: Tr.grenade.rayon, part: Tr.grenade.part };
      gB = 'lourd';
      v *= 0.55;
      gros = 1.4;
      portee = Math.min(portee, 260);
    }
    const nx = -Math.sin(vise);
    const ny = Math.cos(vise);
    const id = nouvelId();
    m.balles.push({ id, x: b.x + nx * t.dec, y: b.y + ny * t.dec, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, vitesse: v, portee, parcouru: 0, degats, base0: degats, angle, teinte: A.balle ?? null, tireur: m.P?.id, crit: crit || T.degats > 1, touches: [], genre: gB, effet: grenade ? 'explose' : effet, gros, compte: true, ...props }); // (teinte : plasma, mousse… ; genre : rendu/tirs.js ; compte : pour la précision, jeu/bilan.js)
    compter(m, 'tirs');
    if (Tr.ions) a.dernierIon = { id, t: m.temps };
  }
  // Rafale : les autres balles suivent (une seule rafale par appui)
  if (Tr.rafale && !o.suite) a.rafale = { reste: Tr.rafale.n - 1, t: Tr.rafale.ecart };
  // Chauffe : plus on tire, plus elle crache
  a.froid = 0;
  if (Tr.chauffe) {
    a.chauffe = Math.min(1, a.chauffe + (A.cadence * 1.5) / Tr.chauffe.temps);
    // (chaude : le canon fume et rougeoie)
    if (a.chauffe > 0.6) particule(m, { x: b.x, y: b.y, vx: (Math.random() - 0.5) * 15, vy: -25 - Math.random() * 20, vie: 0.4, couleur: Math.random() < a.chauffe - 0.5 ? '#ff6b3a' : '#8a7f8f', frein: 2 });
  }
  const kChauffe = (Tr.chauffe ? Tr.chauffe.depart + (1 - Tr.chauffe.depart) * a.chauffe : 1) * (fr ? 1 - Tr.frenesie.cadence * fr : 1);
  // Recyclage (atout), tambour (trait) : le tir ne coûte rien
  const rec = niveauAtout(m, 'recyclage');
  const gratuit = Math.random() < (Tr.economie ?? 0) || (rec && Math.random() < m.cfg.atouts.liste.recyclage.chance * rec + (synergie(m, 'puits') ? 0.25 : 0));
  angle = vise;
  if (!B.infini && !gratuit) a.chargeurs[a.choix]--;
  if (gratuit) for (let i = 0; i < 4; i++) particule(m, { x: b.x, y: b.y, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 30, vie: 0.35, couleur: i % 2 ? '#7dff8a' : '#ffffff', frein: 3 });
  if (!o.suite) {
    a.attente = A.cadence * B.cadence * kChauffe + (Tr.rafale ? Tr.rafale.ecart * (Tr.rafale.n - 1) : 0);
    a.attenteMaintenu = A.maintenu * B.cadence * kChauffe + (Tr.rafale ? Tr.rafale.ecart * (Tr.rafale.n - 1) : 0);
  }
  a.recul = A.recul;
  a.etat = 'tir';
  a.tEtat = 0;
  m.secousse = Math.max(m.secousse, A.secousse);
  // La caméra recule dans l'axe du tir (plus fort pour les grosses armes)
  const kick = Math.min(6, 1.2 + A.secousse * 0.8 + (plombs > 1 ? 1.5 : 0));
  m.coup.x -= Math.cos(angle) * kick;
  m.coup.y -= Math.sin(angle) * kick;
  m.evenements.push({ type: 'tir', son: A.son });
  m.eclairs.push({ x: b.x, y: b.y, angle, t: 0, genre, variante: Math.floor(Math.random() * 3) }); // (variante : l'éclair change d'un tir à l'autre)
  // Fumée à la bouche (pompe, lourd, silencieux), anneau de souffle (lourd)
  if (genre === 'plomb' || genre === 'lourd' || genre === 'sourd') impact(m, 'fumee', b.x + Math.cos(angle) * 4, b.y + Math.sin(angle) * 4, angle, { gros: genre !== 'sourd' });
  if (genre === 'lourd') impact(m, 'souffle', b.x + Math.cos(angle) * 3, b.y + Math.sin(angle) * 3, angle);
  for (let i = 0; i < 3; i++) {
    const a2 = angle + (Math.random() - 0.5) * 0.9;
    const v = 60 + Math.random() * 60;
    particule(m, { x: b.x, y: b.y, vx: Math.cos(a2) * v, vy: Math.sin(a2) * v, vie: 0.08 + Math.random() * 0.06, couleur: A.balle ? (Math.random() < 0.5 ? A.balle.eclat : A.balle.couleur) : Math.random() < 0.5 ? '#fff3b0' : '#ffb347', frein: 10 });
  }
  // Douille éjectée vers le haut et vers l'arrière de l'arme
  const cote = a.retourne ? -1 : 1;
  const ej = angle - (cote * Math.PI) / 2;
  const h = j.y - a.pivot.y;
  // (fusil à pompe : une cartouche rouge, plus lourde, éjectée plus loin)
  const pompe = genre === 'plomb';
  if (A.douille !== false) douille(m, a.pivot.x, j.y + 1, h, Math.cos(ej) * (pompe ? 45 : 35) - Math.cos(angle) * 25, Math.random() * 16 - 4, (pompe ? 110 : 90) + Math.random() * 50, pompe ? 'cartouche' : undefined);
  // Surchauffe du Bruleur : l'onde de feu part du héros
  if (Tr.novaFeu && a.chargeurs[a.choix] === 0) novaFeu(m, j.x, j.y - 9, Tr.novaFeu, Math.max(1, Math.round(A.degats * B.degats * Tr.novaFeu.part)));
  // Dernière balle prête (Sang-froid) : un éclat d'or le dit
  if (Tr.derniere && a.chargeurs[a.choix] === 1) {
    for (let i = 0; i < 8; i++) particule(m, { x: b.x, y: b.y, vx: Math.cos((i / 8) * 6.28) * 40, vy: Math.sin((i / 8) * 6.28) * 40, vie: 0.22, couleur: i % 2 ? '#ffd23f' : '#ffffff', frein: 5 });
  }
  if (a.chargeurs[a.choix] === 0) lancerRecharge(m, a);
}

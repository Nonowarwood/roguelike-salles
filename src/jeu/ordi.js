// L'ordinateur du bureau bas de la planque (la chambre de rêve : jeu/piece.js,
// jeu/planque.js creerPiece). On s'y assoit (main.js, rendu/ordi.js) : le
// grand écran est un vieil OS vert (rendu/ordi-os.js) où l'on commande à la
// boutique, améliore ses armes à l'atelier, joue à la machine à sous et
// refait sa main chez le croupier ; le ThinkPad montre les chiffres de la
// partie. Le monde continue de tourner pendant ce temps (rien ne menace dans
// la planque) : les rouleaux tournent, les commandes tombent.
//
// Derrière l'écran, les meubles cachés de la chambre (`poste`) : le comptoir
// (son stock), l'établi, la machine, la table du croupier ; on se sert de
// leur logique (jeu/planque.js, machine.js, croupier.js).
//
// Toute action passe par actionOrdi(m, op), chez l'hôte (en ligne,
// l'invité l'envoie : main.js) ; elle rend le son à jouer :
//  - { app: 'assis' } / { app: 'quitter' } : on s'assoit, on se lève ; les
//    commandes passées entre-temps tombent alors du plafond, une à une
//    (on les voit tomber en se levant) ;
//  - { app: 'boutique', i } : commander l'article i ; il arrivera dans un
//    carton qui tombe du plafond devant le bureau (livrer) ;
//  - { app: 'atelier', ref } : l'arme ref monte d'un niveau ;
//  - { app: 'atelier', couteau: true } : le couteau remis à neuf ;
//  - { app: 'machine' } : une mise, les rouleaux tournent (les gains vont
//    sur le compte, le soin arrive en carton) ;
//  - { app: 'cartes', i } : défausser la carte i de la main de l'équipe, le
//    croupier en distribue de nouvelles (posées aussi devant le bureau) ;
//  - { app: 'choix', ref, groupe } : prendre l'une des cartes distribuées.

import { cartonDuCiel } from './carton.js';
import { bloqueEnPiece } from './piece.js';
import { acheter, ameliorer } from './planque.js';
import { jouerMachine } from './machine.js';
import { echanger, cartesEquipe, donneEnCours } from './croupier.js';
import { prendreAtout } from './atouts.js';
import { reparer } from './couteau.js';

// Les meubles derrière l'écran : { boutique, atelier, machine, cartes }
export function postes(m) {
  const P = {};
  for (const M of m.salle?.descr?.meubles ?? []) if (M.poste) P[M.poste] = M;
  return P;
}
// L'ordinateur est-il là (la chambre de la planque) ?
export const ordiIci = (m) => !!m.salle?.descr?.piece && !!postes(m).boutique;

// Les cartes distribuées à choisir (croupier, ou jackpot de la machine)
export function cartesAChoisir(m) {
  const P = postes(m);
  const groupes = [P.cartes?.groupe, P.machine?.groupe].filter((g) => g != null);
  return (m.objets ?? []).filter((o) => o.sorte === 'atout' && groupes.includes(o.groupe));
}

// Une commande : un carton qui tombera du plafond devant le bureau, avec
// `contenu` dedans. Quelqu'un est à l'ordinateur : elle attend qu'il se
// lève (expedier), pour qu'il la voie tomber
export function livrer(m, contenu) {
  const B = postes(m).boutique;
  if (!B) return;
  (B.commandes ??= []).push(contenu.map((o) => ({ t: Math.random() * 3, ...o })));
  if (B.assis == null) expedier(m);
}

// Les commandes en attente tombent, l'une après l'autre (chacune de plus
// haut), chacune à une place libre devant le bureau, loin des autres cartons
function expedier(m) {
  const d = m.salle.descr;
  const B = postes(m).boutique;
  if (!B?.commandes?.length) return;
  const cartons = (d.meubles ?? []).filter((K) => K.sorte === 'carton' && K.etat !== 'casse');
  B.commandes.forEach((contenu, k) => {
    let meilleure = null;
    for (let n = 0; n < 24; n++) {
      const x = B.x + (Math.random() - 0.5) * 120;
      const y = B.bloc[3] + 26 + Math.random() * 46;
      if ([[0, 0], [-10, 0], [10, 0], [0, -6], [0, 6]].some(([a, b]) => bloqueEnPiece(x + a, y + b))) continue;
      const loin = Math.min(99, ...cartons.map((K) => Math.hypot(K.x - x, K.y - y)), Math.hypot(m.joueur.x - x, m.joueur.y - y) + 10);
      if (!meilleure || loin > meilleure[2]) meilleure = [x, y, loin];
    }
    const [x, y] = meilleure ?? [B.x, B.bloc[3] + 40];
    const K = cartonDuCiel(m.cfg, x, y, contenu, { chute: m.cfg.ordi.chute[0] + k * m.cfg.ordi.chute[1] });
    // (les commandes : un carton brun ordinaire, pas un carton à récompense)
    K.couverture = true;
    (d.meubles ??= []).push(K);
    cartons.push(K);
  });
  B.commandes = [];
}

export function actionOrdi(m, op) {
  if (!ordiIci(m) || !op) return null;
  const P = postes(m);
  if (op.app === 'assis') {
    P.boutique.assis = m.temps;
    return null;
  }
  if (op.app === 'quitter') {
    P.boutique.assis = null;
    expedier(m);
    return null;
  }
  if (op.app === 'boutique') {
    const M = P.boutique;
    const art = M.articles[op.i];
    if (!art) return null;
    M.i = op.i;
    // (l'article payé : au lieu de tomber devant le comptoir, il part en carton)
    const avant = m.salle.descr.objets.length;
    const son = acheter(m, M);
    if (son === 'achat') {
      const o = m.salle.descr.objets.splice(avant, 1)[0];
      m.objets = m.salle.descr.objets;
      if (o) livrer(m, [{ sorte: o.sorte, ref: o.ref }]);
    }
    return son;
  }
  if (op.app === 'atelier') {
    const M = P.atelier;
    if (op.couteau) {
      const C = m.P?.couteau;
      if (!C || C.usure >= m.cfg.couteau.usure.max) return null;
      reparer(m, C, M);
      return null; // (son achat ou refus : dans les événements)
    }
    return ameliorer(m, M, op.ref);
  }
  if (op.app === 'machine') {
    const M = P.machine;
    M.virement = true;
    if (cartesAChoisir(m).length) return 'vide'; // (d'abord prendre une carte)
    return jouerMachine(m, M);
  }
  if (op.app === 'cartes') {
    const M = P.cartes;
    if (donneEnCours(m, M) || cartesAChoisir(m).length) return 'vide';
    const n = cartesEquipe(m).length;
    M.i = n ? Math.max(0, Math.min(n - 1, op.i ?? 0)) : 0;
    return echanger(m, M);
  }
  if (op.app === 'choix') {
    const o = cartesAChoisir(m).find((c) => c.ref === op.ref && c.groupe === op.groupe);
    return o ? prendreAtout(m, o) : null;
  }
  return null;
}

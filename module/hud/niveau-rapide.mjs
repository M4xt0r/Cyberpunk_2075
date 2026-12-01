/**
 * Niveau rapide : sur une fiche d'acteur, un clic sur le badge « Niv. X » d'une arme ou d'un implant
 * ouvre un petit menu pour choisir le niveau 1, 2 ou 3 (propriétaire de l'acteur seulement).
 */
import { NIVEAUX } from "../config.mjs";

let menu = null;

function fermer() {
  menu?.remove();
  menu = null;
  document.removeEventListener("pointerdown", surDehors, true);
}

function surDehors(ev) {
  if ( menu && !menu.contains(ev.target) ) fermer();
}

/** L'item derrière un badge de niveau, s'il a des niveaux et que l'utilisateur peut le modifier. */
function itemDuBadge(badge) {
  const ligne = badge.closest("[data-item-id]");
  const fenetre = badge.closest(".application, .app");
  if ( !ligne || !fenetre ) return null;
  const app = foundry.applications.instances?.get(fenetre.id) ?? ui.windows?.[fenetre.dataset.appid];
  const acteur = app?.document ?? app?.actor;
  if ( !(acteur instanceof Actor) ) return null;
  const item = acteur.items.get(ligne.dataset.itemId);
  if ( !item?.isOwner || !item.system?.aNiveaux ) return null;
  return item;
}

function ouvrir(badge, item) {
  fermer();
  menu = document.createElement("div");
  menu.className = "cp2075 cp-niv-menu";
  for ( const n of [1, 2, 3] ) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `cp-badge-niv cp-c-${NIVEAUX[n].couleur}${n === item.system.niveauEffectif ? " cp-niv-actuel" : ""}`;
    b.textContent = NIVEAUX[n].label;
    b.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      fermer();
      if ( n !== item.system.niveauEffectif ) await item.update({ "system.niveau": n });
    });
    menu.append(b);
  }
  document.body.append(menu);
  const r = badge.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(r.bottom + 4)}px`;
  setTimeout(() => document.addEventListener("pointerdown", surDehors, true), 0);
}

export function brancherNiveauRapide() {
  document.addEventListener("click", ev => {
    const badge = ev.target.closest?.(".cp-badge-niv");
    if ( !badge || badge.closest(".cp-niv-menu") ) return;
    const item = itemDuBadge(badge);
    if ( !item ) return;
    ev.preventDefault();
    ev.stopPropagation();
    ouvrir(badge, item);
  }, true);
  // Signale les badges cliquables au survol
  document.addEventListener("pointerover", ev => {
    const badge = ev.target.closest?.(".cp-badge-niv");
    if ( !badge || badge.dataset.cpNivTeste ) return;
    badge.dataset.cpNivTeste = "1";
    if ( itemDuBadge(badge) ) { badge.classList.add("cp-niv-cliquable"); badge.title = "Changer le niveau"; }
  });
  document.addEventListener("keydown", ev => { if ( ev.key === "Escape" ) fermer(); });
}

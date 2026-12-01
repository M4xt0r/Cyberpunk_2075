/**
 * Caméras de surveillance : des tokens qui voient à 60° dans leur direction.
 * Le MJ les gère depuis le panneau « Caméras » : passer de l'une à l'autre, allumer / éteindre,
 * donner ou retirer la vue d'une caméra à un joueur (permission Observateur sur la caméra).
 * Un joueur qui reçoit l'accès voit par la caméra quand il ne contrôle aucun token.
 */
import { CHEMIN } from "../config.mjs";

const { ApplicationV2 } = foundry.applications.api;
const IMG_ON = `${CHEMIN}/assets/tokens/objets/camera_surveillance.webm`;
const IMG_OFF = `${CHEMIN}/assets/tokens/objets/camera_off.webp`;
const OBS = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
const AUCUN = CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE;

export const estCamera = doc => !!(doc?.flags?.cyberpunk2075?.camera || doc?.actor?.flags?.cyberpunk2075?.camera);
const allumee = doc => doc.flags?.cyberpunk2075?.allumee !== false;
const camerasDeLaScene = () => (canvas?.scene?.tokens.filter(estCamera) ?? []).sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
const joueurs = () => game.users.filter(u => !u.isGM);
const aAcces = (doc, user) => (doc.actor?.ownership?.[user.id] ?? 0) >= OBS;
const echapper = t => foundry.utils.escapeHTML?.(t) ?? String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);

/** Change les droits d'un joueur sur la caméra (dans le delta du token, ou l'acteur s'il est lié). */
async function definirAcces(doc, userId, niveau) {
  if ( doc.actorLink ) return doc.actor?.update({ [`ownership.${userId}`]: niveau });
  const actuel = foundry.utils.deepClone(doc.delta?.ownership ?? doc.actor?.ownership ?? { default: AUCUN });
  actuel[userId] = niveau;
  return doc.update({ "delta.ownership": actuel });
}

async function basculerCamera(doc) {
  const v = !allumee(doc);
  await doc.update({ "flags.cyberpunk2075.allumee": v, "texture.src": v ? IMG_ON : IMG_OFF, "sight.enabled": v });
}

/* -------------------------------------------- */
/*  Panneau du MJ                               */
/* -------------------------------------------- */

export class PanneauCameras extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cp-cameras",
    classes: ["cp2075", "cp-cameras"],
    window: { title: "Caméras", icon: "fa-solid fa-video", resizable: false },
    position: { width: 340, height: "auto" },
    actions: {
      precedente: PanneauCameras.#precedente,
      suivante: PanneauCameras.#suivante,
      voir: PanneauCameras.#voir,
      basculer: PanneauCameras.#basculer,
      ajouter: PanneauCameras.#ajouter,
      retirer: PanneauCameras.#retirer
    }
  };

  _index = 0;

  get camera() {
    const liste = camerasDeLaScene();
    if ( !liste.length ) return null;
    this._index = ((this._index % liste.length) + liste.length) % liste.length;
    return liste[this._index];
  }

  async _renderHTML() {
    const liste = camerasDeLaScene();
    const c = this.camera;
    if ( !c ) {
      return `<div class="cp-cam-vide">Aucune caméra sur cette scène.<br><span class="cp-doux">Glisse « Caméra de surveillance » depuis le compendium Ennemis (dossier Drones), puis fais-la pivoter dans la direction voulue.</span></div>`;
    }
    const on = allumee(c);
    const avec = joueurs().filter(u => aAcces(c, u));
    const sans = joueurs().filter(u => !aAcces(c, u));
    return `
      <div class="cp-cam-nav">
        <button type="button" class="cp-cam-fleche" data-action="precedente" aria-label="Caméra précédente" ${liste.length < 2 ? "disabled" : ""}>◀</button>
        <div class="cp-cam-carte ${on ? "" : "cp-cam-eteinte"}">
          <img src="${IMG_OFF}" alt="">
          <span class="cp-cam-nom">${echapper(c.name)}</span>
          <span class="cp-cam-etat">${on ? "● En ligne" : "○ Éteinte"} · ${this._index + 1}/${liste.length}</span>
        </div>
        <button type="button" class="cp-cam-fleche" data-action="suivante" aria-label="Caméra suivante" ${liste.length < 2 ? "disabled" : ""}>▶</button>
      </div>
      <div class="cp-cam-boutons">
        <button type="button" data-action="voir" title="Centrer la vue sur la caméra et voir par elle">👁 Voir</button>
        <button type="button" data-action="basculer">${on ? "⏻ Éteindre" : "⏻ Allumer"}</button>
      </div>
      <div class="cp-cam-titre">Joueurs qui voient par cette caméra</div>
      <div class="cp-cam-joueurs">
        ${avec.map(u => `<span class="cp-cam-joueur" style="--couleur:${u.color?.css ?? u.color}">${echapper(u.name)}<button type="button" data-action="retirer" data-user="${u.id}" aria-label="Retirer ${echapper(u.name)}">×</button></span>`).join("") || `<span class="cp-doux cp-petit">Aucun pour l'instant.</span>`}
      </div>
      ${sans.length ? `<div class="cp-cam-ajout">
        <select data-choix-joueur aria-label="Joueur">${sans.map(u => `<option value="${u.id}">${echapper(u.name)}</option>`).join("")}</select>
        <button type="button" data-action="ajouter">+ Ajouter un joueur</button>
      </div>` : ""}`;
  }

  _replaceHTML(html, content) {
    content.innerHTML = html;
  }

  static #precedente() { this._index--; this.render(); }
  static #suivante() { this._index++; this.render(); }

  static #voir() {
    const c = this.camera;
    if ( !c?.object ) return;
    c.object.control({ releaseOthers: true });
    canvas.animatePan({ x: c.object.center.x, y: c.object.center.y });
  }

  static async #basculer() {
    const c = this.camera;
    if ( c ) await basculerCamera(c);
  }

  static async #ajouter() {
    const c = this.camera;
    const id = this.element.querySelector("[data-choix-joueur]")?.value;
    if ( c && id ) await definirAcces(c, id, OBS);
  }

  static async #retirer(event, cible) {
    const c = this.camera;
    if ( c ) await definirAcces(c, cible.dataset.user, AUCUN);
  }
}

let panneau = null;
export function ouvrirPanneauCameras() {
  if ( !game.user.isGM ) return;
  panneau ??= new PanneauCameras();
  panneau.render({ force: true });
}
const rafraichirPanneau = () => { if ( panneau?.rendered ) panneau.render(); };

/** Bouton « Caméras » dans la boîte du MJ (en haut à gauche). */
export function ajouterBoutonCameras() {
  if ( !game.user.isGM || document.getElementById("cp-bouton-cameras") ) return;
  const boite = document.getElementById("cp-mj-combat");
  if ( !boite ) return;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "cp-bouton-cameras";
  b.innerHTML = `<span aria-hidden="true">📷</span> Caméras`;
  b.title = "Caméras de surveillance : allumer, éteindre, donner la vue aux joueurs";
  b.addEventListener("click", ouvrirPanneauCameras);
  boite.append(b);
}

/* -------------------------------------------- */
/*  Crochets                                    */
/* -------------------------------------------- */

export function brancherCameras() {
  // Nouvelle caméra posée : numérotée et marquée
  Hooks.on("preCreateToken", (doc, donnees) => {
    if ( !doc.actor?.flags?.cyberpunk2075?.camera ) return;
    const n = (doc.parent?.tokens.filter(estCamera).length ?? 0) + 1;
    doc.updateSource({ name: `Caméra ${n}`, "flags.cyberpunk2075.camera": true, "flags.cyberpunk2075.allumee": true });
  });
  for ( const h of ["createToken", "deleteToken", "updateToken"] ) Hooks.on(h, doc => { if ( estCamera(doc) ) rafraichirPanneau(); });
  Hooks.on("canvasReady", rafraichirPanneau);
  Hooks.on("userConnected", rafraichirPanneau);

  // Joueur : accès donné → on lâche ses tokens et on regarde par la caméra
  Hooks.on("updateToken", (doc, changes) => {
    if ( game.user.isGM || !estCamera(doc) || !foundry.utils.hasProperty(changes, "delta.ownership") ) return;
    if ( doc.parent?.id !== canvas?.scene?.id ) return;
    if ( aAcces(doc, game.user) ) {
      canvas.tokens.releaseAll();
      if ( doc.object ) canvas.animatePan({ x: doc.object.center.x, y: doc.object.center.y });
      ui.notifications.info(`Tu vois par ${doc.name}. Clique sur ton personnage pour revenir à ta vue.`);
    } else ui.notifications.info(`Tu n'as plus accès à ${doc.name}.`);
  });
}

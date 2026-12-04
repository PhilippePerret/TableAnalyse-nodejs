import { DGet, DGetAll } from './dom.js'
import { erreur, message } from './lib/Message.js'

// Zoom des éléments d'interface (cf. main.css, --ui-zoom)
export function uiZoom(){
  return Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')) || 1
}

/**
 * Ramène la boite +el+ entièrement dans la fenêtre, à +margin+ px des
 * bords : jamais de débordement à droite, à gauche, en haut ni en bas.
 * Plus haute (ou large) que la fenêtre : taille limitée, contenu défilant.
 */
export function keepInView(el, margin = 8){
  let r = el.getBoundingClientRect()
  if ( !r.width && !r.height ) return // boite fermée
  const z = el.currentCSSZoom || 1
  const W = window.innerWidth, H = window.innerHeight
  // Fenêtre scindée : jamais sous la vue de visualisation
  const T = margin + topInset()
  if ( r.height > H - T - margin ) { el.style.maxHeight = px((H - T - margin) / z) ; el.style.overflowY = 'auto' }
  if ( r.width  > W - 2 * margin ) { el.style.maxWidth  = px((W - 2 * margin) / z) ; el.style.overflowX = 'auto' }
  r = el.getBoundingClientRect()
  let dx = 0, dy = 0
  if ( r.right  > W - margin ) dx = W - margin - r.right
  if ( r.left + dx < margin ) dx = margin - r.left
  if ( r.bottom > H - margin ) dy = H - margin - r.bottom
  if ( r.top + dy < T ) dy = T - r.top
  moveBox(el, dx, dy)
}

/**
 * Déplace la boite +el+ de +dx+, +dy+ (px de la fenêtre)
 */
export function moveBox(el, dx, dy){
  if ( !dx && !dy ) return
  const r = el.getBoundingClientRect(), z = el.currentCSSZoom || 1
  const cs = getComputedStyle(el)
  if ( cs.position == 'fixed' ) {
    // Position ramenée à left/top (sans right, bottom ni transform)
    Object.assign(el.style, {left: px((r.left + dx) / z), top: px((r.top + dy) / z), right: 'auto', bottom: 'auto', transform: 'none'})
  } else {
    el.style.left = px(parseFloat(cs.left) + dx / z)
    el.style.top  = px(parseFloat(cs.top)  + dy / z)
  }
}

/**
 * Hauteur (px de la fenêtre) cachée en haut : bande supérieure de la
 * fenêtre (#titlebar) et, fenêtre scindée, vue de visualisation (#365)
 */
export function topInset(){
  const band = document.getElementById('titlebar')
  const r = band && getComputedStyle(band).display != 'none' ? band.getBoundingClientRect() : null
  return (r && r.height ? Math.max(0, r.bottom) : 0) + splitInset()
}

/**
 * Fenêtre scindée : hauteur (px de la page) cachée en haut par la vue de
 * visualisation et la barre (0 sinon, cf. Split.js)
 */
export function splitInset(){
  return parseFloat(document.documentElement.style.getPropertyValue('--split-inset')) || 0
}

export function px(nombre){
  return `${nombre}px`
}

export function unpx(valeur){
  return Number(valeur.substring(0, valeur.length - 2))
}

/** Message discret (boite des messages, cf. lib/Message.js) **/
export function tooltip(msg){
  message(msg)
}

/**
 * Affichage (ou non) des coordonnées de la souris en bas à gauche de
 * l'écran (menus « Options » et « Marque »). Masquées par défaut.
 */
export function toggleCoordinates(on){
  if ( undefined === on ) on = !document.body.classList.contains('show-coordinates')
  document.body.classList.toggle('show-coordinates', on)
  DGetAll('option[value="toggleCoordinates"]').forEach(option => {
    option.dataset.checked = on ? 'true' : 'false'
  })
}

/** Pour écrire les coordonnées de la souris en bas à gauche de l'écran **/
export function coordonnate(x, y){
  window.__xyfield || (window.__xyfield = DGet('#coordonnates'))
  window.__xyfield.innerHTML = `x: ${x} y: ${y}`
}

export function raise(msg){
  erreur(msg)
  throw new Error(msg)
}

/**
 * Texte de l'utilisateur à insérer comme HTML : « < » ne doit pas être
 * pris pour le début d'une balise
 */
export function escapeLt(str){
  return String(str).replace(/</g, '&lt;')
}

import { DCreate, listen } from './dom.js'
import { onRelease } from './KeyRelease.js'
import { t } from './i18n.js'
/**
 * RangeField
 * ----------
 * Réglage d'une valeur numérique : « <curseur> < [valeur] > » (#349),
 * curseur horizontal (réglage rapide), champ de la valeur précise (sans
 * flèches) entre deux petits boutons (± un pas), synchronisés. La valeur
 * du champ peut sortir des bornes du curseur (le curseur reste alors en
 * butée).
 *
 *    const f = new RangeField({min, max, step, value, onInput})
 *    container.append(...f.elements)
 *    f.value = 12
 *
 * onInput(valeur) : à chaque changement (curseur ou champ).
 * slider: false : sans curseur, « < [valeur] > » seul (charte des
 * panneaux, #390). « < » et « > » collés au champ (span.range-stepper) ;
 * souris tenue sur l'un d'eux : la valeur défile (cf. holdRepeat).
 */
// Valeur d'un champ, virgule décimale acceptée
const parseNum = (s) => Number(String(s).replace(',', '.'))
// Nombre de pas à partir duquel une valeur a un curseur
export const SLIDER_MIN_STEPS = 50

export class RangeField {

  constructor({min, max, step = 1, value, onInput, slider, comma = false}){
    // (+comma+ : valeur affichée avec le séparateur décimal de la langue,
    // p.e. « 29,7 », #474)
    this.comma = comma
    // Curseur seulement pour les grandes plages de valeurs (charte des
    // panneaux, #390), sauf choix explicite
    this.withSlider = undefined === slider ? (max - min) / step >= SLIDER_MIN_STEPS : slider
    this.range = DCreate('INPUT', {type: 'range', min: String(min), max: String(max), step: String(step), value: String(value)})
    // (champ texte : pas de flèches, « < » et « > » autour, #349)
    this.field = DCreate('INPUT', {type: 'text', inputmode: 'decimal', class: 'range-value', value: String(value)})
    listen(this.range, 'input', () => {
      this.field.value = this.range.value
      onInput && onInput(Number(this.range.value))
    })
    listen(this.field, 'input', () => {
      const v = parseNum(this.field.value)
      if ( '' === this.field.value || isNaN(v) ) return
      this.range.value = String(v) ; repaintRange(this.range)
      onInput && onInput(v)
    })
    // Entrée : la valeur est prise sans fermer la boite
    listen(this.field, 'keydown', (e) => e.key == 'Enter' && onRelease(e, () => this.field.blur()))
    // Boutons « < » et « > » : ± un pas, dans les bornes du curseur (sauf
    // valeur déjà au-delà, dans ce sens)
    const btn = (text, d) => {
      const b = DCreate('BUTTON', {type: 'button', class: 'range-step', text})
      holdRepeat(b, () => {
        const cur = parseNum(this.field.value) || 0
        let v = Math.round((Math.round(cur / step) * step + d * step) * 1000) / 1000
        if ( d < 0 && cur >= min ) v = Math.max(min, v)
        if ( d > 0 && cur <= max ) v = Math.min(max, v)
        if ( v == cur ) return
        this.value = v
        onInput && onInput(v)
      })
      return b
    }
    this.minus = btn('<', -1)
    this.plus  = btn('>', +1)
  }

  get stepper(){ return this._stepper || (this._stepper = DCreate('SPAN', {class: 'range-stepper', inner: [this.minus, this.field, this.plus]})) }
  get elements(){ return this.withSlider ? [this.range, this.stepper] : [this.stepper] }

  get value(){ return parseNum(this.field.value) }
  set value(v){
    this.range.value = String(v)
    this.field.value = this.comma ? String(v).replace('.', t('ui.decimal_separator')) : String(v)
    repaintRange(this.range)
  }
}

/**
 * Bouton discret « → préfs » d'une boite d'édition : un seul par boite,
 * qui fait de tous ses réglages les valeurs des préférences et les
 * applique (+onClick+)
 */
export function toPrefsButton(onClick){
  const btn = DCreate('BUTTON', {class: 'to-prefs', text: t('ui.buttons.to_prefs'), title: t('ui.buttons.to_prefs_title')})
  listen(btn, 'click', (e) => { e.stopPropagation() ; btn.blur() ; onClick() })
  return btn
}

/**
 * Bouton +btn+ qui répète +action+ tant que la souris reste appuyée
 * dessus (« < » et « > » des valeurs numériques) : une fois à l'appui,
 * puis en continu après un court délai. Clavier (Espace, Entrée) : une
 * fois.
 */
/**
 * Curseur +range+ redessiné après un changement de valeur par le
 * programme (« < », « > ») : sous un zoom, le pouce peut sinon rester à
 * son ancienne place à l'écran (#459)
 */
export function repaintRange(range){
  if ( !range || !range.isConnected ) return
  range.style.opacity = '0.999'
  requestAnimationFrame(() => range.style.removeProperty('opacity'))
}

export function holdRepeat(btn, action){
  let delay = null, timer = null
  const stop = () => { clearTimeout(delay) ; clearInterval(timer) ; delay = timer = null }
  listen(btn, 'pointerdown', (e) => {
    if ( e.button !== 0 ) return
    e.preventDefault() ; e.stopPropagation()
    stop()
    action()
    delay = setTimeout(() => { timer = setInterval(action, 60) }, 400)
    const up = () => { stop() ; window.removeEventListener('pointerup', up, true) ; window.removeEventListener('pointercancel', up, true) }
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
  })
  listen(btn, 'pointerleave', stop)
  listen(btn, 'click', (e) => {
    e.preventDefault() ; e.stopPropagation()
    // (clic souris : déjà fait à l'appui ; clavier : detail 0)
    e.detail === 0 && action()
  })
}

/**
 * MultiField
 * ----------
 * Plusieurs valeurs sur une ligne (p.e. marges : haut, droite, bas,
 * gauche), charte des panneaux (#390) : nom de chaque valeur au-dessus
 * de son champ, UN « < » au début et UN « > » à la fin, qui agissent sur
 * le champ qui a (ou a eu en dernier) le focus — le premier au départ.
 *
 *    const f = new MultiField({names, values, min, max, step, onInput})
 *    container.append(f.obj)
 *    f.values = [10, 10, 10, 10]
 *
 * onInput(valeurs) : à chaque changement.
 */
export class MultiField {

  constructor({names, values, min = 0, max = 1000, step = 1, onInput, width = '2.6em', steppers = true}){
    this.min = min ; this.max = max ; this.step = step ; this.onInput = onInput
    this.fields = names.map((name, i) => {
      const field = DCreate('INPUT', {type: 'text', inputmode: 'decimal', class: 'range-value', value: String(values[i]), style: `width:${width}`})
      // (champ actif : celui qui a, ou a eu en dernier, le focus ou le clic)
      ;['focus', 'pointerdown'].forEach(ev => listen(field, ev, () => this.current = i))
      listen(field, 'input', () => { const v = Number(String(field.value).replace(',', '.')) ; '' !== field.value && !isNaN(v) && this.changed() })
      listen(field, 'keydown', (e) => e.key == 'Enter' && onRelease(e, () => field.blur()))
      return field
    })
    this.labels = names.map(name => DCreate('SPAN', {class: 'multi-name', text: name}))
    this.current = 0
    const btn = (text, d) => {
      const b = DCreate('BUTTON', {type: 'button', class: 'range-step', text})
      holdRepeat(b, () => this.stepBy(d))
      return b
    }
    this.minus = btn('<', -1)
    this.plus  = btn('>', +1)
    // (+steppers+ false : sans « < » ni « > », p.e. marges des
    // préférences, #440)
    this.obj = DCreate('SPAN', {class: 'multi-field', inner: [
        ...(steppers ? [this.minus] : [])
      , ...this.fields.map((f, i) => DCreate('SPAN', {class: 'multi-value', inner: [this.labels[i], f]}))
      , ...(steppers ? [this.plus] : [])
    ]})
  }

  // Valeur du champ courant changée de +d+ pas (dans les bornes)
  stepBy(d){
    const field = this.fields[this.current]
    const cur = Number(String(field.value).replace(',', '.')) || 0
    const v = Math.max(this.min, Math.min(this.max, Math.round((cur + d * this.step) * 1000) / 1000))
    if ( v == cur ) return
    field.value = String(v)
    this.changed()
  }

  changed(){ this.onInput && this.onInput(this.values) }

  get values(){ return this.fields.map(f => Number(String(f.value).replace(',', '.')) || 0) }
  set values(vs){ this.fields.forEach((f, i) => f.value = String(vs[i])) }
  // Noms des valeurs (p.e. gauche/droite → intérieure/extérieure)
  set names(ns){ this.labels.forEach((l, i) => l.textContent = ns[i]) }
}

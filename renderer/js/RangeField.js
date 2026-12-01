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
 */
export class RangeField {

  constructor({min, max, step = 1, value, onInput}){
    this.range = DCreate('INPUT', {type: 'range', min: String(min), max: String(max), step: String(step), value: String(value)})
    // (champ texte : pas de flèches, « < » et « > » autour, #349)
    this.field = DCreate('INPUT', {type: 'text', inputmode: 'decimal', class: 'range-value', value: String(value)})
    listen(this.range, 'input', () => {
      this.field.value = this.range.value
      onInput && onInput(Number(this.range.value))
    })
    listen(this.field, 'input', () => {
      const v = Number(this.field.value)
      if ( '' === this.field.value || isNaN(v) ) return
      this.range.value = String(v)
      onInput && onInput(v)
    })
    // Entrée : la valeur est prise sans fermer la boite
    listen(this.field, 'keydown', (e) => e.key == 'Enter' && onRelease(e, () => this.field.blur()))
    // Boutons « < » et « > » : ± un pas, dans les bornes du curseur (sauf
    // valeur déjà au-delà, dans ce sens)
    const btn = (text, d) => {
      const b = DCreate('BUTTON', {type: 'button', class: 'range-step', text})
      listen(b, 'click', (e) => {
        e.preventDefault() ; e.stopPropagation()
        const cur = Number(this.field.value) || 0
        let v = Math.round((Math.round(cur / step) * step + d * step) * 1000) / 1000
        if ( d < 0 && cur >= min ) v = Math.max(min, v)
        if ( d > 0 && cur <= max ) v = Math.min(max, v)
        this.value = v
        onInput && onInput(v)
      })
      return b
    }
    this.minus = btn('<', -1)
    this.plus  = btn('>', +1)
  }

  get elements(){ return [this.range, this.minus, this.field, this.plus] }

  get value(){ return Number(this.field.value) }
  set value(v){
    this.range.value = String(v)
    this.field.value = String(v)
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

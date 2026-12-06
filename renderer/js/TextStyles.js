import { DCreate, listen } from './dom.js'
import { invoke } from './api.js'
import { t } from './i18n.js'
import { addPanelHead } from './Panneau.js'
/**
 * TextStyles
 * ----------
 * Feuille de styles des textes longs, propre à l'analyse (#397) : code
 * CSS (fichier styles.css de l'analyse), édité dans le panneau « Styles
 * des textes » (menu « Marques », bouton « Styles… » du panneau
 * « Aspect » d'un texte long). Portée : le contenu des textes longs
 * (@scope) ; « {.citation}Paragraphe », « {.rouge}#texte# » (cf.
 * longMarkup, AMark.js).
 */
const SCOPE = 'div.amark.txt.long span.content'

export const TextStyles = {

  css: '',

  async load(){
    try { this.css = await invoke('analyse:getTextStyles') || '' } catch(err) { console.error(err) ; this.css = '' }
    this.apply(this.css)
    return this.css
  },

  // Code CSS +css+ appliqué (aperçu ou enregistré)
  apply(css){
    let tag = document.getElementById('analyse-text-styles')
    tag || (tag = DCreate('STYLE', {id: 'analyse-text-styles'}), document.head.appendChild(tag))
    tag.textContent = this.scoped(css)
  },

  // Code CSS limité aux textes longs (exports compris)
  scoped(css = this.css){
    return String(css || '').trim() ? `@scope (${SCOPE}) {\n${css}\n}` : ''
  },

  async save(css){
    this.css = String(css || '')
    await invoke('analyse:saveTextStyles', {css: this.css})
    this.apply(this.css)
  },

  open(){
    this.close()
    const area = DCreate('TEXTAREA', {class: 'text-styles-code', spellcheck: 'false'})
    area.value = this.css
    listen(area, 'input', () => this.apply(area.value))
    // (tabulation : deux espaces, pas de sortie du champ)
    listen(area, 'keydown', (e) => {
      if ( e.key != 'Tab' ) return
      e.preventDefault()
      document.execCommand('insertText', false, '  ')
    })
    const btnCancel = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.renounce'), style: 'float:left;'})
    const btnOk     = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.ok')})
    listen(btnCancel, 'click', () => this.close())
    listen(btnOk, 'click', async () => { await this.save(area.value) ; this.close(true) })
    // Explication et picto d'aide (manuel, ancre « long-texts-css », #404)
    const help = DCreate('BUTTON', {class: 'aide', text: '?', title: t('ui.text_styles.help')})
    listen(help, 'click', (e) => { e.stopPropagation() ; invoke('app:openManual', {anchor: 'long-texts-css'}).catch(err => console.error(err)) })
    const intro = DCreate('DIV', {class: 'text-styles-intro', inner: [DCreate('SPAN', {text: t('ui.text_styles.intro')}), help]})
    const panel = DCreate('DIV', {id: 'text_styles_panel', inner: [DCreate('DIV', {class: 'body', inner: [intro, area]}), DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnOk]})]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: t('ui.text_styles.title'), onClose: () => this.close(), messages: true})
    area.focus()
  },

  // Fermeture ; sans enregistrement (+saved+ faux) : styles enregistrés
  // remis
  close(saved = false){
    if ( !this.panel ) return
    saved || this.apply(this.css)
    this.panel.remove()
    this.panel = null
  }
}

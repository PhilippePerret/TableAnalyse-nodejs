import { DCreate, listen } from './dom.js'
import { t } from './i18n.js'
import { invoke } from './api.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { Credits } from './Credits.js'
/**
 * CreditsPanel
 * ------------
 * Panneau « Crédits » : table « In | (nom) | Valeur | Courriel » (cf.
 * Credits), tout modifiable directement ; « In » : dans la page crédits ; « × » pour supprimer une rubrique ;
 * « + » collé sous la table pour en ajouter une. Logo de l'édition :
 * bouton « Choisir… » (image copiée dans le dossier de l'analyse).
 * Ouvert par « Analyse > Crédits… » et par le bouton « Crédits… » du
 * panneau d'export (section « Pages liminaires »).
 */
// Rubriques classiques avec un exemple de courriel
const MAIL_EXAMPLES = ['publisher', 'layout', 'copyright', 'printer']

class CreditsPanelClass {

  get isOpen(){ return !!this.panel }
  toggle(){ this.isOpen ? this.close() : this.open() }

  async open(){
    this.close()
    await Credits.load()
    const T = k => t(`ui.credits.${k}`)
    this.tbody = DCreate('TBODY')
    const table = DCreate('TABLE', {class: 'vars-table credits-table', inner: [
        DCreate('THEAD', {inner: [DCreate('TR', {inner: [DCreate('TH', {class: 'c-in', text: T('in'), title: T('in_title')}), DCreate('TH', {class: 'c-name'}), DCreate('TH', {text: T('value')}), DCreate('TH', {class: 'c-mail', text: T('email')}), DCreate('TH', {class: 'c-del'})]})]})
      , this.tbody
    ]})
    Credits.list.forEach(c => this.addRow(c))
    const plus = DCreate('BUTTON', {class: 'vars-add', text: '+', title: T('add')})
    listen(plus, 'click', () => { const r = this.addRow({key: null, name: '', value: '', email: '', in: true}) ; r.querySelector('input.vname').focus() })
    const btnClose = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.close'), style: 'float:left;'})
    const btnSave  = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.save')})
    listen(btnClose, 'click', () => this.close())
    listen(btnSave, 'click', () => this.save())
    const panel = DCreate('DIV', {id: 'credits_panel', inner: [
        DCreate('DIV', {class: 'vars-body', inner: [table, DCreate('DIV', {class: 'vars-add-row', inner: [plus]})]})
      , DCreate('DIV', {class: 'buttons', inner: [btnClose, btnSave]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: T('title'), onClose: () => this.close(), messages: true})
    // Colonne des noms : à la largeur de « Première publication »
    const probe = DCreate('SPAN', {class: 'credits-probe', text: t('ui.credits.keys.first_publication')})
    table.appendChild(probe)
    table.querySelector('th.c-name').style.width = `${Math.ceil(probe.getBoundingClientRect().width) + 2}px`
    probe.remove()
    listen(panel, 'click', (e) => e.stopPropagation())
    listen(panel, 'dblclick', (e) => e.stopPropagation())
  }

  addRow({key, name, value, email = '', in: inPage = true}){
    const T = k => t(`ui.credits.${k}`)
    const nameField = DCreate('INPUT', {type: 'text', class: 'cell vname', value: name})
    let valueCell
    if ( key == 'logo' ) {
      const file = DCreate('SPAN', {class: 'credits-logo-name', text: value ? value.split('/').pop() : ''})
      const choose = DCreate('BUTTON', {type: 'button', class: 'credits-logo-choose', text: T('choose')})
      const hidden = DCreate('INPUT', {type: 'hidden', class: 'vvalue', value})
      listen(choose, 'click', async () => {
        const res = await invoke('analyse:chooseLogo')
        if ( !res ) return
        hidden.value = res.rel
        file.textContent = res.original
      })
      valueCell = DCreate('SPAN', {class: 'credits-logo', inner: [choose, file, hidden]})
    } else {
      valueCell = DCreate('INPUT', {type: 'text', class: 'cell vvalue', value, placeholder: key ? t(`ui.credits.examples.${key}`) : ''})
    }
    // Courriel (pas pour le logo) ; « In » : dans la page crédits
    const mailCell = key == 'logo' ? DCreate('INPUT', {type: 'hidden', class: 'vmail', value: ''}) : DCreate('INPUT', {type: 'text', class: 'cell vmail', value: email, placeholder: key && MAIL_EXAMPLES.includes(key) ? t(`ui.credits.examples_email.${key}`) : ''})
    const inBox = DCreate('INPUT', {type: 'checkbox', class: 'vin', title: T('in_title')})
    inBox.checked = inPage !== false
    const del = DCreate('SPAN', {class: 'vars-del', title: T('remove'), text: '×'})
    const row = DCreate('TR', {inner: [
        DCreate('TD', {class: 'c-in', inner: [inBox]})
      , DCreate('TD', {class: 'name', inner: [nameField]})
      , DCreate('TD', {inner: [valueCell]})
      , DCreate('TD', {class: 'c-mail', inner: [mailCell]})
      , DCreate('TD', {class: 'del', inner: [del]})
    ]})
    row.dataset.key = key || ''
    listen(del, 'click', () => row.remove())
    this.tbody.appendChild(row)
    return row
  }

  // Lignes de la table : [{key, name, value, email, in}] (lignes vides
  // ignorées)
  get rows(){
    return [...this.tbody.querySelectorAll('tr')].map(tr => ({
        key:   tr.dataset.key || null
      , name:  tr.querySelector('input.vname').value.trim()
      , value: tr.querySelector('input.vvalue').value
      , email: tr.querySelector('input.vmail').value.trim()
      , in:    tr.querySelector('input.vin').checked
    })).filter(c => c.name || c.value || c.email)
  }

  async save(){
    try {
      await Credits.save(this.rows)
      panelMessage(this.panel, t('messages.credits_saved'))
    } catch(err) { panelMessage(this.panel, err.message || String(err), {error: true}) }
  }

  close(){
    this.panel && this.panel.remove()
    this.panel = null
  }
}

export const CreditsPanel = new CreditsPanelClass()

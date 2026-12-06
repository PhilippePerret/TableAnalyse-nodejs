import { DCreate, listen } from './dom.js'
import { t } from './i18n.js'
import { invoke } from './api.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { Variables } from './Variables.js'
import { AObjet } from './AObjet.js'
import { VARIABLE_TYPES } from './Variables.js'
/**
 * VariablesPanel
 * --------------
 * Panneau « Variables » (#399) : variables personnalisées de l'analyse,
 * en table « Variable | Valeur » modifiable directement ; picto « copier »
 * devant chaque nom ({variable} dans le presse-papier, message dans le
 * panneau) ; « × » pour supprimer ; « + » collé sous la table pour en
 * ajouter. « Enregistrer » : contrôle des noms, fichier variables.yaml.
 * Ouvert par ⌘/Ctrl + Maj + v, « Analyse > Variables… », « Outils >
 * Variable > Variables… ».
 */
const NS = 'http://www.w3.org/2000/svg'

function copyPicto(){
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '15') ; svg.setAttribute('height', '15')
  svg.innerHTML = '<rect x="5" y="5" width="9" height="10" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 11V2.2A1.2 1.2 0 0 1 4.2 1H11" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  return svg
}

class VariablesPanelClass {

  get isOpen(){ return !!this.panel }
  toggle(){ this.isOpen ? this.close() : this.open() }

  open(){
    this.close()
    const T = k => t(`ui.variables_panel.${k}`)
    this.tbody = DCreate('TBODY')
    const table = DCreate('TABLE', {class: 'vars-table', inner: [
        DCreate('THEAD', {inner: [DCreate('TR', {inner: [DCreate('TH', {text: T('name')}), DCreate('TH', {text: T('value')}), DCreate('TH')]})]})
      , this.tbody
    ]})
    Variables.custom.forEach(v => this.addRow(v.name, v.value))
    const plus = DCreate('BUTTON', {class: 'vars-add', text: '+', title: T('add')})
    listen(plus, 'click', () => { const r = this.addRow('', '') ; r.querySelector('input.vname').focus() })
    const btnClose = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.close'), style: 'float:left;'})
    const btnSave  = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.save')})
    listen(btnClose, 'click', () => this.close())
    listen(btnSave, 'click', () => this.save())
    const panel = DCreate('DIV', {id: 'variables_panel', inner: [
        DCreate('DIV', {class: 'vars-body', inner: [table, DCreate('DIV', {class: 'vars-add-row', inner: [plus]})]})
      , DCreate('DIV', {class: 'buttons', inner: [btnClose, btnSave]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: T('title'), onClose: () => this.close(), messages: true})
  }

  addRow(name, value){
    const T = k => t(`ui.variables_panel.${k}`)
    const nameField  = DCreate('INPUT', {type: 'text', class: 'cell vname', value: name, spellcheck: 'false'})
    const valueField = DCreate('INPUT', {type: 'text', class: 'cell vvalue', value: value})
    const copy = DCreate('SPAN', {class: 'vars-copy', title: T('copy'), inner: [copyPicto()]})
    listen(copy, 'click', () => this.copy(nameField.value))
    const del = DCreate('SPAN', {class: 'vars-del', title: T('remove'), text: '×'})
    const row = DCreate('TR', {inner: [
        DCreate('TD', {class: 'name', inner: [DCreate('SPAN', {class: 'vars-name', inner: [copy, nameField]})]})
      , DCreate('TD', {inner: [valueField]})
      , DCreate('TD', {class: 'del', inner: [del]})
    ]})
    listen(del, 'click', () => row.remove())
    this.tbody.appendChild(row)
    return row
  }

  // `{name}` dans le presse-papier, message dans le panneau
  async copy(name){
    const clean = Variables.clean(name)
    if ( !clean ) return panelMessage(this.panel, t('errors.variable_bad_name', {name}), {error: true})
    const text = `{${clean}}`
    await invoke('clipboard:write', {text})
    panelMessage(this.panel, t('messages.variable_copied_short', {text}))
  }

  // Lignes de la table : [{name, value}] (lignes vides ignorées)
  get rows(){
    return [...this.tbody.querySelectorAll('tr')].map(tr => ({
        name:  tr.querySelector('input.vname').value.trim()
      , value: tr.querySelector('input.vvalue').value
    })).filter(v => v.name || v.value)
  }

  async save(){
    const list = this.rows.map(v => ({raw: v.name, name: Variables.clean(v.name), value: v.value}))
    const bad = list.find(v => !v.name)
    if ( bad ) return panelMessage(this.panel, t('errors.variable_bad_name', {name: bad.raw}), {error: true})
    const seen = new Set()
    const motifVars = new Set()
    AObjet.each(ao => VARIABLE_TYPES.includes(ao.type) && ao.data.variable && motifVars.add(ao.data.variable))
    for ( const v of list ) {
      if ( seen.has(v.name) || Variables.isReserved(v.name) || motifVars.has(v.name) ) {
        return panelMessage(this.panel, t('errors.variable_duplicate', {name: v.name}), {error: true})
      }
      seen.add(v.name)
    }
    try {
      await Variables.saveCustom(list.map(({name, value}) => ({name, value})))
      panelMessage(this.panel, t('messages.variables_saved'))
    } catch(err) { panelMessage(this.panel, err.message || String(err), {error: true}) }
  }

  close(){
    this.panel && this.panel.remove()
    this.panel = null
  }
}

export const VariablesPanel = new VariablesPanelClass()

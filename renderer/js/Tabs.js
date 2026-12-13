import { DCreate, listen } from './dom.js'
/**
 * Tabs
 * ----
 * Panneau à onglets : barre des onglets, puis leurs contenus, tous dans
 * la même case (taille du plus grand) : rien ne bouge quand on change
 * d'onglet.
 *
 *    const tabs = new Tabs([{id, name, inner: [éléments], cls}…], {selected})
 *    panel.appendChild(tabs.obj)
 */
export class Tabs {
  constructor(tabs, {selected, onChange, cls = ''} = {}){
    this.onChange = onChange
    this.buttons = tabs.map(tab => {
      const btn = DCreate('BUTTON', {type: 'button', class: 'tab', text: tab.name})
      btn.dataset.tab = tab.id
      listen(btn, 'click', (e) => { e.stopPropagation() ; this.select(tab.id) })
      return btn
    })
    this.panes = tabs.map(tab => {
      const pane = DCreate('DIV', {class: `tab-pane ${tab.cls || ''}`.trim(), inner: tab.inner})
      pane.dataset.tab = tab.id
      return pane
    })
    this.obj = DCreate('DIV', {class: `tabs ${cls}`.trim(), inner: [
        DCreate('DIV', {class: 'tabs-bar', inner: this.buttons})
      , DCreate('DIV', {class: 'tabs-panes', inner: this.panes})
    ]})
    this.select(selected && tabs.some(t => t.id == selected) ? selected : tabs[0].id)
  }

  get selected(){ return this.current }

  select(id){
    this.current = id
    this.buttons.forEach(b => b.classList.toggle('selected', b.dataset.tab == id))
    this.panes.forEach(p => p.classList.toggle('selected', p.dataset.tab == id))
    this.onChange && this.onChange(id)
  }
}

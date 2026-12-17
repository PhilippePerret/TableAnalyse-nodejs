import { DCreate, listen } from './dom.js'

/**
 * Menu en colonnes (#506) : nom de chaque colonne au-dessus du menu,
 * valeurs exactement sous leur nom, dans le champ comme dans la liste.
 *
 * Le vrai <select> (+select+) reste dans le DOM, caché : c'est lui qui
 * porte l'identifiant et la valeur (lecture, enregistrement, « change »).
 *
 *   new ColumnsMenu(select, {heads: ['Majuscules', 'Minuscules'],
 *                            rows: {classic: ['Accord', 'Simple note'], …}})
 *   .obj → élément à placer dans le panneau
 *
 * Largeurs communes : chaque cellule empile (invisibles) toutes les
 * valeurs de sa colonne, si bien que les colonnes ont partout la largeur
 * de leur plus longue valeur.
 */
export class ColumnsMenu {
  constructor(select, {heads, rows}){
    this.select = select
    this.heads  = heads
    this.rows   = rows
    this.keys   = Object.keys(rows)
    select.classList.add('cm-select')
    this.head   = DCreate('SPAN', {class: 'cm-head', inner: heads.map((h, i) => this.cell(i, DCreate('SPAN', {class: 'cm-name', text: h})))})
    this.button = DCreate('BUTTON', {type: 'button', class: 'cm-button'})
    this.list   = DCreate('SPAN', {class: 'cm-list hidden', inner: this.keys.map(k => {
      const r = DCreate('SPAN', {class: 'cm-row', inner: rows[k].map((v, i) => this.cell(i, DCreate('SPAN', {text: v})))})
      r.dataset.value = k
      listen(r, 'mouseenter', () => this.highlight(k))
      listen(r, 'click', ev => { ev.stopPropagation() ; this.choose(k) })
      return r
    })})
    this.obj = DCreate('SPAN', {class: 'cm-menu', inner: [this.head, DCreate('SPAN', {class: 'cm-field', inner: [this.button, this.list]}), select]})
    listen(this.button, 'click', ev => { ev.stopPropagation() ; this.isOpen ? this.close() : this.open() })
    listen(select, 'change', () => this.update())
    listen(select, 'cm-sync', () => this.update())
    this.onOutside = ev => { this.obj.contains(ev.target) || this.close() }
    this.update()
  }

  // Cellule de la colonne +i+ : contenu visible + valeurs de la colonne
  // (invisibles, pour la largeur)
  cell(i, content){
    const sizers = this.keys.map(k => DCreate('SPAN', {class: 'cm-sizer', text: this.rows[k][i]}))
    return DCreate('SPAN', {class: 'cm-cell', inner: [content, ...sizers]})
  }

  update(){
    const vals = this.rows[this.select.value] || this.rows[this.keys[0]]
    this.button.innerHTML = ''
    vals.forEach((v, i) => this.button.appendChild(this.cell(i, DCreate('SPAN', {text: v}))))
  }

  get isOpen(){ return !this.list.classList.contains('hidden') }

  open(){
    // (couleurs de la liste : celles du menu, suivant le thème)
    const cs = getComputedStyle(this.button)
    Object.assign(this.list.style, {backgroundColor: cs.backgroundColor, color: cs.color, borderColor: cs.borderTopColor})
    this.highlight(this.select.value)
    this.list.classList.remove('hidden')
    document.addEventListener('mousedown', this.onOutside, true)
  }

  close(){
    this.list.classList.add('hidden')
    document.removeEventListener('mousedown', this.onOutside, true)
  }

  highlight(k){
    this.list.querySelectorAll('.cm-row').forEach(r => r.classList.toggle('on', r.dataset.value == k))
  }

  choose(k){
    this.close()
    if ( this.select.value == k ) return
    this.select.value = k
    this.select.dispatchEvent(new Event('change'))
  }
}

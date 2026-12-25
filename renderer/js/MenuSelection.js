import { MenusTool } from './MenusTool.js'
import { AObjet } from './AObjet.js'
import { MarksSelector } from './MarksSelector.js'
import { DGet } from './dom.js'
import { on } from './events.js'
import { pref } from './Preferences.js'
/**

  class SelectionTool
  -------------------
  Classe associée au menu « Sélection » (#314)

  POUR AJOUTER UN OUTIL
  ---------------------
    - créer son <option> dans le menu #selection_tool (barre de menus,
      index.html)
    - lui donner une @value adéquate
    - créer la méthode statique SelectionTool::onActivate_<@value>
      pour définir ce que doit faire l'outil.

**/
export class SelectionTool extends MenusTool {

  static init(){
    super.init()
    on('selection:changed', () => this.setMenusState())
    this.setMenusState()
  }

  static get selection(){ return (AObjet.selection || []).filter(ao => ao.obj) }

  // (« Sélectionner même type » : cf. SameTypeTool) ; les autres : une
  // sélection
  static setMenusState(){
    const n = this.selection.length
    const opt = v => DGet(`option[value="${v}"]`, this.menu)
    ;['gotoFirst', 'gotoNext', 'gotoPrevious', 'deselectAll'].forEach(v => opt(v).disabled = n == 0)
  }

  /* --- Gestionnaires d'évènements --- */

  static onActivate_selectAll(){
    MarksSelector.show()
  }

  static onActivate_deselectAll(){
    AObjet.deselectAll()
  }

  /**
   * Marques sélectionnées dans l'ordre de la table (de haut en bas, puis
   * de gauche à droite) ; +this.current+ : rang de celle montrée
   */
  static get ordered(){
    return this.selection.slice().sort((a, b) => a.top - b.top || a.left - b.left)
  }
  static onActivate_gotoFirst(){ this.showAt(0) }
  static onActivate_gotoNext(){ this.showAt(this.currentIndex() + 1) }
  static onActivate_gotoPrevious(){ this.showAt(this.currentIndex() - 1) }
  static currentIndex(){
    const i = this.ordered.indexOf(this.current)
    return i < 0 ? -1 : i
  }
  static showAt(index){
    const list = this.ordered
    if ( !list.length ) return
    const ao = list[Math.max(0, Math.min(index, list.length - 1))]
    this.current = ao
    window.scrollTo({top: Math.max(0, ao.top - 100), left: Math.max(0, ao.left - 100), behavior: 'instant'})
  }

}

/**
 * Sous-menu « Sélection > Sélectionner même type » (#537) : marques du
 * type de la marque sélectionnée (une seule), partout, sur la même ligne
 * (hauteur à moins de deux fois la magnétisation) ou dans la fenêtre
 */
export class SameTypeTool extends MenusTool {

  static get menuId(){ return 'same_type_menu' }

  static init(){
    super.init()
    on('selection:changed', () => this.setMenusState())
    this.setMenusState()
  }

  static setMenusState(){
    const n = SelectionTool.selection.length
    Array.from(this.menu.options).forEach(o => o.value && (o.disabled = n != 1))
  }

  static selectWhere(test){
    const sel = SelectionTool.selection
    if ( sel.length != 1 ) return
    const ref = sel[0]
    const marks = AObjet.items.filter(ao => ao.obj && ao.type == ref.type && test(ao, ref))
    AObjet.deselectAll()
    marks.forEach(ao => AObjet.addToSelection(ao))
  }

  static onActivate_everywhere(){ this.selectWhere(() => true) }
  static onActivate_sameLine(){
    const gap = 2 * (Number(pref('snap_for_adjust_pos')) || 0)
    this.selectWhere((ao, ref) => ao === ref || Math.abs(ao.top - ref.top) <= gap)
  }
  static onActivate_window(){
    this.selectWhere(ao => {
      const r = ao.obj.getBoundingClientRect()
      return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight
    })
  }
}

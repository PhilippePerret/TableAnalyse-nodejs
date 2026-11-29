import { MenusTool } from './MenusTool.js'
import { AObjet } from './AObjet.js'
import { MarksSelector } from './MarksSelector.js'
import { DGet } from './dom.js'
import { on } from './events.js'
/**

  class SelectionTool
  -------------------
  Classe associée au sous-menu « Marque > Sélection » (#314)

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

  // « Sélectionner même type » : une seule marque sélectionnée ; les
  // autres : une sélection
  static setMenusState(){
    const n = this.selection.length
    const opt = v => DGet(`option[value="${v}"]`, this.menu)
    opt('selectSameType').disabled = n != 1
    ;['gotoFirst', 'gotoNext', 'gotoPrevious', 'deselectAll'].forEach(v => opt(v).disabled = n == 0)
  }

  /* --- Gestionnaires d'évènements --- */

  static onActivate_selectAll(){
    MarksSelector.show()
  }

  // Toutes les marques du type de la marque sélectionnée
  static onActivate_selectSameType(){
    const sel = this.selection
    if ( sel.length != 1 ) return
    const type = sel[0].type
    AObjet.deselectAll()
    AObjet.items.filter(ao => ao.obj && ao.type == type).forEach(ao => AObjet.addToSelection(ao))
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

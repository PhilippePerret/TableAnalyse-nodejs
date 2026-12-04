import { DGet } from './dom.js'
import { not } from './lib/common.js'
import { MenusTool } from './MenusTool.js'
import { AObjet } from './AObjet.js'
import { setModified } from './Current.js'
import { on } from './events.js'
/**

  Classe BordersTool
  ------------------

  Pour gérer le menu "Bords" du pied de page, qui permet d'affiner
  les bords des éléments qui en contiennent (les cadres, les seg-
  ments, etc.)

  Consulter la classe MenusTool pour voir comment fonctionne ce
  menu.

**/

export class BordersTool extends MenusTool {

  static init(){
    super.init()
    on('selection:changed', ({selection}) => this.setMenuBordsFor(selection[0]))
  }

  /* --- Gestionnaires d'<option>s --- */

  static onActivate_add(e){
    const action = 'add'
    this.modifyBorder('add')
  }
  static onActivate_remove(e){
    this.modifyBorder('remove')
  }

  /* --- Fonctional Methods --- */

  // Côté retiré (+action+ 'add' : classe no_<côté>_border ajoutée) ou
  // remis (même mécanisme que le panneau « Aspect », cf. AMark#setSide,
  // #376)
  static modifyBorder(action){
    const classe = this.menu.options[this.menu.selectedIndex].dataset.css
    const dir = classe.match(/^no_(\w+)_border$/)[1]
    const selection = AObjet.selection || []
    if ( !selection.length ) return
    selection.forEach(tag => tag.setSide ? tag.setSide(dir, action == 'remove') : tag.obj.classList[action](classe))
    setModified()
    this.setMenuBordsFor(selection[0])
  }

  /**
   * Méthode appelée par les méthodes AObjet@selection pour régler
   * les menus "Bords" en fonction du premier tag sélectionné
   * 
   **/
  static setMenuBordsFor(tag){
    if ( tag ) {
      // (côtés tracés : réglage ou nature de la marque, #376)
      const sides = tag.sides || {}
      ;['left','right','top','bottom'].forEach( dir => {
        const classe = `no_${dir}_border`
        const shown = tag.sides ? sides[dir] : not(tag.obj.classList.contains(classe))
        DGet('option[value="add"][data-css="'+classe+'"]', this.menu).disabled = !shown
        DGet('option[value="remove"][data-css="'+classe+'"]', this.menu).disabled = shown
      })
      this.activate()
    } else {
      this.desactivate()
    }
  }

  /**
  * Appelée par exemple par AObjet quand il n'y a plus de sélection
  */
  static desactivate(){
    this.menu.disabled = true
  }
  static activate(){
    this.menu.disabled = false 
  }


}

import { DGet } from './dom.js'
import { invoke, onMain, isSpectator } from './api.js'
import { t } from './i18n.js'
/**

  MenusBar
  --------
  Menus « Options », « Marque », « Aligner »… de la barre de menus de
  l'application.

  Ils sont décrits par les <select> (invisibles) de #menus_bar_models,
  toujours gérés par leurs classes (MenusTool). Toute modification d'un
  <select> (options activées, libellés…) est envoyée au processus
  principal, qui reconstruit la barre de menus. Un choix dans la barre
  revient ici et active l'<option> correspondante.

*/
// +parent+ : menu dans lequel placer le menu en sous-menu ('edit' :
// menu « Édition » du processus principal)
const MENUS = [
    {id: 'options_tool',    label: 'options'}
  , {id: 'amark_menu',      label: 'mark'}
  , {id: 'lock_type_menu',  label: 'lock_type', parent: 'amark_menu'}
  , {id: 'input_menu',      label: 'input',     parent: 'amark_menu'}
  , {id: 'align_menu',      label: 'align',     parent: 'amark_menu'}
  , {id: 'text_align_menu', label: 'align_text', parent: 'amark_menu'}
  , {id: 'adjust_menu',     label: 'adjust',    parent: 'amark_menu'}
  , {id: 'voice_menu',      label: 'voice',     parent: 'options_tool'}
  , {id: 'selection_tool',  label: 'selection'}
  , {id: 'same_type_menu',  label: 'same_type', parent: 'selection_tool'}
]

class MenusBarClass {

  init(){
    const observer = new MutationObserver(this.update.bind(this))
    MENUS.forEach(m => {
      observer.observe(DGet(`select#${m.id}`), {attributes: true, childList: true, subtree: true, characterData: true})
    })
    onMain('menu:dynamic', this.onChoose.bind(this))
    this.update()
  }

  /**
   * Envoi (différé, pour grouper les modifications) de la description
   * des menus au processus principal
   */
  update(){
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      invoke('menu:setDynamic', {menus: this.describe()}).catch(err => console.error(err))
    }, 50)
  }

  describe(){
    return MENUS.map(m => {
      const select = DGet(`select#${m.id}`)
      const items = []
      Array.from(select.options).forEach((option, index) => {
        if ( index == 0 ) return // titre du menu
        // Emplacement d'un sous-menu (menu de MENUS dont le parent est ce menu)
        if ( option.dataset.submenu ) return items.push({submenu: option.dataset.submenu})
        const label = option.textContent.trim()
        if ( label == '' ) {
          // Option vide sans valeur = séparateur ; avec valeur = menu
          // sans libellé pour le moment (p.e. « Annuler… »)
          if ( option.value == '' ) items.push({type: 'separator'})
          return
        }
        const item = {label, index, enabled: !select.disabled && !option.disabled && !spectatorBlocked(m.id, option.value), accelerator: option.dataset.accelerator}
        // Option à cocher (data-checked) : coche du système
        if ( undefined !== option.dataset.checked ) Object.assign(item, {checkbox: true, checked: option.dataset.checked == 'true'})
        items.push(item)
      })
      return {id: m.id, label: t(`ui.menu.${m.label}`), parent: m.parent, items: cleanSeparators(items)}
    })
  }

  onChoose({id, index}){
    const select = DGet(`select#${id}`)
    if ( spectatorBlocked(id, select.options[index] && select.options[index].value) ) return
    select.selectedIndex = index
    select.dispatchEvent(new Event('change'))
  }
}

/**
 * Participant d'un partage (#512) : menus qui agissent sur l'analyse
 * inactifs (marque, sélection, commande vocale ; dans « Options » : tout
 * sauf l'affichage)
 */
const SPECTATOR_MENUS = ['amark_menu', 'lock_type_menu', 'input_menu', 'align_menu', 'text_align_menu', 'adjust_menu', 'voice_menu', 'selection_tool', 'same_type_menu']
const SPECTATOR_OPTIONS = ['toggleGridV', 'toggleGridH', 'toggleColor', 'toggleHideMeasures', 'toggleCoordinates', 'toggleFormNames', 'help']
export function spectatorBlocked(menuId, value){
  if ( !isSpectator() ) return false
  if ( SPECTATOR_MENUS.includes(menuId) ) return true
  return menuId == 'options_tool' && !SPECTATOR_OPTIONS.includes(value)
}

// Pas de séparateur au début, à la fin ni deux de suite
function cleanSeparators(items){
  const res = []
  items.forEach(item => {
    if ( item.type == 'separator' && (res.length == 0 || res[res.length - 1].type == 'separator') ) return
    res.push(item)
  })
  while ( res.length && res[res.length - 1].type == 'separator' ) res.pop()
  return res
}

export const MenusBar = new MenusBarClass()

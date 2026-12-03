import { DCreate, listen, stopEvent } from './dom.js'
import { not } from './lib/common.js'
import { message } from './lib/Message.js'
import { tooltip } from './handies.js'
import { addPanelHead } from './Panneau.js'
import { t } from './i18n.js'
/**
  
  Class CancelManager
  -------------------
  Gestion des annulations

  Dans un gestionnaire d'évènements keyboard, ajouter :

  case 'z':
    if (cmdKey(e)) { return Cancel.zLast(e) }

  Définir le menu (<option>) qui va afficher l'action annulable
  -------------------------------------------------------------
  Cancel.zMenu = <option>

  Pour enregistrer une opération à annuler :
  ------------------------------------------

  Cancel.z({
      name:"<nom human de l'opération>"
    , method: <methode
    à utiliser pour revenir en arriève>})


*/
export class CancelManager {
  
  constructor(){
    this.items = []
    // Opérations annulées, rétablissables (⌘/Ctrl + Maj + z), la
    // dernière annulée à la fin
    this.redoItems = []
  }

  zLast(e){
    /**
     ** Méthode principale appelée quand on veut annuler la 
     ** dernière opération
     **/
    if ( this.items.length == 0 ) {
      return tooltip(t('messages.nothing_to_cancel'))
    } else {
      this.execCancel(this.items.pop())
    }
    /*
    |  S'il y a un menu d'annulation, on le renseigne
    */
    this.defineZMenu()
    return stopEvent(e)
  }

  zIndex(idx){
    /**
     ** Annule l'annulation d'index +idx+
     **/
    this.execCancel(this.items.splice(idx,1)[0])
  }

  execCancel(data){
    // console.debug("Je dois annuler : ", data)
    // Opérations inverses enregistrées pendant l'annulation (cf. z) :
    // elles rétablissent l'opération annulée
    const captured = []
    this.captured = captured
    try {
      /*
      |  On indique que l'annulation est en cours, pour rediriger
      |  les méthodes qui enregistrent des annulations
      */
      this.ON = true
      /*
      |  On procède à l'annulation
      */
      data.method.call()
    } catch(err) {
      console.error(err)
    } finally {
      /*
      |  On indique que l'annulation n'est plus active
      */
      this.ON = false
      this.captured = null
    }
    // Rétablissement : celui de l'opération (data.redo) ou les
    // opérations inverses relevées, de la dernière à la première (une
    // même propriété reprend ainsi sa valeur d'avant l'annulation)
    const redo = data.redo || (captured.length ? () => captured.slice().reverse().forEach(c => c.method.call()) : null)
    redo && this.redoItems.push({name: data.name, redo, undo: data})
    this.defineZMenu()
  }

  /**
   * Rétablir (⌘/Ctrl + Maj + z) : la dernière opération annulée est
   * refaite et redevient annulable
   */
  unzLast(e){
    const item = this.redoItems.pop()
    if ( !item ) {
      tooltip(t('messages.nothing_to_redo'))
      return e && stopEvent(e)
    }
    this.muted = true
    try { item.redo.call() } catch(err) { console.error(err) } finally { this.muted = false }
    this.items.push(Object.assign(item.undo, {time: new Date()}))
    this.defineZMenu()
    return e && stopEvent(e)
  }

  // @prop La dernière opération annulée (la première rétablie)
  get lastRedoItem(){return this.redoItems[this.redoItems.length - 1]}


  // @prop Le dernier item d'annulation (le premier qui le sera)
  get lastItem(){return this.items[this.items.length - 1]}

  z(data) {
    /**
     ** Enregistrer l'opération annulable définie par +data+
     **/
    if ( this.muted ) return
    if ( this.ON ) {
      this.unz(data)
    } else {    
      Object.assign(data, {time: new Date()})
      this.items.push(data)
      // Nouvelle opération : plus rien à rétablir
      this.redoItems = []
      // console.debug("Annulation enregistrée : ", data)
      this.defineZMenu()
    }
  }
  /**
   * Déplacement d'une ou plusieurs marques (#351) : +fn+ déplace les
   * objets +aos+ ; une seule annulation les remet tous à leur place
   */
  move(aos, fn){
    if ( this.ON || this.muted ) return fn()
    const snap = aos.filter(ao => ao && ao.data).map(ao => ({ao, left: ao.left, top: ao.top, width: ao.data.width, height: ao.data.height}))
    this.muted = true
    try { fn() } finally { this.muted = false }
    const moved = snap.filter(s => ['left', 'top'].some(k => s[k] !== s.ao[k]) || ['width', 'height'].some(k => s[k] !== s.ao.data[k]))
    if ( !moved.length ) return
    const after = moved.map(s => ({ao: s.ao, left: s.ao.left, top: s.ao.top, width: s.ao.data.width, height: s.ao.data.height}))
    this.z({
        name: t('messages.move_of', {count: moved.length})
      , method: () => moved.forEach(s => s.ao.restorePosition(s))
      , redo:   () => after.forEach(s => s.ao.restorePosition(s))
    })
  }

  // Opération inverse enregistrée pendant une annulation (cf.
  // execCancel)
  unz(data){
    this.captured && this.captured.push(data)
  }

  get zMenu(){return this._zmenu}
  set zMenu(v){this._zmenu = v}

  zInList(e){
    /**
     ** Méthode publique pour afficher la liste des annulations et
     ** pouvoir supprimer celles qui sont choisies (dans n'importe
     ** quel ordre, contrairement aux annulations classique)
     **/
    if ( this.items.length == 0 ) {
      message(t('messages.nothing_to_cancel'))
    } else {
      this.zChoose()
    }
    return e && stopEvent(e)
  }

  zChoose(){
    /**
     ** Méthode pour choisir dans la liste les actions à annuler.
     **/
    // Liste reconstruite à chaque fois (nouvelles annulations)
    this.obj && this.obj.remove()
    this.build()
    this.showList()
  }


  build(){
    /**
     ** Construction de la liste des annulations possibles
     ** Produire this.obj
     **/
    this.obj = DCreate('DIV', {id:'historique_annulations', class:'hidden'})
    for(var i = 0, len = this.items.length; i < len; ++i){
      const item = this.items[i]
      const dom  = DCreate('DIV', {text: t('ui.panels.history.item', {name: item.name}), 'data-hover': t('ui.panels.history.cancel_hover')})
      this.obj.appendChild(dom)
      listen(dom, 'click', this.onCancelInHisto.bind(this, dom, i))
    }
    addPanelHead(this.obj, {title: t('ui.panels.history.title'), onClose: this.hideList.bind(this)})
    document.body.appendChild(this.obj)
  }

  onCancelInHisto(dom, idx){
    this.zIndex(idx)
    dom.remove()
  }

  showList(){
    this.obj.classList.remove('hidden')
  }
  hideList(){
    this.obj.classList.add('hidden')
  }


  defineZMenu(){
    /**
     ** S'il y a un menu d'annulation dans un select, on le
     ** règle.
     **/
    if ( this.zMenu ) {
      this.zMenu.innerHTML = this.lastItem ? 
        t('ui.options_menu.cancel_last', {name: this.lastItem.name}) : ''
      // « Rétablir : … » (vide, donc absent, sans rien à rétablir)
      const redo = this.zMenu.parentNode.querySelector('option[value="redo"]')
      if ( redo ) redo.innerHTML = this.lastRedoItem ? t('ui.options_menu.redo_last', {name: this.lastRedoItem.name}) : ''
      // « Historique des annulations » grisé sans annulation
      const histo = this.zMenu.parentNode.querySelector('option[value="cancelInList"]')
      if ( histo ) histo.disabled = this.items.length == 0
    } 
  }

}

export const Cancel = new CancelManager()

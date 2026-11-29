import { DGet, listen } from './dom.js'
import { isBool } from './lib/common.js'
import { message, erreur } from './lib/Message.js'
import { invoke } from './api.js'
import { Panneau } from './Panneau.js'
import { Current } from './Current.js'
import { onKeyDownUniversel } from './KeyboardEvents.js'
import { t } from './i18n.js'
import { AObjet } from './AObjet.js'
import { AMark } from './AMark.js'
import { mmPerTablePx } from './Exporter.js'
import { on } from './events.js'
import { setModified } from './Current.js'

export class Tools {

  static toggle(){this.panneau.toggle.call(this.panneau)}
  static get panneau(){return this._pano || (this._pano = new Panneau(this))}
  static get panneauId(){return 'panneau_outils'}
  static get panneauTitle(){return t('ui.panels.tools.title')}
  static onKeyPress(e){
    var returnU = onKeyDownUniversel(e)
    if ( isBool(returnU) ) return returnU
  }

  /**
   * Observation des boutons du panneau (appelée à la préparation de
   * l'interface)
   */
  static init(){
    const o = this.panneau.obj
    listen(this.menuAssistantCode,              'change', this.onChooseAssistantCode.bind(this))
    listen(DGet('#btn_build_score', o),         'click',  this.buildScoreFromCode.bind(this))
    listen(DGet('#btn_close_tools', o),         'click',  this.toggle.bind(this))
    on('mus:edit', ({mark}) => this.editMus(mark))
  }

  /**
   * « Éditer code Mus » d'une image (#330) : son code dans le champ de la
   * boite à outils (ouverte) ; « Construire » la reconstruira sous le
   * même nom
   */
  static editMus(mark){
    if ( !mark || !mark.data || !mark.data.mus ) return
    this.panneau.isOpened || this.toggle()
    this.musCodeField.value = mark.data.mus
    this.editingMark = mark
    this.musCodeField.focus()
  }

  /* --- Code Mus (partition rapide, #328) --- */

  static onChooseAssistantCode(){
    /**
     ** Méthode appelée pour assister le code Mus à utiliser
     ** Elle est appelée par le menu qui permet d'insérer plein de
     ** choses dans le code.
     **/
    try {
      const code = this.menuAssistantCode.value
      this.musCodeField.value = code + "\n" + this.musCodeField.value
    } catch(err) {
      erreur(err.message)
    } finally {
      this.menuAssistantCode.selectedIndex = 0
    }

  }

  static get menuAssistantCode(){
    return this._massmuscode || (this._massmuscode = DGet('select#assistant_muscode'))
  }
  static get musCodeField(){
    return this._muscodefield || (this._muscodefield = DGet('textarea#music_score_code'))
  }

  /**
   * Images produites posées tout de suite sur la table (marques image,
   * redimensionnables, avec leur code Mus, #330), à leur taille
   * d'impression, les unes sous les autres, en haut à gauche de la partie
   * visible de la table. Image déjà sur la table (même fichier) :
   * actualisée, avec son nouveau code, sans nouvelle marque.
   */
  static placeImages(images, sizes, code){
    const k = 1 / mmPerTablePx()
    let top = Math.round(window.scrollY + 120)
    const left = Math.round(window.scrollX + 150)
    AObjet.deselectAll()
    images.forEach((name, i) => {
      const existing = AObjet.items.filter(m => m.type == 'img' && m.content == name && m.obj)
      if ( existing.length ) {
        existing.forEach(m => {
          m.data.mus = code
          m.img && (m.img.src = `${m.srcPath}?v=${Date.now()}`)
          AObjet.addToSelection(m)
        })
        setModified()
        return
      }
      const size = sizes[i] || {}
      const params = {type: 'img', content: name, top, left, mus: code}
      size.width && (params.width = Math.round(size.width * k))
      const mark = AMark.createNew(null, params)
      if ( !mark ) return
      AObjet.addToSelection(mark)
      top += Math.round((size.height || 30) * k) + 40
    })
  }

  /**
   * Construction (main/quickScore.js : code Mus traduit en LilyPond,
   * puis LilyPond). Code d'une image en cours d'édition (#330) : même
   * nom de fichier.
   */

  static async buildScoreFromCode(){
    const muscode = this.musCodeField.value.trim()
    if ( !muscode ) return erreur(t('errors.tools.code_required'))
    if ( !Current.analyse ) return erreur(t('errors.need_analyse_first'))
    try {
      const editing = this.editingMark && AObjet.items.includes(this.editingMark) ? this.editingMark : null
      const keepName = editing ? String(editing.content).replace(/\.svg$/i, '') : null
      const res = await invoke('tools:buildImage', {code: muscode, keepName})
      if ( res.ok ) {
        this.editingMark = null
        this.placeImages(res.images, res.sizes || [], muscode)
        message(t('messages.image_built', {name: res.images.join(', ')}))
      } else if ( res.lilypond_missing ) {
        erreur(t('ui.lilypond.missing'))
      } else if ( !res.cancelled ) {
        erreur(res.error)
      }
    } catch(err) {
      erreur(err.message)
    }
  }
}

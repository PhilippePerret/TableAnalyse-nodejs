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
   * Méthode appelée depuis le panneau des outils pour construire
   * rapidement une image SVG de partition simple à partir du code Mus
   * fourni (main/quickScore.js : traduction en LilyPond, puis LilyPond)
   */
  /**
   * Images produites posées tout de suite sur la table (marques image,
   * redimensionnables), à leur taille d'impression, les unes sous les
   * autres, en haut à gauche de la partie visible de la table
   */
  static placeImages(images, sizes){
    const k = 1 / mmPerTablePx()
    let top = Math.round(window.scrollY + 120)
    const left = Math.round(window.scrollX + 150)
    AObjet.deselectAll()
    images.forEach((name, i) => {
      const size = sizes[i] || {}
      const params = {type: 'img', content: name, top, left}
      size.width && (params.width = Math.round(size.width * k))
      const mark = AMark.createNew(null, params)
      if ( !mark ) return
      AObjet.addToSelection(mark)
      top += Math.round((size.height || 30) * k) + 40
    })
  }

  static async buildScoreFromCode(){
    const muscode = this.musCodeField.value.trim()
    if ( !muscode ) return erreur(t('errors.tools.code_required'))
    if ( !Current.analyse ) return erreur(t('errors.need_analyse_first'))
    try {
      const res = await invoke('tools:buildImage', {code: muscode})
      if ( res.ok ) {
        this.placeImages(res.images, res.sizes || [])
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

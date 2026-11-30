import { isBool } from './lib/common.js'
import { Panneau } from './Panneau.js'
import { onKeyDownUniversel } from './KeyboardEvents.js'
import { t } from './i18n.js'

/**
 * Boite à outils (vide depuis la sortie de la partition rapide, #333)
 */
export class Tools {

  static toggle(){this.panneau.toggle.call(this.panneau)}
  static get panneau(){return this._pano || (this._pano = new Panneau(this))}
  static get panneauId(){return 'panneau_outils'}
  static get panneauTitle(){return t('ui.panels.tools.title')}
  static onKeyPress(e){
    var returnU = onKeyDownUniversel(e)
    if ( isBool(returnU) ) return returnU
  }

  static init(){}
}

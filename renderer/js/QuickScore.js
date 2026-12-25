import { DGet, DCreate, listen, cmdKey } from './dom.js'
import { copyButton } from './CopyPicto.js'
import { isBool } from './lib/common.js'
import { erreur } from './lib/Message.js'
import { invoke } from './api.js'
import { Panneau, panelMessage } from './Panneau.js'
import { Current, setModified } from './Current.js'
import { onKeyDownUniversel } from './KeyboardEvents.js'
import { onRelease } from './KeyRelease.js'
import { t } from './i18n.js'
import { AObjet } from './AObjet.js'
import { AMark } from './AMark.js'
import { mmPerTablePx } from './Exporter.js'
import { moveBox } from './handies.js'
import { on } from './events.js'

/**
 * Partition rapide (#328, outil autonome depuis #333) : code Mus traduit
 * en LilyPond (main/quickScore.js), image(s) posée(s) sur la table.
 */
export class QuickScore {

  static toggle(){this.panneau.toggle.call(this.panneau)}
  /**
   * Menu « Outils > Partition rapide… » et ⌘/Ctrl + Maj + p : panneau
   * ouvert avec un code toujours vide (#518)
   */
  static toggleFresh(){
    this.toggle()
    this.panneau.isOpened && this.reset()
  }
  static get panneau(){return this._pano || (this._pano = new Panneau(this))}
  static get panneauId(){return 'panneau_partition_rapide'}
  static get panneauTitle(){return t('ui.panels.quick_score.title')}
  static get panneauMessages(){return true}
  static onKeyPress(e){
    var returnU = onKeyDownUniversel(e)
    if ( isBool(returnU) ) return returnU
  }

  // Taille de l'aperçu par rapport à la taille d'impression
  static get PREVIEW_SCALE(){ return 0.4 }
  // Délai (ms) après la dernière frappe avant l'actualisation de l'aperçu
  static get PREVIEW_DELAY(){ return 400 }

  /**
   * À l'ouverture : posé sur le bord bas de la fenêtre, centré (#333)
   */
  static onOpen(){
    requestAnimationFrame(() => {
      const o = this.panneau.obj, r = o.getBoundingClientRect(), M = 8
      moveBox(o, (window.innerWidth - r.width) / 2 - r.left, window.innerHeight - M - r.height - r.top)
      // Aperçu affiché par défaut (#424)
      this.onTogglePreview()
    })
  }

  /**
   * « Reset » (#424) : champ vidé, image en cours d'édition oubliée,
   * aperçu vidé
   */
  static reset(){
    this.musCodeField.value = ''
    this.editingMark = null
    clearTimeout(this.previewTimer)
    this.previewNum = (this.previewNum || 0) + 1
    this.previewBox.replaceChildren()
    this.musCodeField.focus()
  }

  static init(){
    const o = this.panneau.obj
    listen(this.menuAssistantCode,              'change', this.onChooseAssistantCode.bind(this))
    listen(DGet('#btn_build_score', o),         'click',  this.buildScoreFromCode.bind(this))
    listen(DGet('#btn_quick_score_close', o),   'click',  () => this.panneau.hide())
    listen(DGet('#btn_quick_score_help', o),    'click',  this.openManual.bind(this))
    listen(DGet('#btn_quick_score_reset', o),   'click',  this.reset.bind(this))
    listen(this.previewCheckbox,                'change', this.onTogglePreview.bind(this))
    listen(this.musCodeField,                   'input',  this.schedulePreview.bind(this))
    // ⌘/Ctrl + Entrée : « Construire » (au relâchement). Hors du champ,
    // du menu et des boutons, c'est le bouton par défaut du panneau qui
    // répond (cf. addPanelHead)
    listen(o, 'keydown', (e) => {
      if ( e.key != 'Enter' || !cmdKey(e) || e.isComposing ) return
      if ( !['TEXTAREA', 'BUTTON', 'SELECT'].includes(e.target.tagName) ) return
      return onRelease(e, () => this.buildScoreFromCode())
    })
    on('mus:edit', ({mark}) => this.editMus(mark))
  }

  static openManual(e){
    e && e.stopPropagation()
    invoke('app:openManual', {anchor: 'partition-rapide'}).catch(err => erreur(err.message))
  }

  /**
   * « Éditer code Mus » d'une image (#330) : son code dans le champ du
   * panneau (ouvert) ; « Construire » la reconstruira sous le même nom
   */
  static editMus(mark){
    if ( !mark || !mark.data || !mark.data.mus ) return
    this.panneau.isOpened || this.toggle()
    this.musCodeField.value = mark.data.mus
    this.editingMark = mark
    this.musCodeField.focus()
    this.schedulePreview()
  }

  static onChooseAssistantCode(){
    try {
      const code = this.menuAssistantCode.value
      if ( code == '\\break' ) this.insertAtCursor(code)
      else {
        // (option sans valeur par défaut, « --time  » : curseur après,
        // pour la valeur, #517)
        const f = this.musCodeField
        f.value = code + "\n" + f.value
        f.focus()
        f.selectionStart = f.selectionEnd = code.length
      }
      this.schedulePreview()
    } catch(err) {
      erreur(err.message)
    } finally {
      this.menuAssistantCode.selectedIndex = 0
    }
  }

  /**
   * « Passage à la ligne » (#422) : « \break » au curseur du champ
   * (espaces autour si besoin), curseur après
   */
  static insertAtCursor(code){
    const f = this.musCodeField, v = f.value
    const a = f.selectionStart ?? v.length, b = f.selectionEnd ?? a
    const before = v.slice(0, a), after = v.slice(b)
    const ins = (before && !/\s$/.test(before) ? ' ' : '') + code + (after && !/^\s/.test(after) ? ' ' : '')
    f.value = before + ins + after
    f.focus()
    f.selectionStart = f.selectionEnd = before.length + ins.length
  }

  static get menuAssistantCode(){
    return this._massmuscode || (this._massmuscode = DGet('select#assistant_muscode'))
  }
  static get musCodeField(){
    return this._muscodefield || (this._muscodefield = DGet('textarea#music_score_code'))
  }
  static get previewCheckbox(){
    return this._previewcb || (this._previewcb = DGet('input#cb_quick_score_preview'))
  }
  static get previewBox(){
    return this._previewbox || (this._previewbox = DGet('div#quick_score_preview'))
  }

  /* --- Aperçu (#333) --- */

  static onTogglePreview(){
    const on = this.previewCheckbox.checked
    this.previewBox.classList.toggle('hidden', !on)
    on && this.keepPreviewInView()
    on ? this.refreshPreview() : clearTimeout(this.previewTimer)
  }

  // Barre de l'aperçu hors de la fenêtre (à gauche) : panneau décalé
  static keepPreviewInView(){
    const M = 8, left = this.previewBox.getBoundingClientRect().left
    left < M && moveBox(this.panneau.obj, M - left, 0)
  }

  static schedulePreview(){
    if ( !this.previewCheckbox.checked ) return
    clearTimeout(this.previewTimer)
    this.previewTimer = setTimeout(() => this.refreshPreview(), this.PREVIEW_DELAY)
  }

  /**
   * Aperçu du code courant. Erreur (code Mus, LilyPond) : affichée à la
   * place de l'image (#350).
   */
  static async refreshPreview(){
    const code = this.musCodeField.value.trim()
    const num = this.previewNum = (this.previewNum || 0) + 1
    if ( !code ) { this.previewBox.replaceChildren() ; return }
    let res
    try { res = await invoke('tools:previewImage', {code}) } catch(err) { res = {ok: false, error: err.message} }
    if ( num != this.previewNum ) return
    if ( !res || !res.ok ) {
      const msg = res && res.lilypond_missing ? t('ui.lilypond.missing') : String((res && res.error) || 'lilypond')
      const pre = DCreate('PRE', {class: 'qs-error'})
      pre.textContent = msg
      // (picto pour copier l'erreur, #544)
      this.previewBox.replaceChildren(DCreate('DIV', {class: 'qs-error-copy', inner: [copyButton(() => msg)]}), pre)
      this.previewDone = num
      return
    }
    const k = this.PREVIEW_SCALE / mmPerTablePx()
    this.previewBox.replaceChildren(...res.svgs.map(svg => {
      const w = parseFloat((svg.match(/width="([0-9.]+)mm"/) || [])[1])
      const img = DCreate('IMG', {src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`})
      w && (img.style.width = `${Math.round(w * k)}px`)
      return img
    }))
    this.previewDone = num
  }

  /**
   * Images produites posées tout de suite sur la table (marques image,
   * redimensionnables, avec leur code Mus, #330), à leur taille
   * d'impression, les unes sous les autres, au milieu de la partie
   * visible de la table (#333). Image déjà sur la table (même fichier) :
   * actualisée, avec son nouveau code, sans nouvelle marque.
   */
  /**
   * Rapport de la largeur de l'image +m+ sur la table à sa largeur
   * d'impression (1 : jamais redimensionnée), #524. Largeur d'impression :
   * celle de la dernière construction, sinon celle du fichier (mm)
   */
  static userScaleOf(m, k){
    let natural = Number(m.data.natural_width)
    if ( !natural && m.img && m.img.naturalWidth ) natural = m.img.naturalWidth * 25.4 / 96 * k
    const w = Number(m.data.width)
    return natural > 0 && w > 0 ? w / natural : 1
  }

  static placeImages(images, sizes, code){
    const k = 1 / mmPerTablePx()
    const GAP = 40
    const fresh = images.map((name, i) => ({name, size: sizes[i] || {}}))
      .filter(({name}) => !AObjet.items.some(m => m.type == 'img' && m.content == name && m.obj))
    const heights = fresh.map(({size}) => Math.round((size.height || 30) * k))
    const totalH  = heights.reduce((a, h) => a + h, 0) + GAP * Math.max(0, fresh.length - 1)
    let top = Math.round(window.scrollY + Math.max(0, (window.innerHeight - totalH) / 2))
    AObjet.deselectAll()
    images.forEach((name, i) => {
      const existing = AObjet.items.filter(m => m.type == 'img' && m.content == name && m.obj)
      if ( existing.length ) {
        // (taille de la nouvelle image, jamais celle de l'ancienne, #422 ;
        // image redimensionnée sur la table : même rapport à sa taille
        // d'impression, #524)
        const size = sizes[i] || {}
        existing.forEach(m => {
          m.data.mus = code
          const ratio = this.userScaleOf(m, k)
          if ( size.width ) { m.data.natural_width = Math.round(size.width * k) ; m.data.width = Math.round(size.width * k * ratio) ; m._right = undefined ; m.setWidth(m.data.width) }
          if ( size.height && m.data.height ) { m.data.height = m._height = Math.round(size.height * k * ratio) ; m.setHeight(m.data.height) }
          m.img && (m.img.src = `${m.srcPath}?v=${Date.now()}`)
          AObjet.addToSelection(m)
        })
        setModified()
        return
      }
      const size = sizes[i] || {}
      const width = size.width ? Math.round(size.width * k) : null
      const left = Math.round(window.scrollX + Math.max(0, (window.innerWidth - (width || 0)) / 2))
      const params = {type: 'img', content: name, top, left, mus: code}
      width && (params.width = width, params.natural_width = width)
      const mark = AMark.createNew(null, params)
      if ( !mark ) return
      AObjet.addToSelection(mark)
      top += Math.round((size.height || 30) * k) + GAP
    })
  }

  /**
   * Construction (main/quickScore.js : code Mus traduit en LilyPond,
   * puis LilyPond). Code d'une image en cours d'édition (#330) : même
   * nom de fichier. Réussite : panneau fermé, sans message (#333).
   */
  static async buildScoreFromCode(){
    const muscode = this.musCodeField.value.trim()
    if ( !muscode ) return panelMessage(this.panneau.obj, t('errors.tools.code_required'), {error: true})
    if ( !Current.analyse ) return panelMessage(this.panneau.obj, t('errors.need_analyse_first'), {error: true})
    try {
      const editing = this.editingMark && AObjet.items.includes(this.editingMark) ? this.editingMark : null
      const keepName = editing ? String(editing.content).replace(/\.svg$/i, '') : null
      const res = await invoke('tools:buildImage', {code: muscode, keepName})
      if ( res.ok ) {
        this.editingMark = null
        this.panneau.isOpened && this.panneau.hide()
        this.placeImages(res.images, res.sizes || [], muscode)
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

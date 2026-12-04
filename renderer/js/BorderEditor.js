import { DCreate, listen } from './dom.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { t } from './i18n.js'
import { editorField } from './LiaisonEditor.js'
import { RangeField, toPrefsButton } from './RangeField.js'
import { Preferences } from './Preferences.js'
import { PreferencesPanel } from './PreferencesPanel.js'
import { setModified } from './Current.js'
import { SIDES } from './AMark.js'
/**
 * BorderEditor
 * ------------
 * Boite « Bord/trait… » des marques à bord (cf. AMark#borderTarget),
 * réglages communs à toutes (valeurs de départ : celles de la première).
 * Intensité : 0 (blanc) à 100 (noir). « → préfs » : épaisseur et
 * intensité deviennent celles des préférences. : épaisseur (curseur) et type de trait (continu,
 * pointillé). Chaque réglage est montré aussitôt, gardé seulement par
 * « OK » (« Renoncer » : la marque reprend ses bords), comme pour une
 * liaison (cf. LiaisonEditor.js). « Valeur par défaut » : bords des
 * préférences.
 */
class BorderEditorClass {

  open(marks){
    this.close()
    marks = [marks].flat().filter(m => m.borderTarget || m.textAligns)
    // (marques sans bord, p.e. textes : alignement seul, toutes alignables)
    marks.some(m => !m.borderTarget) && (marks = marks.filter(m => m.textAligns))
    if ( !marks.length ) return
    this.marks = marks
    // Marques à bord : épaisseur, intensité, type de trait
    const withBorder = marks.every(m => m.borderTarget)
    // « Aspect » : marques à trait et texte, taille du texte en plus (#287)
    const withText = withBorder && marks.every(m => m.hasAspectText)
    const mark = {
        previewBorder: (v) => withBorder && marks.forEach(m => m.previewBorder(v))
      , confirmBorder: () => withBorder && marks.forEach(m => { m.confirmBorder() ; withText && m.confirmTextSize() })
      , get border(){ return marks[0].border }
    }
    // Textes (marques sans bord) : taille et intensité du texte (#360)
    const textOnly = !withBorder
    const text = (withText || textOnly) && new RangeField({min: 6, max: 120, value: marks[0].textSize, onInput: v => v > 0 && marks.forEach(m => m.previewTextSize(v))})
    const textIntensity = textOnly && new RangeField({min: 0, max: 100, value: marks[0].textIntensity, onInput: v => v >= 0 && v <= 100 && marks.forEach(m => m.previewTextIntensity(v))})
    this.withText = withText
    // Alignement du texte (#348) : motif (nom), segment horizontal,
    // emprunt, cellule, texte dans un cadre (à gauche, au centre, à
    // droite), textes (justifié en plus). Plusieurs marques : choix
    // communs.
    const ALL_ALIGNS = ['left', 'center', 'right', 'justify']
    const withAlign = marks.every(m => m.textAligns)
    const ALIGNS = withAlign ? ALL_ALIGNS.filter(a => marks.every(m => m.textAligns.includes(a))) : []
    const alignOf = m => m.textAlign
    const previewAlign = v => marks.forEach(m => { ALL_ALIGNS.forEach(a => m.spanContent.classList.toggle(a, a == (v || m.defaultTextAlign))) })
    // Choix par boutons radio, chacun avec son picto (#299)
    const PICTO = {
        left:    [[2, 14], [2, 10], [2, 14], [2, 8]]
      , center:  [[2, 14], [5, 11], [2, 14], [6, 10]]
      , right:   [[2, 14], [6, 14], [2, 14], [8, 14]]
      , justify: [[2, 14], [2, 14], [2, 14], [2, 9]]
    }
    const picto = v => {
      const NS = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(NS, 'svg')
      svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '16') ; svg.setAttribute('height', '16')
      svg.setAttribute('class', 'align-picto')
      PICTO[v].forEach(([x1, x2], i) => {
        const l = document.createElementNS(NS, 'line')
        Object.entries({x1, x2, y1: 3 + i * 3.5, y2: 3 + i * 3.5, stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round'}).forEach(([k, val]) => l.setAttribute(k, String(val)))
        svg.appendChild(l)
      })
      return svg
    }
    // (alignement touché : choisi, ou remis par « Valeur par défaut »)
    let alignReset = false, alignTouched = false
    const radios = withAlign && ALIGNS.map(v => {
      const input = DCreate('INPUT', {type: 'radio', name: 'mark-align', value: v})
      input.checked = v == alignOf(marks[0])
      listen(input, 'change', () => { if ( input.checked ) { previewAlign(v) ; alignReset = false ; alignTouched = true } })
      return DCreate('LABEL', {class: `align-choice align-${v}`, inner: [input, picto(v), DCreate('SPAN', {text: t(`ui.panels.border.align_${v}`)})]})
    })
    const align = radios && {
        get value(){ const c = radios.map(r => r.querySelector('input')).find(i => i.checked) ; return c ? c.value : null }
      , set value(v){ radios.forEach(r => { const i = r.querySelector('input') ; i.checked = i.value == v }) }
    }
    // Motifs : position du nom, au-dessus ou au-dessous du cadre (#304)
    const withPos = marks.every(m => m.type == 'mot')
    const POSITIONS = ['above', 'below']
    const posOf = m => m.data.name_pos == 'below' ? 'below' : 'above'
    const previewPos = v => marks.forEach(m => m.spanContent.classList.toggle('below', v == 'below'))
    const posPicto = v => {
      const NS = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(NS, 'svg')
      svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '16') ; svg.setAttribute('height', '16')
      svg.setAttribute('class', 'align-picto')
      const rect = (attrs) => { const r = document.createElementNS(NS, 'rect') ; Object.entries(attrs).forEach(([k, val]) => r.setAttribute(k, String(val))) ; svg.appendChild(r) }
      rect({x: 2, y: 5, width: 12, height: 6, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.2'})
      rect({x: 5.5, y: v == 'above' ? 1 : 12.5, width: 5, height: 2.5, fill: 'currentColor'})
      return svg
    }
    const posRadios = withPos && POSITIONS.map(v => {
      const input = DCreate('INPUT', {type: 'radio', name: 'mark-name-pos', value: v})
      input.checked = v == posOf(marks[0])
      listen(input, 'change', () => input.checked && previewPos(v))
      return DCreate('LABEL', {class: `align-choice pos-${v}`, inner: [input, posPicto(v), DCreate('SPAN', {text: t(`ui.panels.border.pos_${v}`)})]})
    })
    const pos = posRadios && {
        get value(){ const c = posRadios.map(r => r.querySelector('input')).find(i => i.checked) ; return c ? c.value : 'above' }
      , set value(v){ posRadios.forEach(r => { const i = r.querySelector('input') ; i.checked = i.value == v }) }
    }
    if ( align ) {
      this.restoreAlign = () => marks.forEach(m => {
        ALL_ALIGNS.forEach(a => m.spanContent.classList.toggle(a, a == m.data.align))
        m.type == 'mot' && m.spanContent.classList.toggle('below', m.data.name_pos == 'below')
      })
    }
    const T = (k) => t(`ui.panels.liaison.${k}`)
    // (sans bord : réglages de bord non montrés)
    const st = withBorder ? mark.border : {line: 'solid', width: 1, intensity: 100}
    const line  = DCreate('SELECT', {inner: ['solid', 'dashed'].map(v => DCreate('OPTION', {value: v, text: T('lines')[v]}))})
    line.value = st.line
    const width = new RangeField({min: 1, max: 20, value: st.width, onInput: v => v > 0 && mark.previewBorder({width: v})})
    const intensity = new RangeField({min: 0, max: 100, value: st.intensity, onInput: v => v >= 0 && v <= 100 && mark.previewBorder({intensity: v})})
    this.width = width
    this.intensity = intensity
    // Courbure (segments au-dessus, en dessous) et rotation (toute
    // marque), #371
    const withCurve = marks.every(m => m.isSegmentHorizontal)
    const curve = withCurve && new RangeField({min: 0, max: 100, value: marks[0].curve, onInput: v => v >= 0 && v <= 100 && marks.forEach(m => m.previewCurve(v))})
    const rotation = new RangeField({min: 0, max: 180, value: marks[0].rotation, onInput: v => v >= 0 && v <= 180 && marks.forEach(m => m.previewRotation(v))})
    const curveRows = [
        ...(curve ? [editorField(t('ui.panels.border.curve'), curve.elements)] : [])
      , editorField(t('ui.panels.border.rotation'), [...rotation.elements, DCreate('SPAN', {text: t('ui.panels.border.degrees')})])
    ]
    listen(line, 'change', () => mark.previewBorder({line: line.value}))
    // Côtés tracés (#376) : rectangle dont on clique les côtés (état de la
    // première marque), aucune restriction
    const sidesBox = withBorder && this.buildSidesBox(marks)
    // Couleur (#366) : sélecteur, valeur, appliquée au texte (s'il y en
    // a) et/ou aux traits (s'il y en a)
    const colorText   = marks.every(m => m.hasText)
    const colorStroke = withBorder
    const m0 = marks[0]
    const textColor0   = colorText && m0.data.text_color
    const strokeColor0 = colorStroke && m0.data.border && m0.data.border.color
    const picker   = DCreate('INPUT', {type: 'color', class: 'color-picker', value: textColor0 || strokeColor0 || '#000000'})
    const colorVal = DCreate('INPUT', {type: 'text', class: 'color-value', value: picker.value})
    const checkbox = (key, checked) => {
      const input = DCreate('INPUT', {type: 'checkbox', class: `color-${key}`})
      input.checked = checked
      return {input, label: DCreate('LABEL', {class: 'color-choice', inner: [input, DCreate('SPAN', {text: t(`ui.panels.border.color_${key}`)})]})}
    }
    const noColor = !textColor0 && !strokeColor0
    const cbText   = colorText   && checkbox('text',   noColor || !!textColor0)
    const cbStroke = colorStroke && checkbox('stroke', noColor || !!strokeColor0)
    let colorTouched = false
    const applyColor = () => {
      if ( !colorTouched ) return
      const c = picker.value
      cbText   && marks.forEach(m => m.previewTextColor(cbText.input.checked ? c : null))
      cbStroke && mark.previewBorder({color: cbStroke.input.checked ? c : null})
    }
    const hexOf = v => {
      const m = String(v).trim().match(/^#[0-9a-f]{6}$/i)
      return m ? m[0].toLowerCase() : null
    }
    listen(picker, 'input', () => { colorVal.value = picker.value ; colorTouched = true ; applyColor() })
    listen(colorVal, 'input', () => { const h = hexOf(colorVal.value) ; if ( h ) { picker.value = h ; colorTouched = true ; applyColor() } })
    ;[cbText, cbStroke].forEach(cb => cb && listen(cb.input, 'change', () => { colorTouched = true ; applyColor() }))
    const withColor = cbText || cbStroke
    const btnDefault = DCreate('BUTTON', {text: t('ui.panels.border.default')})
    listen(btnDefault, 'click', () => {
      if ( withBorder ) {
        mark.previewBorder({width: null, line: null, intensity: null, color: null})
        const cur = mark.border
        line.value  = cur.line
        width.value = cur.width
        intensity.value = cur.intensity
      }
      if ( text ) { marks.forEach(m => m.previewTextSize(null)) ; text.value = marks[0].textSize }
      if ( textIntensity ) { marks.forEach(m => m.previewTextIntensity(null)) ; textIntensity.value = marks[0].textIntensity }
      if ( align ) { align.value = marks[0].defaultTextAlign ; previewAlign(null) ; alignReset = alignTouched = true }
      if ( pos ) { pos.value = 'above' ; previewPos('above') }
      if ( sidesBox ) { marks.forEach(m => m.previewNaturalSides()) ; sidesBox.refresh() }
      if ( curve ) { marks.forEach(m => m.previewCurve(null)) ; curve.value = 0 }
      marks.forEach(m => m.previewRotation(null)) ; rotation.value = 90
      if ( withColor ) {
        cbText && marks.forEach(m => m.previewTextColor(null))
        picker.value = colorVal.value = '#000000'
        ;[cbText, cbStroke].forEach(cb => cb && (cb.input.checked = true))
        colorTouched = false
      }
    })
    const btnCancel = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.renounce'), style: 'float:left;'})
    const btnOk     = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.ok')})
    listen(btnCancel, 'click', this.close.bind(this))
    listen(btnOk, 'click', () => {
      mark.confirmBorder()
      withBorder && marks.forEach(m => m.confirmSides())
      textOnly && marks.forEach(m => { m.confirmTextSize() ; m.confirmTextIntensity() })
      cbText && marks.forEach(m => m.confirmTextColor())
      marks.forEach(m => { curve && m.confirmCurve() ; m.confirmRotation() })
      // (« Valeur par défaut » : alignement d'origine de chaque marque)
      align && alignTouched && marks.forEach(m => {
        const v = alignReset ? null : align.value
        !v || v == m.defaultTextAlign ? delete m.data.align : (m.data.align = v)
        setModified()
      })
      pos && marks.forEach(m => { pos.value == 'below' ? (m.data.name_pos = 'below') : delete m.data.name_pos ; setModified() })
      this.restoreAlign = null
      this.close()
    })
    const panel = DCreate('DIV', {id: 'border_editor', inner: [
        DCreate('DIV', {class: 'rows', inner: [
            ...(withBorder ? [
                editorField(T('width'), [...width.elements, DCreate('SPAN', {text: 'px'})])
              , editorField(t('ui.panels.border.intensity'), intensity.elements)
              , editorField(t('ui.panels.border.strokes'), [DCreate('SPAN', {class: 'stroke-type', text: t('ui.panels.border.stroke_type')}), line, sidesBox.obj])
              , ...curveRows
            ] : [])
          , ...(text ? [editorField(t('ui.panels.border.text'), [...text.elements, DCreate('SPAN', {text: 'px'})])] : [])
          , ...(textIntensity ? [editorField(t('ui.panels.border.intensity'), textIntensity.elements)] : [])
          , ...(withBorder ? [] : curveRows)
          , ...(radios ? [editorField(t('ui.panels.border.align'), radios)] : [])
          , ...(posRadios ? [editorField(t('ui.panels.border.position'), posRadios)] : [])
          , ...(withColor ? [editorField(t('ui.panels.border.color'), [...[cbText, cbStroke].filter(Boolean).map(cb => cb.label), picker, colorVal])] : [])
          , editorField('', withBorder ? [btnDefault, toPrefsButton(() => this.toPrefs())] : [btnDefault])
        ]})
      , DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnOk]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: t(withText || !withBorder ? 'ui.panels.border.aspect' : 'ui.panels.border.title'), onClose: this.close.bind(this), target: marks.map(m => m.obj), messages: true})
    // Rectangle des côtés aligné sur les champs des nombres (#376)
    sidesBox && this.alignSidesBox(panel, sidesBox.obj)
  }

  /**
   * Rectangle des côtés (#376) : chaque côté cliqué est montré ou retiré
   * (aperçu sur toutes les marques, gardé par « OK »). Côté retiré : gris.
   */
  buildSidesBox(marks){
    const box = DCreate('DIV', {class: 'sides-box', inner: SIDES.map(d => DCreate('SPAN', {class: `side side-${d}`, 'data-side': d}))})
    const refresh = () => {
      const st = marks[0].sides
      SIDES.forEach(d => box.querySelector(`.side-${d}`).classList.toggle('off', !st[d]))
    }
    listen(box, 'click', (e) => {
      const side = e.target.closest('span.side')
      if ( !side ) return
      const on = side.classList.contains('off')
      marks.forEach(m => m.previewSide(side.dataset.side, on))
      refresh()
    })
    refresh()
    return {obj: box, refresh}
  }

  // Bord gauche du rectangle des côtés sous celui des champs des nombres
  alignSidesBox(panel, box){
    const num = panel.querySelector('input.range-value')
    if ( !num ) return
    const z = panel.currentCSSZoom || 1
    const dx = (num.getBoundingClientRect().left - box.getBoundingClientRect().left) / z
    box.style.marginLeft = `${Math.max(0, dx)}px`
  }

  /**
   * « → préfs » : épaisseur et intensité réglées devenues celles des
   * préférences de chaque type des marques éditées, appliquées (cf.
   * PreferencesPanel#applyBorder) ; ces marques suivent désormais les
   * préférences
   */
  async toPrefs(){
    const values = {width: this.width.value, intensity: this.intensity.value}
    if ( !(values.width > 0) || !(values.intensity >= 0 && values.intensity <= 100) ) return
    for ( const prop of ['width', 'intensity'] ) {
      const keys = [...new Set(this.marks.map(m => m.borderPrefKeyOf(prop)))]
      for ( const key of keys ) {
        const old = Preferences.get(key)
        Preferences.set(key, values[prop])
        Preferences.saveData(key, values[prop])
        await PreferencesPanel.applyBorder(key, old)
      }
    }
    this.marks && this.marks.forEach(m => m.previewBorder({width: null, intensity: null}))
    panelMessage(this.panel, t('messages.border_to_prefs'))
  }

  // Fermeture sans OK (Renoncer, croix…) : les marques reprennent leurs
  // bords
  close(){
    this.marks && this.marks.forEach(m => { m.borderTarget && m.cancelBorder() ; m.borderTarget && m.cancelSides() ; m.cancelTextSize() ; m.cancelTextIntensity() ; m.cancelTextColor() ; m.cancelCurve() ; m.cancelRotation() })
    this.restoreAlign && this.restoreAlign()
    this.restoreAlign = null
    this.panel && this.panel.remove()
    this.panel = null
    this.marks = null
  }
}

export const BorderEditor = new BorderEditorClass()

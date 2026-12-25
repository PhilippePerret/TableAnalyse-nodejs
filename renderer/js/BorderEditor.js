import { DCreate, listen } from './dom.js'
import { invoke } from './api.js'
import { TextStyles } from './TextStyles.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { t } from './i18n.js'
import { editorField } from './LiaisonEditor.js'
import { RangeField, MultiField, toPrefsButton } from './RangeField.js'
import { Preferences } from './Preferences.js'
import { PreferencesPanel } from './PreferencesPanel.js'
import { setModified } from './Current.js'
import { SIDES, AMark } from './AMark.js'
import { Aspect } from './Aspect.js'
import { alignPicto, LINE_TYPES } from './pictos.js'
import { Fonts } from './Fonts.js'
import { Tabs } from './Tabs.js'
import { pref } from './Preferences.js'
import { toExportPt, fromExportPt, FONT_PT_MIN, FONT_PT_MAX } from './ExportSize.js'
/**
 * BorderEditor
 * ------------
 * Boite « Aspect… » des marques à bord (cf. AMark#borderTarget),
 * réglages communs à toutes (valeurs de départ : celles de la première).
 * Intensité : 0 (blanc) à 100 (noir). « → préfs » : épaisseur et
 * intensité deviennent celles des préférences. : épaisseur (curseur) et type de trait (continu,
 * pointillé). Chaque réglage est montré aussitôt, gardé seulement par
 * « OK » (« Renoncer » : la marque reprend ses bords), comme pour une
 * liaison (cf. LiaisonEditor.js). « Valeur par défaut » : bords des
 * préférences.
 */
// Choix de l'alignement : bouton radio et picto seul (mot en infobulle,
// charte des panneaux)
function alignChoice(v, checked, onChange){
  const input = DCreate('INPUT', {type: 'radio', name: 'mark-align', value: v})
  input.checked = checked
  listen(input, 'change', () => input.checked && onChange(v))
  return DCreate('LABEL', {class: `align-choice align-${v}`, title: t(`ui.panels.border.align_${v}`), inner: [input, alignPicto(v)]})
}
// Rangée des boutons « Valeurs par défaut » et « Définir comme
// préférence » (à droite, charte des panneaux)
// (sur toute la largeur, à gauche du panneau : il respire, #458)
const buttonsRow = (buttons) => DCreate('DIV', {class: 'row buttons-row full', inner: [DCreate('DIV', {class: 'fields', inner: buttons})]})
// Réglages du texte (alignement, position, distance au trait) : sous le
// curseur de « Texte », libellés discrets (#458)
const textSubRows = (rows) => DCreate('DIV', {class: 'text-sub', inner: rows.flatMap(([label, inner]) => [
    DCreate('LABEL', {class: 'sub', text: label})
  , DCreate('DIV', {class: 'fields', inner})
])})

// Valeur nommée : nom en petit au-dessus de son champ (comme les
// valeurs d'un MultiField)
const namedValue = (name, field) => DCreate('SPAN', {class: 'multi-value', inner: [DCreate('SPAN', {class: 'multi-name', text: name}), field]})

// Style du texte (#469) : italique, gras, souligné, cumulables, sur
// toutes les marques +marks+ (valeurs de départ : la première). Case et
// lettre dans son style (I, G, S), le mot au survol, comme l'alignement
function textStyleChoice(marks){
  const st0 = marks[0].textStyle
  const boxes = AMark.TEXT_STYLES.map(k => {
    const input = DCreate('INPUT', {type: 'checkbox', class: `text-style-${k}`, value: k})
    input.checked = st0.includes(k)
    const letter = DCreate('SPAN', {class: `style-letter style-${k}`, text: t(`ui.panels.border.style_letter_${k}`)})
    return {k, input, label: DCreate('LABEL', {class: `align-choice text-style text-style-${k}`, title: t(`ui.panels.border.style_${k}`), inner: [input, letter]})}
  })
  const value = () => boxes.filter(b => b.input.checked).map(b => b.k)
  boxes.forEach(b => listen(b.input, 'change', () => marks.forEach(m => m.previewTextStyle(value()))))
  return {
      elements: boxes.map(b => b.label)
    , get value(){ return value() }
    , set value(v){ boxes.forEach(b => b.input.checked = (v || []).includes(b.k)) ; marks.forEach(m => m.previewTextStyle(value())) }
    , reset(){ boxes.forEach(b => b.input.checked = false) ; marks.forEach(m => m.previewTextStyle(null)) }
    , confirm(){ marks.forEach(m => m.confirmTextStyle()) }
  }
}

// « Thème : <aspect de l'analyse> » dans la bande supérieure, à droite
// (une intensité de 100 n'y donne pas forcément du noir, #387)
function addThemeToHead(panel){
  const head = panel.querySelector('div.panneau-head')
  if ( !head ) return
  const id = Aspect.current
  const theme = (Preferences.themesAsMenu() || []).find(th => th.value == id)
  const name = theme ? theme.name : (id || '')
  name && head.appendChild(DCreate('SPAN', {class: 'panneau-theme', text: t('ui.panels.border.theme', {name})}))
}

// Type de marque des aspects mémorisés (#435) : type et sous-type, commun
// à toutes les marques +marks+ (sinon null)
function aspectKeyOf(marks){
  const keys = new Set(marks.map(m => m.subtype ? `${m.type}.${m.subtype}` : m.type))
  return keys.size == 1 ? [...keys][0] : null
}

class BorderEditorClass {

  open(marks){
    this.close()
    marks = [marks].flat().filter(m => m.hasAspect)
    // (marques sans bord, p.e. textes : alignement seul, toutes alignables)
    marks.some(m => !m.borderTarget) && (marks = marks.filter(m => m.textAligns || ['ntx', 'deg'].includes(m.type)))
    if ( !marks.length ) return
    // Textes : panneau propre (#390)
    if ( marks.every(m => m.isTextAspect) ) return this.openText(marks)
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
    // (taille en pt d'export, enregistrée en px de la table, #413)
    const text = (withText || textOnly) && new RangeField({min: FONT_PT_MIN, max: FONT_PT_MAX, step: 0.5, value: toExportPt(marks[0].textSize), onInput: v => v > 0 && marks.forEach(m => m.previewTextSize(fromExportPt(v)))})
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
    // (alignement touché : choisi, ou remis par « Valeur par défaut »)
    let alignReset = false, alignTouched = false
    const radios = withAlign && ALIGNS.map(v => alignChoice(v, v == alignOf(marks[0]), () => { previewAlign(v) ; alignReset = false ; alignTouched = true }))
    const align = radios && {
        get value(){ const c = radios.map(r => r.querySelector('input')).find(i => i.checked) ; return c ? c.value : null }
      , set value(v){ radios.forEach(r => { const i = r.querySelector('input') ; i.checked = i.value == v }) }
    }
    // Motifs : position du nom, au-dessus ou au-dessous du cadre (#304)
    // (extrait : position de sa légende, #469)
    const withPos = marks.every(m => m.hasNamePos)
    const POSITIONS = ['above', 'below']
    const posOf = m => m.namePos
    const previewPos = v => marks.forEach(m => m.applyNamePos(v || m.defaultNamePos))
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
        m.applyNamePos()
      })
    }
    const T = (k) => t(`ui.panels.liaison.${k}`)
    // (sans bord : réglages de bord non montrés)
    const st = withBorder ? mark.border : {line: 'solid', width: 1, intensity: 100}
    const line  = DCreate('SELECT', {inner: LINE_TYPES.map(v => DCreate('OPTION', {value: v, text: T('lines')[v]}))})
    line.value = st.line
    // (épaisseur sur la ligne « Traits », sans curseur ni unité : px)
    const width = new RangeField({min: 0, max: 20, value: st.width, slider: false, onInput: v => v >= 0 && mark.previewBorder({width: v})})
    const intensity = new RangeField({min: 0, max: 100, value: st.intensity, onInput: v => v >= 0 && v <= 100 && mark.previewBorder({intensity: v})})
    this.width = width
    this.intensity = intensity
    // Courbure (segments au-dessus, en dessous) et rotation (toute
    // marque), #371
    const withCurve = marks.every(m => m.isSegmentHorizontal)
    const curve = withCurve && new RangeField({min: 0, max: 100, value: marks[0].curve, onInput: v => v >= 0 && v <= 100 && marks.forEach(m => m.previewCurve(v))})
    const rotation = new RangeField({min: -90, max: 90, value: marks[0].rotation, onInput: v => v >= -90 && v <= 90 && marks.forEach(m => m.previewRotation(v))})
    // Distance du texte au trait (motif, segment, #458)
    const textGap = withBorder && marks.every(m => m.hasTextGap) && new RangeField({min: 0, max: 60, value: marks[0].textGap, slider: false, onInput: v => v >= 0 && marks.forEach(m => m.previewTextGap(v))})
    const curveRows = [
        ...(curve ? [editorField(t('ui.panels.border.curve'), curve.elements)] : [])
      , editorField(t('ui.panels.border.rotation'), [...rotation.elements, DCreate('SPAN', {class: 'unit', text: t('ui.panels.border.degrees')})])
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
    // Style du texte (#469) : toute marque à texte
    const textStyle = colorText && textStyleChoice(marks)
    const btnDefault = DCreate('BUTTON', {text: t('ui.panels.border.default')})
    listen(btnDefault, 'click', () => {
      if ( withBorder ) {
        mark.previewBorder({width: null, line: null, intensity: null, color: null})
        const cur = mark.border
        line.value  = cur.line
        width.value = cur.width
        intensity.value = cur.intensity
      }
      if ( text ) { marks.forEach(m => m.previewTextSize(null)) ; text.value = toExportPt(marks[0].textSize) }
      if ( textIntensity ) { marks.forEach(m => m.previewTextIntensity(null)) ; textIntensity.value = marks[0].textIntensity }
      if ( align ) { align.value = marks[0].defaultTextAlign ; previewAlign(null) ; alignReset = alignTouched = true }
      if ( pos ) { pos.value = marks[0].defaultNamePos ; previewPos(null) }
      if ( sidesBox ) { marks.forEach(m => m.previewNaturalSides()) ; sidesBox.refresh() }
      if ( curve ) { marks.forEach(m => m.previewCurve(null)) ; curve.value = 0 }
      marks.forEach(m => m.previewRotation(null)) ; rotation.value = 0
      if ( textGap ) { marks.forEach(m => m.previewTextGap(null)) ; textGap.value = 0 }
      textStyle && textStyle.reset()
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
      textStyle && textStyle.confirm()
      marks.forEach(m => { curve && m.confirmCurve() ; m.confirmRotation() ; textGap && m.confirmTextGap() })
      // (« Valeur par défaut » : alignement d'origine de chaque marque)
      align && alignTouched && marks.forEach(m => {
        const v = alignReset ? null : align.value
        !v || v == m.defaultTextAlign ? delete m.data.align : (m.data.align = v)
        setModified()
      })
      pos && marks.forEach(m => { pos.value == m.defaultNamePos ? delete m.data.name_pos : (m.data.name_pos = pos.value) ; setModified() })
      this.restoreAlign = null
      this.close()
    })
    // Aspects mémorisés (#435) : par type de marque (toutes les marques
    // éditées du même type), menu en haut, « Mémoriser comme » en bas
    const aspectKey = withBorder && aspectKeyOf(marks)
    const current = () => {
      const m = marks[0], b = mark.border
      const a = {border: {width: Number(width.value), line: line.value, intensity: Number(intensity.value)}, sides: Object.assign({}, m.sides), rotation: m.rotation}
      const stroke = Object.assign({}, m.data.border, m.borderPreview).color
      stroke && (a.border.color = stroke)
      text && (a.text_size = m.textSize)
      cbText && m.textColor && (a.text_color = m.textColor)
      align && align.value && (a.align = align.value)
      pos && (a.name_pos = pos.value)
      curve && (a.curve = m.curve)
      textGap && (a.text_gap = m.textGap)
      textStyle && (a.text_style = textStyle.value)
      null == b && delete a.border
      return a
    }
    const applyAspect = (a) => {
      if ( a.border ) {
        mark.previewBorder({width: a.border.width, line: a.border.line, intensity: a.border.intensity, color: a.border.color || null})
        width.value = a.border.width ; line.value = a.border.line ; intensity.value = a.border.intensity
      }
      if ( a.sides && sidesBox ) { marks.forEach(m => SIDES.forEach(d => m.previewSide(d, !!a.sides[d]))) ; sidesBox.refresh() }
      if ( text && a.text_size ) { marks.forEach(m => m.previewTextSize(a.text_size)) ; text.value = toExportPt(a.text_size) }
      if ( cbText ) marks.forEach(m => m.previewTextColor(a.text_color || null))
      if ( withColor ) {
        picker.value = colorVal.value = a.text_color || (a.border && a.border.color) || '#000000'
        cbText && (cbText.input.checked = !!a.text_color || !(a.border && a.border.color))
        cbStroke && (cbStroke.input.checked = !!(a.border && a.border.color) || !a.text_color)
      }
      if ( align && a.align ) { align.value = a.align ; previewAlign(a.align) ; alignReset = false ; alignTouched = true }
      if ( pos && a.name_pos ) { pos.value = a.name_pos ; previewPos(a.name_pos) }
      if ( curve && null != a.curve ) { marks.forEach(m => m.previewCurve(a.curve)) ; curve.value = a.curve }
      if ( null != a.rotation ) { marks.forEach(m => m.previewRotation(a.rotation)) ; rotation.value = a.rotation }
      if ( textGap && null != a.text_gap ) { marks.forEach(m => m.previewTextGap(a.text_gap)) ; textGap.value = a.text_gap }
      if ( textStyle && a.text_style ) textStyle.value = a.text_style
    }
    let aspectsMenu = null, memoRow = null
    if ( aspectKey ) {
      aspectsMenu = DCreate('SELECT', {class: 'aspects-menu'})
      this.aspectsMenu = aspectsMenu
      const fill = () => {
        const all = this.aspects[aspectKey] || {}
        const names = Object.keys(all).sort((a, b) => a.localeCompare(b))
        aspectsMenu.innerHTML = ''
        aspectsMenu.appendChild(DCreate('OPTION', {value: '', text: t(`ui.panels.border.${names.length ? 'aspect_choose' : 'aspect_none'}`)}))
        names.forEach(n => aspectsMenu.appendChild(DCreate('OPTION', {value: n, text: n})))
        aspectsMenu.value = ''
      }
      this.aspects = {}
      fill()
      this.aspectsReady = invoke('aspects:get').then(all => { this.aspects = all || {} ; fill() }).catch(err => console.error(err))
      listen(aspectsMenu, 'change', () => {
        const a = (this.aspects[aspectKey] || {})[aspectsMenu.value]
        a && applyAspect(a)
        aspectsMenu.value = ''
      })
      const name  = DCreate('INPUT', {type: 'text', class: 'aspect-name', style: 'width:12em;'})
      const btnMemo = DCreate('BUTTON', {class: 'btn-memorize', text: t('ui.buttons.ok')})
      const memorize = async () => {
        const n = name.value.trim()
        if ( !n ) { panelMessage(this.panel, t('errors.aspect_name'), {error: true}) ; return name.focus() }
        const all = this.aspects[aspectKey] || {}
        if ( all[n] && !await invoke('aspects:confirmReplace', {name: n}) ) return name.select()
        this.aspects = Object.assign({}, this.aspects, {[aspectKey]: Object.assign({}, all, {[n]: current()})})
        try {
          await invoke('aspects:save', {aspects: this.aspects})
          panelMessage(this.panel, t('messages.aspect_saved', {name: n}))
          name.value = ''
        } catch(err) { panelMessage(this.panel, err.message || String(err), {error: true}) }
        fill()
      }
      listen(btnMemo, 'click', memorize)
      memoRow = editorField(t('ui.panels.border.aspect_memorize'), [name, btnMemo])
      memoRow.classList.add('aspect-memorize')
    }
    const panel = DCreate('DIV', {id: 'border_editor', inner: [
        DCreate('DIV', {class: 'rows', inner: [
            ...(aspectsMenu ? [aspectsMenu] : [])
          , ...(withBorder ? [
                editorField(t('ui.panels.border.intensity'), intensity.elements)
              , editorField(t('ui.panels.border.strokes'), [line, ...width.elements, sidesBox.obj])
              , ...curveRows
            ] : [])
          , ...(text ? [editorField(t('ui.panels.border.text'), [...text.elements, DCreate('SPAN', {class: 'unit', text: 'pt'})])] : [])
          // (sous le curseur de « Texte » quand il y en a un, #458)
          , ...(text && (textStyle || radios || posRadios || textGap) ? [textSubRows([
                // (style du texte : premier réglage sous la taille, #469)
                ...(textStyle ? [[t('ui.panels.border.style'), textStyle.elements]] : [])
              , ...(radios ? [[t('ui.panels.border.align'), radios]] : [])
              , ...(posRadios ? [[t('ui.panels.border.position'), posRadios]] : [])
              , ...(textGap ? [[t('ui.panels.border.text_gap'), [...textGap.elements, DCreate('SPAN', {class: 'unit', text: 'px'})]]] : [])
            ])] : [
                ...(radios ? [editorField(t('ui.panels.border.align'), radios)] : [])
              , ...(posRadios ? [editorField(t('ui.panels.border.position'), posRadios)] : [])
              , ...(textGap ? [editorField(t('ui.panels.border.text_gap'), [...textGap.elements, DCreate('SPAN', {class: 'unit', text: 'px'})])] : [])
            ])
          , ...(textIntensity ? [editorField(t('ui.panels.border.intensity'), textIntensity.elements)] : [])
          , ...(withBorder ? [] : curveRows)
          // (sans taille du texte : style seul, avant la couleur)
          , ...(!text && textStyle ? [editorField(t('ui.panels.border.style'), textStyle.elements)] : [])
          // (cases après la couleur qu'elles concernent, charte des panneaux)
          , ...(withColor ? [editorField(t('ui.panels.border.color'), [picker, colorVal, ...[cbText, cbStroke].filter(Boolean).map(cb => cb.label)])] : [])
          , buttonsRow(withBorder ? [btnDefault, toPrefsButton(() => this.toPrefs())] : [btnDefault])
          , ...(memoRow ? [memoRow] : [])
        ]})
      , DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnOk]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: t('ui.panels.border.aspect'), onClose: this.close.bind(this), target: marks.map(m => m.obj), messages: true})
    addThemeToHead(panel)
  }

  /**
   * Panneau « Aspect » des textes (#390) : police et taille (pt),
   * alignement, marges intérieures, pleine largeur, colonnes, traits
   * (type, épaisseur, côtés), couleur (texte, bords), intensité et
   * rotation. Aperçu aussitôt, gardé par « OK ».
   */
  openText(marks){
    this.marks = marks
    const m0 = marks[0]
    const B = (k) => t(`ui.panels.border.${k}`)
    const each = (fn) => marks.forEach(fn)
    const span = (text, cls) => DCreate('SPAN', {text, class: cls || ''})
    // Police : celle de la marque, polices de l'analyse puis du système
    const fontOf = m => m.data.font || getComputedStyle(m.contentSpan).fontFamily.split(',')[0].replace(/["']/g, '').trim()
    const font = DCreate('SELECT', {class: 'font-menu'})
    const fillFonts = (families) => {
      const cur = fontOf(m0)
      font.innerHTML = ''
      const own = Fonts.analyse.map(f => f.family)
      const all = [...own, ...families.filter(f => !own.includes(f))]
      all.includes(cur) || all.unshift(cur)
      all.forEach(f => font.appendChild(DCreate('OPTION', {value: f, text: f})))
      font.value = cur
    }
    fillFonts([])
    Fonts.systemFamilies().then(fams => this.marks === marks && fillFonts(fams))
    listen(font, 'change', () => each(m => m.previewTextLayout({font: font.value})))
    // Taille en points d'export (enregistrée en px de la table, #413)
    const size = new RangeField({min: FONT_PT_MIN, max: FONT_PT_MAX, step: 0.5, value: toExportPt(m0.textSize), slider: false, onInput: v => v > 0 && each(m => m.previewTextSize(fromExportPt(v)))})
    // Alignement
    const ALIGNS = ['left', 'center', 'right', 'justify']
    let alignValue = m0.textAlign, alignTouched = false
    const previewAlign = v => each(m => ALIGNS.forEach(a => m.spanContent.classList.toggle(a, a == (v || m.defaultTextAlign))))
    const radios = ALIGNS.map(v => alignChoice(v, v == alignValue, () => { alignValue = v ; alignTouched = true ; previewAlign(v) }))
    this.restoreAlign = () => each(m => ALIGNS.forEach(a => m.spanContent.classList.toggle(a, a == m.textAlign)))
    // Marges intérieures (px) : haut, droite, bas, gauche (charte : un
    // seul « < » et « > » pour le champ actif)
    const cs0 = getComputedStyle(m0.contentSpan)
    const padding0 = AMark.paddingsOf(m0.data.padding) || ['Top', 'Right', 'Bottom', 'Left'].map(k => Math.round(parseFloat(cs0[`padding${k}`]) || 0))
    const padding = new MultiField({names: ['top', 'right', 'bottom', 'left'].map(k => B(`side_${k}`)), values: padding0, min: 0, max: 300, onInput: vs => each(m => m.previewTextLayout({padding: vs}))})
    // Pleine largeur (marges de la page d'export en gris)
    const cb = (text, checked, cls) => {
      const input = DCreate('INPUT', {type: 'checkbox', class: cls || ''})
      input.checked = !!checked
      return {input, label: DCreate('LABEL', {class: 'color-choice', inner: [input, span(text)]})}
    }
    const full = cb(B('full_width'), m0.isFullWidth, 'full-width')
    listen(full.input, 'change', () => each(m => m.previewTextLayout({full_width: full.input.checked})))
    // Colonnes et gouttière (px)
    // (valeurs affichées : réglage propre, sinon préférences des textes longs, #531)
    const prefCols = () => m0.isLongText ? Number(Preferences.get('long_text_columns')) || 1 : 1
    const prefGutter = () => m0.isLongText && null != Preferences.get('long_text_gutter') ? Number(Preferences.get('long_text_gutter')) : 20
    const columns = new RangeField({min: 1, max: 12, value: Number(m0.data.columns) || prefCols(), slider: false, onInput: v => v >= 1 && each(m => m.previewTextLayout({columns: v}))})
    const gutter  = new RangeField({min: 0, max: 200, value: null != m0.data.gutter ? Number(m0.data.gutter) : prefGutter(), slider: false, onInput: v => v >= 0 && each(m => m.previewTextLayout({gutter: v}))})
    // Traits : type, épaisseur (px), côtés
    const st = m0.border
    const line = DCreate('SELECT', {inner: LINE_TYPES.map(v => DCreate('OPTION', {value: v, text: t('ui.panels.liaison.lines')[v]}))})
    line.value = st.line
    listen(line, 'change', () => each(m => m.previewBorder({line: line.value})))
    // (curseurs dans les onglets « Traits » et « Divers », #490)
    const width = new RangeField({min: 0, max: 20, value: st.width, slider: true, onInput: v => v >= 0 && each(m => m.previewBorder({width: v}))})
    // Intensité des traits (#491)
    const strokeIntensity = new RangeField({min: 0, max: 100, value: st.intensity, onInput: v => v >= 0 && v <= 100 && each(m => m.previewBorder({intensity: v}))})
    const sidesBox = this.buildSidesBox(marks)
    // Couleur : texte et/ou bords
    const textColor0 = m0.data.text_color, strokeColor0 = m0.data.border && m0.data.border.color
    const picker   = DCreate('INPUT', {type: 'color', class: 'color-picker', value: textColor0 || strokeColor0 || '#000000'})
    const colorVal = DCreate('INPUT', {type: 'text', class: 'color-value', value: picker.value})
    const noColor = !textColor0 && !strokeColor0
    const cbText   = cb(B('color_text'), noColor || !!textColor0, 'color-text')
    const cbStroke = cb(B('color_borders'), noColor || !!strokeColor0, 'color-stroke')
    let colorTouched = false
    const applyColor = () => {
      if ( !colorTouched ) return
      const c = picker.value
      each(m => { m.previewTextColor(cbText.input.checked ? c : null) ; m.previewBorder({color: cbStroke.input.checked ? c : null}) })
    }
    listen(picker, 'input', () => { colorVal.value = picker.value ; colorTouched = true ; applyColor() })
    listen(colorVal, 'input', () => { const h = (colorVal.value.trim().match(/^#[0-9a-f]{6}$/i) || [])[0] ; if ( h ) { picker.value = h.toLowerCase() ; colorTouched = true ; applyColor() } })
    ;[cbText, cbStroke].forEach(c => listen(c.input, 'change', () => { colorTouched = true ; applyColor() }))
    // Intensité du texte (traits : onglet « Traits », #491) et rotation
    const intensity = new RangeField({min: 0, max: 100, value: m0.textIntensity, onInput: v => v >= 0 && v <= 100 && each(m => m.previewTextIntensity(v))})
    const rotation  = new RangeField({min: -90, max: 90, value: m0.rotation, onInput: v => v >= -90 && v <= 90 && each(m => m.previewRotation(v))})
    // Style du texte (#469)
    const textStyle = textStyleChoice(marks)
    // Valeurs par défaut
    const btnDefault = DCreate('BUTTON', {class: 'btn-defaults', text: B('default')})
    listen(btnDefault, 'click', () => {
      textStyle.reset()
      each(m => {
        m.previewTextLayout({font: null, padding: null, columns: null, gutter: null, full_width: null})
        m.previewTextSize(null) ; m.previewTextIntensity(null) ; m.previewTextColor(null) ; m.previewRotation(null)
        m.previewBorder({width: null, line: null, intensity: null, color: null})
        m.previewNaturalSides()
      })
      fillFonts(this._families || [])
      size.value = toExportPt(m0.textSize)
      alignValue = m0.defaultTextAlign ; alignTouched = true ; previewAlign(null)
      radios.forEach(r => { const i = r.querySelector('input') ; i.checked = i.value == alignValue })
      { const c = getComputedStyle(m0.contentSpan) ; padding.values = ['Top', 'Right', 'Bottom', 'Left'].map(k => Math.round(parseFloat(c[`padding${k}`]) || 0)) }
      full.input.checked = !!(m0.isLongText && Preferences.get('long_text_full_width'))
      columns.value = prefCols() ; gutter.value = prefGutter()
      const b = m0.border ; line.value = b.line ; width.value = b.width
      sidesBox.refresh()
      picker.value = colorVal.value = '#000000'
      cbText.input.checked = cbStroke.input.checked = true
      colorTouched = false
      intensity.value = m0.textIntensity ; strokeIntensity.value = m0.border.intensity ; rotation.value = 0
    })
    Fonts.systemFamilies().then(fams => this._families = fams)
    const btnPrefs = toPrefsButton(() => this.textToPrefs(fromExportPt(size.value), {font: font.value, align: alignValue, padding: padding.values, columns: columns.value, gutter: gutter.value, line: line.value, border: width.value, color: picker.value, intensity: intensity.value, border_intensity: strokeIntensity.value, style: textStyle.value.join(' '), full_width: full.input.checked, sides: Object.entries(m0.sides).filter(([, on]) => on).map(([d]) => d).join(' ')}))
    // Texte long : feuille de styles de l'analyse (#397)
    const btnStyles = marks.every(m => m.isLongText) && DCreate('BUTTON', {class: 'btn-styles', text: t('ui.text_styles.button')})
    btnStyles && listen(btnStyles, 'click', () => TextStyles.open())
    const btnCancel = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.renounce'), style: 'float:left;'})
    const btnOk     = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.ok')})
    listen(btnCancel, 'click', this.close.bind(this))
    listen(btnOk, 'click', () => {
      each(m => {
        m.confirmTextLayout() ; m.confirmTextSize() ; m.confirmTextIntensity() ; m.confirmTextColor()
        m.confirmRotation() ; m.confirmBorder() ; m.confirmSides() ; m.confirmTextStyle()
        if ( alignTouched ) { alignValue == m.defaultTextAlign ? delete m.data.align : (m.data.align = alignValue) ; setModified() }
      })
      this.restoreAlign = null
      this.close()
    })
    // Onglets (Texte, Disposition, Traits, Divers)
    const rows = (...rs) => DCreate('DIV', {class: 'rows', inner: rs})
    const tabs = new Tabs([
        {id: 'text', name: B('text'), inner: [rows(
            editorField('', [font, ...size.elements, span('pt', 'unit')])
          , editorField('', textStyle.elements)
          , editorField('', radios)
          , editorField('', [picker, colorVal, cbText.label, cbStroke.label])
        )]}
      , {id: 'layout', name: B('layout'), cls: 'labels-left', inner: [rows(
            editorField(B('full_width'), [full.input])
          , (r => { r.classList.add('names-row') ; return r })(editorField(B('columns'), [...columns.elements, namedValue(B('gutter'), gutter.stepper), span('px', 'unit')]))
          // (marges : toute la largeur, « marges » en petit au niveau des
          // noms des valeurs)
          , DCreate('DIV', {class: 'row full names-row', inner: [DCreate('DIV', {class: 'fields', inner: [(v => { v.firstChild.classList.add('as-label') ; return v })(namedValue(B('margins'), DCreate('SPAN', {class: 'name-spacer'}))), padding.obj, span('px', 'unit')]})]})
        )]}
      , {id: 'strokes', name: B('strokes'), inner: [rows(
            editorField(B('stroke_line'), [line])
          , editorField(B('sides'), [sidesBox.obj])
          , editorField(B('stroke_width'), [...width.elements, span('px', 'unit')])
          , editorField(B('intensity'), strokeIntensity.elements)
        )]}
      , {id: 'misc', name: B('misc'), inner: [rows(
            editorField(B('intensity'), intensity.elements)
          , editorField(B('rotation'), [...rotation.elements, span(B('degrees'), 'unit')])
        )]}
    ], {selected: BorderEditorClass.textTab, onChange: id => BorderEditorClass.textTab = id})
    const panel = DCreate('DIV', {id: 'border_editor', class: 'text-aspect', inner: [
        tabs.obj
      , rows(buttonsRow([...(btnStyles ? [btnStyles] : []), btnDefault, btnPrefs]))
      , DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnOk]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title: B('aspect'), onClose: this.close.bind(this), target: marks.map(m => m.obj), messages: true})
    addThemeToHead(panel)
  }

  /**
   * « Définir comme préférence » des textes : taille (px) devenue celle
   * des préférences de leur taille (Gros, Moyen…)
   */
  async textToPrefs(sizePx, values = {}){
    if ( !(sizePx > 0) ) return
    // Textes longs : tous les réglages deviennent ceux de la section
    // « Textes longs » des préférences (#390)
    if ( this.marks.every(m => m.isLongText) ) {
      const pads = values.padding || [0, 0, 0, 0]
      const set = {
          font: values.font, size: Math.round(sizePx * 0.75 * 100) / 100, align: values.align
        , padding: pads.every(v => v == pads[0]) ? pads[0] : pads.join(' ')
        , columns: values.columns, gutter: values.gutter, line: values.line, border: values.border
        , color: String(values.color || '#000000').replace(/^#/, '').toUpperCase()
        // (#516 : tout l'aspect, sauf la rotation)
        , intensity: values.intensity, border_intensity: values.border_intensity, style: values.style
        , full_width: values.full_width, sides: values.sides
      }
      Object.entries(set).forEach(([k, v]) => { if ( undefined === v ) return ; Preferences.set(`long_text_${k}`, v) ; Preferences.saveData(`long_text_${k}`, v) })
      PreferencesPanel.updateStylesInHead()
      PreferencesPanel.refreshLongTextRows()
      this.marks.forEach(m => { m.previewTextSize(null) ; m.previewTextLayout({font: null, padding: null, columns: null, gutter: null, full_width: null}) ; m.previewBorder({width: null, line: null, color: null, intensity: null}) ; m.previewTextColor(null) ; m.previewTextIntensity(null) ; m.previewTextStyle(null) ; m.previewNaturalSides() })
      return panelMessage(this.panel, t('messages.long_text_to_prefs'))
    }
    const keys = [...new Set(this.marks.map(m => /^size[1-4]$/.test(m.subtype) && `marque_texte_size_${m.subtype.slice(4)}`).filter(Boolean))]
    for ( const key of keys ) {
      // (« Moyen » identique aux textes longs : sa taille propre, #547)
      if ( key == 'marque_texte_size_2' && Preferences.get('marque_texte_same_long') ) { Preferences.set('marque_texte_same_long', false) ; Preferences.saveData('marque_texte_same_long', false) }
      const old = Preferences.get(key)
      const v = Math.round(sizePx * 100) / 100
      Preferences.set(key, v)
      Preferences.saveData(key, v)
      await PreferencesPanel.apply(key, old)
    }
    // (règles des textes, section « Textes » des préférences, #547)
    PreferencesPanel.updateStylesInHead()
    PreferencesPanel.refreshTextRows()
    this.marks && this.marks.forEach(m => m.previewTextSize(null))
    panelMessage(this.panel, t('messages.text_size_to_prefs'))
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

  /**
   * « → préfs » : épaisseur et intensité réglées devenues celles des
   * préférences de chaque type des marques éditées, appliquées aux marques
   * de ce type sans valeur propre (cf. PreferencesPanel#applyBorder) ;
   * les marques éditées suivent désormais les préférences
   */
  async toPrefs(){
    const values = {width: this.width.value, intensity: this.intensity.value}
    if ( !(values.width >= 0) || !(values.intensity >= 0 && values.intensity <= 100) ) return
    for ( const prop of ['width', 'intensity'] ) {
      const keys = [...new Set(this.marks.map(m => m.borderPrefKeyOf(prop)))]
      for ( const key of keys ) {
        const old = Preferences.get(key)
        Preferences.set(key, values[prop])
        Preferences.saveData(key, values[prop])
        await PreferencesPanel.applyBorder(key, old)
      }
    }
    // (marques éditées : désormais la préférence, sans valeur propre)
    this.marks && this.marks.forEach(m => { m.previewBorder({width: null, intensity: null}) ; ['width', 'intensity'].forEach(p => m.data.border && null != m.data.border[p] && m.resetBorder(p)) })
    this.marks && this.marks.length && setModified()
    panelMessage(this.panel, t('messages.border_to_prefs'))
  }

  // Fermeture sans OK (Renoncer, croix…) : les marques reprennent leurs
  // bords
  close(){
    this.marks && this.marks.forEach(m => { m.borderTarget && m.cancelBorder() ; m.borderTarget && m.cancelSides() ; m.cancelTextSize() ; m.cancelTextIntensity() ; m.cancelTextColor() ; m.cancelCurve() ; m.cancelRotation() ; m.cancelTextGap() ; m.cancelTextLayout() ; m.cancelTextStyle() })
    this.restoreAlign && this.restoreAlign()
    this.restoreAlign = null
    this.panel && this.panel.remove()
    this.panel = null
    this.marks = null
  }
}

export const BorderEditor = new BorderEditorClass()

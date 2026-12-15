import { DCreate, DGet, listen } from './dom.js'
import { TextStyles } from './TextStyles.js'
import { Fonts } from './Fonts.js'
import { RangeField } from './RangeField.js'
import { Tabs } from './Tabs.js'
import { PageLayoutSchema, lineHeightMm, DEFAULT_HF_STYLE } from './PageLayoutSchema.js'
import { invoke, analyseUrl } from './api.js'
import { t } from './i18n.js'
import { message, erreur } from './lib/Message.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { Preferences, pref } from './Preferences.js'
import { EXPORT_PAGE_PREFS } from './Preferences_AppData.js'
import { PreferencesPanel } from './PreferencesPanel.js'
import { Analyse } from './Analyse.js'
import { AObjet } from './AObjet.js'
import { Systeme } from './Systeme.js'
import { TYPES_NOTES } from './Constants.js'
import { EXPORT_THEMES, exportTheme } from './export_themes/index.js'
import { Forme } from './Forme.js'
import { Liaison } from './Liaison.js'
import { FormeBuilder } from './FormeBuilder.js'
import { Pagination } from './Pagination.js'
import { emit } from './events.js'
import { CreditsPanel } from './CreditsPanel.js'
import { INCLUDE_REG } from './Variables.js'
import { Credits } from './Credits.js'
/**

  Exporter
  --------
  Export de l'analyse en PDF (cf. main/exportPdf.js) et en SVG.

  PDF : une page unique (lecture à l'écran) ou des pages de taille fixe
  (livre). SVG : toujours un fichier par page de taille fixe, avec des
  formes SVG natives (cadres, traits, textes, images) pour les logiciels
  de mise en page.

  Les pages sont coupées dans les blancs entre les éléments de la table
  (entre les systèmes), sauf élément plus haut qu'une page.

  Taille des pages : format courant ou taille personnalisée (préférences
  de l'analyse export_page_*, en mm).

*/
const PX_PER_MM   = 96 / 25.4
// Entêtes et pieds de page (#476) : police, taille (pt), couleur
// Style d'une portion d'entête / de pied de page (#476) : CSS (PDF) et
// attributs SVG
const hfFont = st => `'${String(st.font).replace(/'/g, '')}', Georgia, serif`
const hfCss = st => `font-family:${hfFont(st)};font-size:${st.size}pt;color:${st.color};font-style:${st.style.includes('italic') ? 'italic' : 'normal'};font-weight:${st.style.includes('bold') ? 'bold' : 'normal'};text-decoration:${st.style.includes('underline') ? 'underline' : 'none'};`
const hfSvgAttrs = st => `font-family="${hfFont(st).replace(/'/g, '&apos;')}" font-size="${Math.round(st.size * 25.4 / 72 * 1000) / 1000}" fill="${st.color}"${st.style.includes('italic') ? ' font-style="italic"' : ''}${st.style.includes('bold') ? ' font-weight="bold"' : ''}${st.style.includes('underline') ? ' text-decoration="underline"' : ''}`
// Marque de la nomenclature : « {nomenclature} », « {nomenclature
// no-num} », « {nomenclature num} » (#449, #476)
const NOMENCLATURE_RE = /\{nomenclature(?:\s+(no-num|num))?\}/i
const PAD         = 10      // blanc (px) au-dessus et au-dessous du contenu
const MAX_PDF_MM  = 5080    // taille maximale d'une page PDF (200 pouces)
const EXCLUDED    = '.ui-resizable-handle, .lia-hit'
const UI_CLASSES  = ['selected', 'locked', 'chord-overlap']
// Polices de l'application, incluses dans les fichiers SVG
const APP_FONTS   = [
    {family: 'PhilNote', weight: 'normal', file: 'PhilNote7-Regular.otf'}
  , {family: 'PhilNote', weight: 'bold',   file: 'PhilNote2-Bold.otf'}
  , {family: 'PhilNoteIt', weight: 'normal', file: 'PhilNote7-it.otf'}
  , {family: 'PhilNoteUs', weight: 'normal', file: 'PhilNote7-us.otf'}
]

// Formats de page courants (mm, portrait)
const PAGE_FORMATS = {
    A3:         [297, 420]
  , A4:         [210, 297]
  , A5:         [148, 210]
  , A6:         [105, 148]
  , B4:         [250, 353]
  , B5:         [176, 250]
  , letter:     [215.9, 279.4]
  , legal:      [215.9, 355.6]
  , tabloid:    [279.4, 431.8]
  , executive:  [184.2, 266.7]
}

// Formats d'export
const EXPORT_TYPES = ['pdf', 'svg', 'html']
// Types de document (#241) : « Normal (type KDP) », « Imprimeur »
const EXPORT_DOCUMENTS = ['normal', 'printer']

/*
  HIRONDELLES (document pour imprimeur) : la page (format choisi, ligne de
  coupe) est entourée d'une bande de CROP_ZONE_MM où, à chaque coin, deux
  traits prolongent ses bords, à CROP_OFFSET_MM de la ligne de coupe.
*/
const CROP_ZONE_MM   = 10
const CROP_OFFSET_MM = 3
const CROP_LENGTH_MM = 6
const CROP_STROKE_MM = 0.1

// Traits des hirondelles d'une page coupée à +width+ × +height+ mm, dans
// une page agrandie de +crop+ mm de chaque côté : [[x1, y1, x2, y2]…] en mm
export function cropMarks(width, height, crop){
  const lines = []
  const near = CROP_OFFSET_MM, far = CROP_OFFSET_MM + CROP_LENGTH_MM
  for ( const [x, dx] of [[crop, -1], [crop + width, 1]] ) {
    for ( const [y, dy] of [[crop, -1], [crop + height, 1]] ) {
      lines.push([x + dx * near, y, x + dx * far, y]) // bord horizontal prolongé
      lines.push([x, y + dy * near, x, y + dy * far]) // bord vertical prolongé
    }
  }
  return lines
}
function cropMarksLines(width, height, crop){
  return `<g class="crop-marks" stroke="#000" stroke-width="${CROP_STROKE_MM}" fill="none">${
    cropMarks(width, height, crop).map(([x1, y1, x2, y2]) => `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}"/>`).join('')
  }</g>`
}
function cropMarksSvg(width, height, crop, style){
  const W = width + 2 * crop, H = height + 2 * crop
  return `<svg xmlns="http://www.w3.org/2000/svg" style="${style}" width="${num(W)}mm" height="${num(H)}mm" viewBox="0 0 ${num(W)} ${num(H)}">${cropMarksLines(width, height, crop)}</svg>`
}

// Unités de la taille personnalisée (en mm)
const UNITS = {mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6}
const toMm   = (v, unit) => v * UNITS[unit]
const fromMm = (v, unit) => Math.round(v / UNITS[unit] * 100) / 100
const decimal = (n) => String(n).replace('.', t('ui.decimal_separator'))
// Hauteur d'une délimitation (« 10 mm », « 1,5 cm », « 20 pt »…, mm par
// défaut) en mm, ou null
export const heightMm = (text) => {
  const m = String(text || '').trim().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(mm|cm|in|pt|pc)?$/)
  return m ? Number(m[1]) * UNITS[m[2] || 'mm'] : null
}
// Texte de la hauteur +mm+ d'une délimitation, dans l'unité du texte
// +text+ (mm par défaut)
export const heightText = (mm, text) => {
  const m = String(text || '').trim().match(/(mm|cm|in|pt|pc)$/)
  const unit = m ? m[1] : 'mm'
  const v = mm / UNITS[unit]
  return `${decimal(Math.round(v * (unit == 'mm' || unit == 'pt' ? 1 : 10)) / (unit == 'mm' || unit == 'pt' ? 1 : 10))} ${unit}`
}
/**
 * Marges de la page d'export (#342) : une valeur (toutes), deux
 * (haut et bas, gauche et droite) ou quatre (haut, droite, bas,
 * gauche), séparées par des espaces (virgule : décimale)
 * @return [haut, droite, bas, gauche], ou null (valeur incorrecte)
 */
export function parseMargins(str){
  const vals = String(str ?? '').trim().split(/\s+/).filter(Boolean).map(v => Number(v.replace(',', '.')))
  if ( !vals.length || vals.some(v => !(v >= 0)) ) return null
  switch(vals.length){
    case 1: return [vals[0], vals[0], vals[0], vals[0]]
    case 2: return [vals[0], vals[1], vals[0], vals[1]]
    case 4: return vals
    default: return null
  }
}
/**
 * Marges {top, right, bottom, left} (mm) de +v+ : nombre (toutes),
 * texte (cf. parseMargins), objet
 */
export function marginsOf(v){
  if ( v && typeof v == 'object' ) return {top: v.top || 0, right: v.right || 0, bottom: v.bottom || 0, left: v.left || 0}
  const m = parseMargins(v) || [0, 0, 0, 0]
  return {top: m[0], right: m[1], bottom: m[2], left: m[3]}
}
/**
 * Marges de la page +index+ (0 : première) : double page (#390), gauche
 * = intérieure sur les pages impaires (recto, à droite du livre ouvert),
 * inversées sur les pages paires (verso)
 */
export function pageMargins(layout, index){
  const m = marginsOf(layout.margin)
  return layout.double && index % 2 == 1 ? Object.assign({}, m, {left: m.right, right: m.left}) : m
}
/**
 * Entêtes et pieds de page (#476) : portions [gauche, centre, droite] de
 * l'entête et du pied de page, recto et verso (double page), style de
 * chaque portion (police, taille en pt, style, couleur), distance de
 * l'entête au haut de la page et du pied au bas de la page (mm, null :
 * centrés dans leur marge), pages non numérotées
 */
export const HF_KEYS = ['header', 'header_verso', 'footer', 'footer_verso']
export function headersFromPrefs(){
  let data = {}
  try { data = JSON.parse(pref('export_headers') || '{}') || {} } catch(err) { data = {} }
  const res = Object.fromEntries(HF_KEYS.map(k => [k, [0, 1, 2].map(i => String((data[k] || [])[i] ?? ''))]))
  const stOf = (st) => {
    st = st && typeof st == 'object' ? st : {}
    return {
        font:  String(st.font || DEFAULT_HF_STYLE.font)
      , size:  Number(st.size) > 0 ? Number(st.size) : DEFAULT_HF_STYLE.size
      , style: Array.isArray(st.style) ? st.style.filter(v => ['italic', 'bold', 'underline'].includes(v)) : []
      , color: /^#[0-9a-f]{6}$/i.test(String(st.color)) ? st.color : DEFAULT_HF_STYLE.color
    }
  }
  const styles = Object.fromEntries(['header', 'footer'].map(z => [z, Object.fromEntries(['recto', 'verso'].map(sd => [sd, [0, 1, 2].map(i => stOf(((data.styles || {})[z] || {})[sd] && data.styles[z][sd][i]))]))]))
  const offset = v => Number.isFinite(Number(v)) && null !== v && '' !== v && undefined !== v ? Number(v) : null
  return Object.assign(res, {
      styles
    , headerOffset: offset(data.header_offset)
    , footerOffset: offset(data.footer_offset)
    , noNumBlank:    pref('export_no_num_blank') !== false
    , noNumLiminary: pref('export_no_num_liminary') !== false
    , noNumToc:      pref('export_no_num_toc') !== false
    , noNumNomenclature: data.no_num_nomenclature === true
  })
}
/**
 * Texte d'une portion : marques {p} (page), {P} (nombre de pages), {m}
 * {M} (première et dernière mesures de la page), {s} {S} (premier et
 * dernier systèmes de la page), {T} {C} {A} (titre de la pièce,
 * compositeur, analyste, #482) remplacées par +info+
 */
export function hfText(str, info){
  return String(str || '').replace(/\{([pPmMsSTCA])\}/g, (all, k) => {
    const v = info[k]
    return null === v || undefined === v ? '' : String(v)
  })
}

/**
 * Réglages de l'export enregistrés (mode livre) : ceux que prendrait le
 * panneau d'export (page, marges, double page, blancs, numéros remontés,
 * thème), cf. Pagination
 */
export function exportOptionsFromPrefs(){
  let [width, height] = PAGE_FORMATS[pref('export_page_format')] || [Number(pref('export_page_width')), Number(pref('export_page_height'))]
  if ( (pref('export_page_orientation') == 'landscape') != (width > height) ) [width, height] = [height, width]
  return {
      mode: 'book', width, height
    , margin: marginsOf(pref('export_page_margin'))
    , double: !!pref('export_double_page')
    , gap: Number(pref('export_systems_gap'))
    , blanks: pref('export_blanks') !== false
    , measuresPosition: measuresPositionPref()
    , document: pref('export_document') || 'screen'
    , theme: pref('export_theme')
    , reduction: Number(pref('export_systems_reduction')) || 100
    , headers: headersFromPrefs()
    , liminary: liminaryFromPrefs()
  }
}
// Pages liminaires de l'export : page titre, faux-titre, copyright,
// nomenclature, table des matières (au début ou à la fin), page crédits
// (colophon, à la fin)
export const LIMINARY_KEYS = ['title', 'half', 'copyright', 'nomenclature', 'toc', 'credits']
export const TOC_POSITIONS = ['start', 'end']
export function liminaryFromPrefs(){
  const res = Object.fromEntries(LIMINARY_KEYS.map(k => [k, k == 'nomenclature' ? pref(`export_limin_${k}`) !== false : pref(`export_limin_${k}`) === true]))
  res.tocPosition = TOC_POSITIONS.includes(pref('export_toc_position')) ? pref('export_toc_position') : 'start'
  return res
}
// Position des numéros de mesure à l'export (menu « Numéros »)
export const MEASURES_POSITIONS = ['under_system', 'under_harmonies', 'over_system', 'over_chords', 'current', 'none']
export function measuresPositionPref(){
  const v = pref('export_measures_position')
  return MEASURES_POSITIONS.includes(v) ? v : 'under_harmonies'
}
// (+opts+ d'avant le menu : raiseMeasures)
export const measuresPositionOf = (opts) => opts.measuresPosition || (opts.raiseMeasures === false ? 'current' : 'under_harmonies')
const hMargins = (v) => { const m = marginsOf(v) ; return m.left + m.right }
const vMargins = (v) => { const m = marginsOf(v) ; return m.top + m.bottom }

/**
 * Mm (à l'export) par px de la table : taille de page enregistrée
 * (export_page_*, mode livre), largeur des systèmes sur la largeur
 * utile de la page
 */
export const mmPerTablePx = () => {
  let [w, h] = PAGE_FORMATS[pref('export_page_format')] || [Number(pref('export_page_width')), Number(pref('export_page_height'))]
  if ( (pref('export_page_orientation') == 'landscape') != (w > h) ) [w, h] = [h, w]
  return (w - hMargins(pref('export_page_margin'))) / Number(pref('systeme_width'))
}

/**
 * Largeur utile (mm) de la page d'export : taille de page enregistrée
 * (export_page_*) ou +opts+ ({width, height, margin} en mm, orientation
 * déjà appliquée), moins les marges
 */
export const pageUsefulWidthMm = (opts) => {
  if ( opts ) return opts.width - hMargins(opts.margin)
  let [w, h] = PAGE_FORMATS[pref('export_page_format')] || [Number(pref('export_page_width')), Number(pref('export_page_height'))]
  if ( (pref('export_page_orientation') == 'landscape') != (w > h) ) [w, h] = [h, w]
  return w - hMargins(pref('export_page_margin'))
}

// Système (index) d'un élément de la table (ou null)
function systemIndexOf(el){
  if ( el.id.startsWith('systeme-') ) return Number(el.id.split('-')[1])
  if ( el.dataset.sys ) return Number(el.dataset.sys)
  if ( el.id.startsWith('amark-') ) {
    // Système recalculé : celui mémorisé par la marque peut dater
    // d'avant le chargement des images des systèmes
    const ao = AObjet.get(Number(el.id.split('-')[1]))
    const sys = ao && Systeme.getSystemeAssociated(ao)
    return sys ? sys.index : null
  }
  return null
}

/**
 * Mesures exportées : « N-M », « N- » (de N à la fin), « -M » (de 1 à
 * M) ou « N ». Retourne [N, M] (M : Infinity pour la fin) ou null.
 */
function parseMeasures(str){
  const m = String(str).trim().match(/^(\d*)\s*(-?)\s*(\d*)$/)
  if ( !m || (m[1] == '' && m[3] == '') ) return null
  const from = m[1] == '' ? 1 : Number(m[1])
  const to   = m[3] == '' ? (m[2] ? Infinity : from) : Number(m[3])
  return from <= to ? [from, to] : null
}

/**
 * Index des systèmes (Set) qui contiennent les mesures +from+ à +to+ :
 * du système de la mesure +from+ (même si elle n'est pas au début du
 * système) à celui de la mesure +to+. Une mesure sans numéro est dans
 * le système du plus grand numéro qui la précède. null si aucun.
 */
function systemsOfMeasures([from, to]){
  const systems = Systeme.all
  const marks = Forme.measureMarks
    .map(m => ({number: m.number, sys: (m.mark.data && m.mark.data.line) ? Systeme.systemOfMeasure(m.mark) : Systeme.getSystemeAssociated(m.mark)}))
    .filter(m => m.sys)
  // Système de la mesure +n+ (position dans Systeme.all), ou -1
  const posOf = (n) => {
    const before = marks.filter(m => m.number <= n)
    if ( !before.length ) return -1
    const max = Math.max(...before.map(m => m.number))
    return Math.max(...before.filter(m => m.number == max).map(m => systems.indexOf(m.sys)))
  }
  const i0 = Math.max(0, posOf(from))
  const i1 = to == Infinity ? systems.length - 1 : posOf(to)
  if ( i1 < 0 || i1 < i0 || from > Math.max(...marks.map(m => m.number), -Infinity) ) return null
  return new Set(systems.slice(i0, i1 + 1).map(sys => sys.index))
}

class ExporterClass {

  /**
   * Panneau de l'export (menu « Analyse > Exporter… », ⌘E) : format
   * (PDF, SVG, HTML), taille des pages, distance entre les systèmes
   */
  ask(){
    if ( !Analyse.current ) return erreur(t('errors.no_analyse_to_export'))
    this.panel && this.panel.remove()
    const T = (k, v) => t(`ui.panels.export.${k}`, v)
    const row = (label, ...fields) => DCreate('DIV', {class: 'row', inner: [DCreate('LABEL', {text: label || ''}), DCreate('DIV', {class: 'fields', inner: fields})]})
    const section = (text) => DCreate('DIV', {class: 'row export-section', inner: [DCreate('DIV', {class: 'export-section-title', text})]})
    const check = (box, text, cls = '', extra = []) => DCreate('DIV', {class: `row ${cls}`, inner: [DCreate('LABEL'), DCreate('DIV', {class: 'fields', inner: [box, DCreate('LABEL', {for: box.id, text}), ...extra]})]})

    /* --- Onglet « Fichier » --- */

    const selType = DCreate('SELECT', {id: 'export_type', inner: EXPORT_TYPES.map(type => DCreate('OPTION', {value: type, text: T(`types.${type}`)}))})
    selType.value = EXPORT_TYPES.includes(pref('export_type')) ? pref('export_type') : 'pdf'
    // Type de document : normal (type KDP) ou pour imprimeur (hirondelles)
    const selDocument = DCreate('SELECT', {id: 'export_document', inner: EXPORT_DOCUMENTS.map(d => DCreate('OPTION', {value: d, text: T(`documents.${d}`)}))})
    selDocument.value = EXPORT_DOCUMENTS.includes(pref('export_document')) ? pref('export_document') : 'normal'
    // Thème de la sortie (nomenclature…, #255)
    const selTheme = DCreate('SELECT', {id: 'export_theme', inner: EXPORT_THEMES.map(th => DCreate('OPTION', {value: th.id, text: t(`ui.export_themes.${th.id}`)}))})
    selTheme.value = exportTheme(pref('export_theme')).id
    // Page unique (écran) ou fixe (livre)
    const radio = (value, checked) => {
      const input = DCreate('INPUT', {type: 'radio', name: 'export_mode', id: `export_mode_${value}`, value})
      input.checked = checked
      return DCreate('DIV', {inner: [input, DCreate('LABEL', {for: input.id, text: ' ' + T(`mode_${value}`)})]})
    }
    // Export en couleur (#247) : case accessible seulement quand des
    // éléments sont en couleur (cf. detectColors)
    const colorBox = DCreate('INPUT', {type: 'checkbox', id: 'export_color'})
    colorBox.checked = !!pref('export_color')
    // Réduire la taille du PDF (#367) : case accessible seulement si
    // Ghostscript est présent (cf. main/pdfReduce.js)
    const reduceBox = DCreate('INPUT', {type: 'checkbox', id: 'export_reduce', disabled: 'disabled'})
    reduceBox.checked = !!pref('export_reduce')
    // Réduire les blancs (#385) : case, et hauteur maximale (préférence
    // export_systems_gap, en pt), non modifiable ici
    const blanksBox = DCreate('INPUT', {type: 'checkbox', id: 'export_blanks'})
    blanksBox.checked = false !== pref('export_blanks')
    const blanksMax = DCreate('SPAN', {class: 'export-blanks-max'})
    // Mesures exportées
    const measuresRadio = (value, checked) => {
      const input = DCreate('INPUT', {type: 'radio', name: 'export_measures', id: `export_measures_${value}`, value})
      input.checked = checked
      return [input, DCreate('LABEL', {for: input.id, text: ' ' + T(`measures_${value}`) + ' '})]
    }
    const measuresField = DCreate('INPUT', {type: 'text', id: 'export_measures_range', style: 'width:80px;'})
    ;['focus', 'input'].forEach(ev => listen(measuresField, ev, () => DGet('#export_measures_some', panel).checked = true))
    // Numéros de mesure : position (cf. Stage#placeMeasures)
    const selPosition = DCreate('SELECT', {id: 'export_measures_position', inner: MEASURES_POSITIONS.map(v => DCreate('OPTION', {value: v, text: T(`positions.${v}`)}))})
    selPosition.value = measuresPositionPref()
    // Numérotation des pages : pages numérotées (cases)
    const hf0 = headersFromPrefs()
    const numBox = (key, numbered) => {
      const b = DCreate('INPUT', {type: 'checkbox', id: `export_num_${key}`})
      b.checked = numbered
      return DCreate('DIV', {class: 'num-choice', inner: [b, DCreate('LABEL', {for: b.id, text: T(`num_${key}`)})]})
    }
    const NUM_KEYS = {blank: 'noNumBlank', liminary: 'noNumLiminary', toc: 'noNumToc', nomenclature: 'noNumNomenclature'}
    const numBoxes = Object.entries(NUM_KEYS).map(([k, flag]) => numBox(k, !hf0[flag]))
    // Pages liminaires : thème, pages produites (cases), position de la
    // table des matières, bouton « Crédits… » (titre de la section)
    const lim0 = liminaryFromPrefs()
    const liminBoxes = {}
    const liminBox = (key) => {
      const b = DCreate('INPUT', {type: 'checkbox', id: `export_limin_${key}`})
      b.checked = !!lim0[key]
      liminBoxes[key] = b
      return DCreate('DIV', {class: 'num-choice', inner: [b, DCreate('LABEL', {for: b.id, text: T(`limin_${key}`)})]})
    }
    const selTocPos = DCreate('SELECT', {id: 'export_toc_position', inner: TOC_POSITIONS.map(v => DCreate('OPTION', {value: v, text: T(`toc_${v}`)}))})
    selTocPos.value = lim0.tocPosition
    const tocPosLine = DCreate('DIV', {class: 'num-choice export-toc-position', inner: [DCreate('SPAN', {text: T('toc_position')}), selTocPos]})
    const btnCredits = DCreate('BUTTON', {type: 'button', id: 'export_credits', text: T('credits_button')})
    listen(btnCredits, 'click', (e) => { e.stopPropagation() ; CreditsPanel.open() })
    const liminChoices = [liminBox('title'), liminBox('half'), liminBox('copyright'), liminBox('nomenclature'), liminBox('toc'), tocPosLine, liminBox('credits')]
    const updateLiminary = () => {
      selTocPos.disabled = !liminBoxes.toc.checked
      tocPosLine.classList.toggle('disabled', selTocPos.disabled)
      btnCredits.disabled = !['title', 'copyright', 'credits'].some(k => liminBoxes[k].checked)
    }
    Object.values(liminBoxes).forEach(b => listen(b, 'change', updateLiminary))
    updateLiminary()
    const colFile = DCreate('DIV', {class: 'rows export-col', inner: [
        section(T('sec_file'))
      , DCreate('DIV', {class: 'row export-type-row', inner: [DCreate('LABEL', {text: T('type')}), DCreate('DIV', {class: 'fields', inner: [selType]})]})
      , row(T('document'), selDocument)
      , DCreate('DIV', {class: 'row pdf-only export-mode-row', inner: [DCreate('LABEL', {text: T('page')}), DCreate('DIV', {class: 'fields column', inner: [radio('page', false), radio('book', true)]})]})
      , section(T('sec_options'))
      , check(colorBox, T('color'), 'export-color-row')
      , check(reduceBox, T('reduce'), 'pdf-only export-reduce-row disabled')
      , check(blanksBox, T('blanks'), 'export-blanks-row', [blanksMax])
      // (sous « Options », #485)
      , section(T('sec_numbering'))
      , DCreate('DIV', {class: 'row export-num-row', inner: [DCreate('LABEL', {text: T('number_pages')}), DCreate('DIV', {class: 'fields column', inner: numBoxes})]})
    ]})
    const colNums = DCreate('DIV', {class: 'rows export-col', inner: [
        section(T('sec_measures'))
      , DCreate('DIV', {class: 'row', inner: [DCreate('LABEL', {text: T('measures')}), DCreate('DIV', {class: 'fields column', inner: [
            DCreate('DIV', {inner: measuresRadio('all', true)})
          , DCreate('DIV', {inner: [...measuresRadio('some', false), measuresField]})
        ]})]})
      , row(T('numbers'), selPosition)
      , DCreate('DIV', {class: 'row export-section export-liminary-section', inner: [DCreate('DIV', {class: 'export-section-title', inner: [DCreate('SPAN', {text: T('sec_liminary')}), btnCredits]})]})
      , row(T('theme'), selTheme)
      , DCreate('DIV', {class: 'row export-limin-row', inner: [DCreate('LABEL', {text: T('liminary_pages')}), DCreate('DIV', {class: 'fields column', inner: liminChoices})]})
    ]})

    /* --- Onglet « Disposition » --- */

    // Unité des valeurs de la page
    const selUnit = DCreate('SELECT', {id: 'export_unit', inner: Object.keys(UNITS).map(u => DCreate('OPTION', {value: u, text: T(`units.${u}`)}))})
    selUnit.value = UNITS[pref('export_page_unit')] ? pref('export_page_unit') : 'mm'
    let unit = selUnit.value
    // Taille personnalisée courante (mm)
    this.custom = {width: Number(pref('export_page_width')), height: Number(pref('export_page_height'))}
    const selFormat = DCreate('SELECT', {id: 'export_format'})
    const formatOptions = Object.entries(PAGE_FORMATS).map(([name, size]) => {
      const opt = DCreate('OPTION', {value: name})
      selFormat.appendChild(opt)
      return [opt, name, size]
    })
    selFormat.appendChild(DCreate('OPTION', {disabled: true, text: '──────────'}))
    const optCustom = DCreate('OPTION', {value: 'custom'})
    selFormat.appendChild(optCustom)
    const updateFormatLabels = () => {
      formatOptions.forEach(([opt, name, [w, h]]) => {
        opt.textContent = T('format', {name: T(`formats.${name}`), width: decimal(fromMm(w, unit)), height: decimal(fromMm(h, unit)), unit: T(`units.${unit}`)})
      })
      const {width, height} = this.custom
      optCustom.textContent = width > 0 && height > 0
        ? T('custom_size', {width: decimal(fromMm(width, unit)), height: decimal(fromMm(height, unit)), unit: T(`units.${unit}`)})
        : T('custom')
    }
    updateFormatLabels()
    selFormat.value = PAGE_FORMATS[pref('export_page_format')] || pref('export_page_format') == 'custom' ? pref('export_page_format') : 'A4'
    const selOrient = DCreate('SELECT', {id: 'export_orientation', inner: ['portrait', 'landscape'].map(o => DCreate('OPTION', {value: o, text: T(o)}))})
    selOrient.value = pref('export_page_orientation') || 'portrait'
    // Page simple / double page (#390) : pictos
    const NS = 'http://www.w3.org/2000/svg'
    const pagePicto = rects => {
      const svg = document.createElementNS(NS, 'svg')
      svg.setAttribute('viewBox', '0 0 26 18') ; svg.setAttribute('width', '26') ; svg.setAttribute('height', '18')
      rects.forEach(([x, w]) => { const r = document.createElementNS(NS, 'rect') ; Object.entries({x, y: 1, width: w, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4'}).forEach(([k, v]) => r.setAttribute(k, String(v))) ; svg.appendChild(r) })
      return svg
    }
    const pageChoice = (value, rects, checked) => {
      const input = DCreate('INPUT', {type: 'radio', name: 'export_page_kind', id: `export_page_${value}`, value})
      input.checked = checked
      return DCreate('LABEL', {class: 'page-kind', title: T(`${value}_page`), inner: [input, pagePicto(rects)]})
    }
    const isDouble = !!pref('export_double_page')
    const pageKinds = [pageChoice('single', [[7, 12]], !isDouble), pageChoice('double', [[1, 12], [13, 12]], isDouble)]
    const isDbl = () => DGet('#export_page_double', panel).checked
    const pageSize = () => {
      let [w, h] = selFormat.value == 'custom' ? [this.custom.width, this.custom.height] : PAGE_FORMATS[selFormat.value]
      if ( (selOrient.value == 'landscape') != (w > h) ) [w, h] = [h, w]
      return {width: w, height: h}
    }
    // Schéma de la page, table des valeurs, couverture (cf. PageLayoutSchema)
    const mm0 = marginsOf(pref('export_page_margin'))
    const L = (k) => T(`layout.${k}`)
    const styles0 = hf0.styles
    const lineH = z => Math.max(...['recto', 'verso'].flatMap(sd => styles0[z][sd].map(st => lineHeightMm(st))))
    // (décalage non défini : entête et pied centrés dans leur marge)
    const offset0 = (z, margin) => null === hf0[`${z}Offset`] ? Math.max(0, Math.round((margin - lineH(z)) / 2 * 10) / 10) : hf0[`${z}Offset`]
    const schema = new PageLayoutSchema(Object.assign({
        double: isDouble, unit
      , margins: {top: mm0.top, bottom: mm0.bottom, left: mm0.left, right: mm0.right}
      , header: {offset: offset0('header', mm0.top), recto: [...hf0.header], verso: [...hf0.header_verso]}
      , footer: {offset: offset0('footer', mm0.bottom), recto: [...hf0.footer], verso: [...hf0.footer_verso]}
      , styles: styles0
      , kdp: selDocument.value == 'normal'
      , labels: {
            width: L('width'), height: L('height'), total: L('total'), inner_size: L('inner_size'), margin: L('margin')
          , top: L('top'), bottom: L('bottom'), left: L('left'), right: L('right'), inner: L('inner'), outer: L('outer')
          , header: L('header'), footer: L('footer'), cover: L('cover'), pages_count: L('pages_count'), dimensions: L('dimensions')
          , refresh: L('refresh'), decimal: t('ui.decimal_separator'), unit: u => T(`units.${u}`)
        }
      , onCustom: (w, h) => {
          // (taille personnalisée ; orientation d'après elle)
          this.custom = {width: w, height: h}
          selOrient.value = w > h ? 'landscape' : 'portrait'
          selFormat.value = 'custom'
          updateFormatLabels()
        }
      , onSelect: () => showStyle()
      , onRefresh: () => countPages()
    }, pageSize()))
    schema.obj.id = 'export_schema'
    // Nombre de pages de l'export (réglages courants du panneau)
    const countPages = async () => {
      schema.setPageCount(null)
      const n = await this.countPages(currentOptions())
      this.panel === panel && n && schema.setPageCount(n)
    }
    // Unité : en regard de « Page », au-dessus de la table
    const unitRow = DCreate('DIV', {class: 'pls-unit-row', inner: [DCreate('SPAN', {class: 'pls-group-label', text: T('page')}), selUnit]})
    schema.values.prepend(unitRow)
    // Style des textes de la portion choisie (police, taille, style,
    // couleur) ; « Comme… » : style d'une autre portion ; « Appliquer à
    // tous » : à toutes les portions
    const fFont = DCreate('SELECT', {class: 'font-menu pls-font'})
    const fillFonts = (families) => {
      const own = Fonts.analyse.map(f => f.family)
      const all = ['Georgia', ...own, ...families].filter((f, i, a) => a.indexOf(f) == i)
      const cur = fFont.value
      fFont.innerHTML = ''
      all.forEach(f => fFont.appendChild(DCreate('OPTION', {value: f, text: f})))
      fFont.value = cur || 'Georgia'
    }
    fillFonts([])
    Fonts.systemFamilies().then(fams => { if ( this.panel === panel ) { fillFonts(fams) ; showStyle() } })
    const fSize = new RangeField({min: 5, max: 30, step: 1, value: 9, slider: false, onInput: () => applyStyle()})
    fSize.field.classList.add('pls-size')
    const fBoxes = ['italic', 'bold', 'underline'].map(k => {
      const input = DCreate('INPUT', {type: 'checkbox', class: `pls-style-${k}`, value: k})
      listen(input, 'change', () => applyStyle())
      return {input, label: DCreate('LABEL', {class: `align-choice text-style text-style-${k}`, title: t(`ui.panels.border.style_${k}`), inner: [input, DCreate('SPAN', {class: `style-letter style-${k}`, text: t(`ui.panels.border.style_letter_${k}`)})]})}
    })
    const fPicker = DCreate('INPUT', {type: 'color', class: 'color-picker pls-color', value: '#333333'})
    const fHex = DCreate('INPUT', {type: 'text', class: 'color-value pls-hex', value: '#333333'})
    const fLike = DCreate('SELECT', {class: 'pls-like'})
    const fAll = DCreate('BUTTON', {type: 'button', class: 'pls-apply-all', text: T('layout.apply_all')})
    const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
    const portionName = ({zone, side, i}) => { const l = LETTERS[(zone == 'header' ? 0 : 3) + i] ; return schema.double ? `${side == 'verso' ? 'G' : 'D'}${l}` : l }
    const fillLike = () => {
      fLike.innerHTML = ''
      fLike.appendChild(DCreate('OPTION', {value: '', text: T('layout.like')}))
      schema.allPortions().forEach((o, k) => fLike.appendChild(DCreate('OPTION', {value: String(k), text: portionName(o)})))
    }
    const formStyle = () => ({font: fFont.value, size: fSize.value || 9, style: fBoxes.filter(b => b.input.checked).map(b => b.input.value), color: fPicker.value})
    const showStyle = () => {
      const st = schema.styleOf(schema.sel)
      if ( ![...fFont.options].some(o => o.value == st.font) ) fFont.appendChild(DCreate('OPTION', {value: st.font, text: st.font}))
      fFont.value = st.font ; fSize.value = st.size
      fBoxes.forEach(b => b.input.checked = st.style.includes(b.input.value))
      fPicker.value = st.color ; fHex.value = st.color ; fLike.value = ''
    }
    const applyStyle = () => schema.setStyle([schema.sel], formStyle()) || showStyle()
    listen(fFont, 'change', applyStyle)
    listen(fPicker, 'input', () => { fHex.value = fPicker.value ; applyStyle() })
    listen(fHex, 'input', () => { if ( /^#[0-9a-f]{6}$/i.test(fHex.value) ) { fPicker.value = fHex.value ; applyStyle() } })
    listen(fLike, 'change', () => {
      if ( '' === fLike.value ) return
      const o = schema.allPortions()[Number(fLike.value)]
      schema.setStyle([schema.sel], schema.styleOf(o))
      showStyle()
    })
    listen(fAll, 'click', (e) => { e.stopPropagation() ; schema.setStyle(schema.allPortions(), formStyle()) || showStyle() })
    const line = (...els) => DCreate('DIV', {class: 'pls-line-f', inner: els})
    const styleBox = DCreate('DIV', {class: 'pls-style-wrap', inner: [
        DCreate('DIV', {class: 'pls-group-label', text: T('layout.text_style')})
      , DCreate('DIV', {class: 'pls-style', inner: [
            line(fFont, ...fSize.elements, DCreate('SPAN', {class: 'unit', text: 'pt'}))
          , line(...fBoxes.map(b => b.label), fPicker, fHex)
          , line(fLike, fAll)
        ]})
    ]})
    schema.side.appendChild(styleBox)
    fillLike() ; showStyle()
    const pageChanged = () => {
      schema.setPage(Object.assign({double: isDbl()}, pageSize()))
      schema.buildTable() ; schema.draw()
      fillLike() ; showStyle()
    }
    listen(selFormat, 'change', () => {
      // Taille personnalisée : la taille courante, à changer dans la table
      if ( selFormat.value == 'custom' ) {
        this.custom = {width: schema.width, height: schema.height}
        updateFormatLabels()
        pageChanged()
        schema.cells.width.focus()
        return
      }
      pageChanged()
    })
    listen(selOrient, 'change', pageChanged)
    pageKinds.forEach(l => listen(l.querySelector('input'), 'change', pageChanged))
    listen(selDocument, 'change', () => schema.setKdp(selDocument.value == 'normal'))
    const showBlanksMax = () => blanksMax.textContent = T('blanks_max', {value: `${decimal(fromMm(Number(pref('export_systems_gap')) * UNITS.pt, unit))} ${T(`units.${unit}`)}`})
    showBlanksMax()
    listen(selUnit, 'change', () => {
      unit = selUnit.value
      showBlanksMax()
      updateFormatLabels()
      schema.setUnit(unit)
    })
    const layoutPane = DCreate('DIV', {class: 'export-layout', inner: [
        DCreate('DIV', {class: 'export-page-row', inner: [selFormat, selOrient, DCreate('SPAN', {class: 'page-kinds', inner: pageKinds})]})
      , schema.obj
    ]})

    // Réglages de l'entête et du pied de page (cf. headersFromPrefs)
    const hfValues = () => Object.assign({
        header: [...schema.header.recto], header_verso: [...schema.header.verso]
      , footer: [...schema.footer.recto], footer_verso: [...schema.footer.verso]
      , styles: JSON.parse(JSON.stringify(schema.styles))
      , headerOffset: schema.header.offset, footerOffset: schema.footer.offset
    }, Object.fromEntries(Object.entries(NUM_KEYS).map(([k, flag]) => [flag, !DGet(`#export_num_${k}`, panel).checked])))
    // Options de l'export d'après le panneau
    const currentOptions = () => {
      const format = selType.value
      const {width, height} = pageSize()
      const m = schema.margins
      return {
          mode:   format == 'svg' || DGet('#export_mode_book', panel).checked ? 'book' : 'page'
        , width: schema.width || width, height: schema.height || height
        , margin: {top: m.top, right: m.right, bottom: m.bottom, left: m.left}
        , double: isDbl()
        , gap:    Number(pref('export_systems_gap'))
        , blanks: blanksBox.checked
        , measuresPosition: selPosition.value
        , document: selDocument.value
        , colors:   colorBox.checked && !colorBox.disabled
        , reduce:   reduceBox.checked && !reduceBox.disabled
        , theme:    selTheme.value
        , reduction: Number(pref('export_systems_reduction')) || 100
        , headers:  hfValues()
        , liminary: Object.assign(Object.fromEntries(Object.entries(liminBoxes).map(([k, b]) => [k, b.checked])), {tocPosition: selTocPos.value})
      }
    }

    const btnCancel = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.cancel'), style: 'float:left;'})
    const btnExport = DCreate('BUTTON', {class: 'btn-default', text: T('export')})
    const tabs = new Tabs([
        {id: 'file', name: T('tab_file'), inner: [DCreate('DIV', {class: 'export-cols', inner: [colFile, colNums]})]}
      , {id: 'layout', name: T('tab_layout'), inner: [layoutPane]}
    ], {selected: 'file'})
    const rememberBox = DCreate('INPUT', {type: 'checkbox', id: 'export_remember', ...(Preferences.isLocked('export_page_format') ? {checked: 'checked'} : {})})
    const panel = DCreate('DIV', {id: 'export_panel', inner: [
        tabs.obj
      , DCreate('DIV', {class: 'export-remember', inner: [rememberBox, DCreate('LABEL', {for: 'export_remember', text: T('remember')})]})
      , DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnExport]})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    this.schema = schema
    this.tabs = tabs
    schema.draw()
    // Éléments selon le format ; HTML : le format seul ; page unique (PDF) :
    // pas de disposition
    const setMode = () => {
      const type = selType.value
      colFile.querySelectorAll('div.row:not(.export-type-row)').forEach(e => e.hidden = type == 'html')
      colNums.hidden = type == 'html'
      DGet('div.export-remember', panel).hidden = type == 'html'
      panel.querySelectorAll('.pdf-only').forEach(e => e.hidden = type != 'pdf')
      panel.querySelectorAll('.svg-only').forEach(e => e.hidden = type != 'svg')
      const book = type == 'svg' || DGet('#export_mode_book', panel).checked
      tabs.buttons.find(b => b.dataset.tab == 'layout').hidden = type == 'html' || !book
      if ( (type == 'html' || !book) && tabs.selected == 'layout' ) tabs.select('file')
    }
    listen(selType, 'change', setMode)
    panel.querySelectorAll('input[name="export_mode"]').forEach(r => listen(r, 'change', setMode))
    setMode()
    this.setColorBox(panel, false)
    this.colorsDetection = this.detectColors().then(has => this.panel === panel && this.setColorBox(panel, has))
    this.reduceDetection = invoke('export:canReduce').then(can => {
      if ( this.panel !== panel ) return
      reduceBox.disabled = !can
      reduceBox.closest('.row').classList.toggle('disabled', !can)
    })
    this.pagesCounting = countPages()
    const close = () => { panel.remove() ; this.panel = null ; this.schema = null }
    addPanelHead(panel, {title: T('title'), onClose: close, messages: true})
    listen(panel, 'click', (e) => e.stopPropagation())
    listen(panel, 'dblclick', (e) => e.stopPropagation())
    listen(btnCancel, 'click', close)
    listen(btnExport, 'click', () => {
      const format = selType.value
      if ( format == 'html' ) {
        this.remember({export_type: format})
        close()
        return Analyse.exportCurrentToHtml()
      }
      const name = selFormat.value
      const opts = currentOptions()
      const {width, height} = opts
      if ( DGet('#export_measures_some', panel).checked ) {
        const range = parseMeasures(measuresField.value)
        if ( !range ) return panelMessage(panel, T('bad_measures'), {error: true})
        opts.systems = systemsOfMeasures(range)
        if ( !opts.systems ) return panelMessage(panel, T('no_measures'), {error: true})
      }
      if ( opts.mode == 'book' && !(width > 0 && height > 0 && hMargins(opts.margin) < width && vMargins(opts.margin) < height) ) {
        return panelMessage(panel, T('bad_size'), {error: true})
      }
      // Réglages de la page : pour toutes les analyses, ou verrouillés
      // pour celle-ci (case « Mémoriser pour l'analyse courante », #346)
      {
        const lock = DGet('#export_remember', panel).checked
        EXPORT_PAGE_PREFS.forEach(k => Preferences.setLocked(k, lock))
        const [w, h] = name == 'custom' ? [this.custom.width, this.custom.height] : PAGE_FORMATS[name]
        const hd = opts.headers
        this.remember({
            export_page_format:       name
          , export_page_width:        w
          , export_page_height:       h
          , export_page_unit:         unit
          , export_page_orientation:  selOrient.value
          , export_page_margin:       (m => m.top == m.right && m.top == m.bottom && m.top == m.left ? m.top : [m.top, m.right, m.bottom, m.left].join(' '))(opts.margin)
          , export_double_page:       opts.double
          , export_headers:           JSON.stringify(Object.assign(Object.fromEntries(HF_KEYS.map(k => [k, hd[k]])), {styles: hd.styles, header_offset: hd.headerOffset, footer_offset: hd.footerOffset, no_num_nomenclature: hd.noNumNomenclature}))
          , export_no_num_blank:      hd.noNumBlank
          , export_no_num_liminary:   hd.noNumLiminary
          , export_no_num_toc:        hd.noNumToc
        })
      }
      this.remember({export_type: format, export_document: opts.document, export_theme: opts.theme})
      colorBox.disabled || this.remember({export_color: colorBox.checked})
      reduceBox.disabled || this.remember({export_reduce: reduceBox.checked})
      this.remember({export_blanks: blanksBox.checked, export_measures_position: opts.measuresPosition})
      this.remember(Object.assign(Object.fromEntries(LIMINARY_KEYS.map(k => [`export_limin_${k}`, opts.liminary[k]])), {export_toc_position: opts.liminary.tocPosition}))
      close()
      this.export(format, opts)
    })
  }

  /**
   * Nombre de pages de l'export avec les options +opts+ (même découpage
   * que l'export), ou null
   */
  async countPages(opts){
    const stage = new Stage()
    try {
      await stage.build()
      opts.systems && stage.keepSystems(opts.systems)
      stage.placeMeasures(measuresPositionOf(opts))
      stage.respace(opts)
      stage.addLegend(opts.theme)
      return stage.layout(opts).slices.length
    } catch(err) {
      console.error(err)
      return null
    } finally {
      stage.remove()
    }
  }

  /**
   * Système plus haut que la page (#474) : réduction des systèmes (%) et
   * hauteur de la page (cm), liées ; en regard, ce qui manque (rouge),
   * « Ajusté. » ou l'excédant (vert). « Appliquer » : réglages modifiés
   * dans +opts+ et enregistrés (taille personnalisée pour la hauteur).
   * @return true (Appliquer) ou false (Annuler)
   */
  askFit(stage, opts){
    const T = (k) => t(`ui.panels.export.fit.${k}`)
    const cm = (mm) => decimal(Math.round(mm) / 10)
    return new Promise(resolve => {
      const red = new RangeField({min: 10, max: 100, step: 1, value: opts.reduction || 100, slider: false, onInput: () => update()})
      const hgt = new RangeField({min: 5, max: 500, step: 0.1, value: Math.round(opts.height) / 10, slider: false, comma: true, onInput: () => update()})
      hgt.value = Math.round(opts.height) / 10
      hgt.field.classList.add('fit-height')
      const row = (label, ...els) => DCreate('DIV', {class: 'row', inner: [DCreate('LABEL', {text: label}), DCreate('DIV', {class: 'fields', inner: els})]})
      // (libellé de même largeur pour « Manque » et « Excédant » : les
      // deux-points alignés ; zone de largeur fixe : rien ne bouge)
      const stLabel = DCreate('SPAN', {class: 'fit-label'})
      const stValue = DCreate('SPAN', {class: 'fit-value'})
      const state = DCreate('DIV', {class: 'fit-state', inner: [stLabel, stValue]})
      const btnCancel = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.cancel'), style: 'float:left;'})
      const btnApply  = DCreate('BUTTON', {class: 'btn-default', text: T('apply')})
      const panel = DCreate('DIV', {id: 'export_fit_panel', inner: [
          DCreate('P', {class: 'fit-text', text: T('text')})
        , DCreate('DIV', {class: 'fit-zone', inner: [
              DCreate('DIV', {class: 'rows', inner: [
                  row(T('reduction'), ...red.elements, DCreate('SPAN', {text: '%'}))
                , row(T('height'), ...hgt.elements, DCreate('SPAN', {text: 'cm'}))
              ]})
            , state
          ]})
        , DCreate('DIV', {class: 'buttons', inner: [btnCancel, btnApply]})
      ]})
      document.body.appendChild(panel)
      this.fitPanel = panel
      // Largeurs fixes : la plus grande des valeurs possibles
      const widest = (texts, el) => Math.max(...texts.map(tx => { el.textContent = tx ; return el.getBoundingClientRect().width }))
      stLabel.style.width = `${Math.ceil(widest([T('missing'), T('excess')], stLabel))}px`
      state.style.width = `${Math.ceil(stLabel.getBoundingClientRect().width + widest([` : ${cm(9999)} cm.`, T('adjusted')], stValue)) + 4}px`
      const values = () => {
        const r = red.value, h = hgt.value * 10
        return r >= 10 && r <= 100 && h > 0 ? {reduction: r, height: h} : null
      }
      const update = () => {
        const v = values()
        const miss = v ? stage.missingHeightMm(Object.assign({}, opts, v)) : Infinity
        const ok = miss <= 0
        state.classList.toggle('ok', ok)
        stLabel.style.display = miss <= 0 && miss > -1 ? 'none' : ''
        btnApply.disabled = !ok
        if ( miss > 0 ) {
          stLabel.textContent = T('missing')
          stValue.textContent = isFinite(miss) ? ` : ${decimal(Math.ceil(miss) / 10)} cm.` : ''
        } else if ( miss > -1 ) {
          stLabel.textContent = ''
          stValue.textContent = T('adjusted')
        } else {
          stLabel.textContent = T('excess')
          stValue.textContent = ` : ${decimal(Math.floor(-miss) / 10)} cm.`
        }
      }
      listen(red.field, 'input', update)
      listen(hgt.field, 'input', update)
      update()
      const done = (res) => { panel.remove() ; this.fitPanel = null ; resolve(res) }
      addPanelHead(panel, {title: T('title'), onClose: () => done(false)})
      listen(btnCancel, 'click', () => done(false))
      listen(btnApply, 'click', () => {
        const v = values()
        if ( !v || stage.missingHeightMm(Object.assign({}, opts, v)) > 0 ) return
        opts.reduction = v.reduction
        this.remember({export_systems_reduction: v.reduction})
        if ( Math.abs(v.height - opts.height) > 0.01 ) {
          opts.height = v.height
          // Taille personnalisée, gardée pour les exports suivants
          this.remember({
              export_page_format: 'custom'
            , export_page_width:  opts.width
            , export_page_height: v.height
            , export_page_orientation: opts.width > v.height ? 'landscape' : 'portrait'
          })
        }
        done(true)
      })
    })
  }

  // Case « Export en couleur » accessible (+on+) ou grisée, son libellé
  // compris
  setColorBox(panel, on){
    const box = DGet('#export_color', panel)
    box.disabled = !on
    box.closest('.row').classList.toggle('disabled', !on)
  }

  // @return true si l'analyse comporte des éléments en couleur (copie
  // d'export, telle qu'elle serait exportée)
  async detectColors(){
    const stage = new Stage()
    try {
      await stage.build()
      return stage.hasColors()
    } catch(err) {
      console.error(err)
      return false
    } finally {
      stage.remove()
    }
  }

  remember(values){
    Object.entries(values).forEach(([key, value]) => {
      Preferences.saveData(key, value)
      Preferences.set(key, value)
    })
  }

  async export(format, opts){
    message(t(`messages.exporting_${format}`), {keep: true})
    // Forme construite à la largeur de la page de cet export
    const form = DGet('#form-diagram')
    if ( form && opts.mode == 'book' && Number(form.dataset.widthMm) != pageUsefulWidthMm(opts) ) {
      FormeBuilder.build(pageUsefulWidthMm(opts))
    }
    const stage = new Stage()
    try {
      await stage.build()
      opts.systems && stage.keepSystems(opts.systems)
      stage.placeMeasures(measuresPositionOf(opts))
      stage.respace(opts)
      stage.addLegend(opts.theme)
      // Système plus haut que la page : réduction des systèmes et/ou
      // hauteur de la page, choisies par l'analyste (#474)
      if ( opts.mode == 'book' && stage.missingHeightMm(opts) > 0 && !await this.askFit(stage, opts) ) {
        return message(t('messages.export_cancelled'))
      }
      // Export en couleur (case cochée, #247), sinon en niveaux de gris
      stage.colors = !!opts.colors
      opts.colors || stage.toGray()
      const layout = stage.layout(opts)
      const res = format == 'pdf'
        ? await invoke('analyse:exportPdf', {...await stage.pdfData(layout), reduce: !!opts.reduce})
        : await invoke('analyse:exportSvg', {pages: await stage.svgPages(layout)})
      message(t(`messages.exported_${format}`, {path: Analyse.current.relativePath(res)}))
      // (réglages de l'export peut-être changés : pages des textes, {page(x)})
      Pagination.invalidate() ; emit('variables:refresh')
    } catch(err) {
      console.error(err)
      erreur(t('errors.export_failed', {error: err.message || err}))
    } finally {
      stage.remove()
    }
  }
}

/**
 * Copie de la table d'analyse, hors de l'écran, épurée des éléments
 * d'interface, sur laquelle sont mesurés les éléments.
 */
export class Stage {

  async build(){
    const table = DGet('section#content')
    // Largeur de la table : sans elle, les marques sans largeur fixée
    // (ajustées à leur contenu) se replient (trait de prolongation sous
    // le texte, etc.)
    this.holder = DCreate('DIV', {style: `position:absolute;left:-${table.scrollWidth + 50000}px;top:0;width:${table.scrollWidth}px;`})
    this.content = table.cloneNode(true)
    // (repères de l'écran : jamais à l'export, p.e. colonnes des textes
    // longs, #393)
    this.content.querySelectorAll('.col-guides').forEach(e => e.remove())
    // (numéros de mesure masqués et leur ligne, #411, #420)
    pref('hide_measures') && this.content.querySelectorAll('div.amark.mes, div.measure-line').forEach(e => e.remove())
    this.content.querySelectorAll('.invisible-line').forEach(e => e.classList.remove('invisible-line', 'invisible-line-content'))
    this.content.querySelectorAll(EXCLUDED).forEach(e => e.remove())
    this.content.querySelectorAll(UI_CLASSES.map(c => '.' + c).join(',')).forEach(e => e.classList.remove(...UI_CLASSES))
    this.holder.appendChild(this.content)
    document.body.appendChild(this.holder)
    await Promise.all(Array.from(this.content.querySelectorAll('img')).map(img => img.decode().catch(() => null)))
    this.items = this.measureItems()
  }

  remove(){ this.holder && this.holder.remove() }

  /* --- Couleurs (#247) --- */

  /**
   * @return true si un élément de la copie (marque, forme…, hors images
   * de la partition) est en couleur (pas seulement en niveaux de gris)
   */
  hasColors(){
    for ( const el of this.content.querySelectorAll('*') ) {
      if ( el.tagName == 'IMG' ) continue
      for ( const pseudo of [null, '::before', '::after'] ) {
        const cs = getComputedStyle(el, pseudo)
        if ( pseudo && (!cs.content || cs.content == 'none' || cs.content == 'normal') ) continue
        if ( cs.display == 'none' || cs.visibility == 'hidden' ) continue
        if ( COLOR_PROPS.some(prop => isColored(cs.getPropertyValue(prop))) ) return true
      }
    }
    return false
  }

  /**
   * Copie mise en niveaux de gris (export sans couleur) : chaque couleur
   * remplacée par le gris de même luminance, sur l'élément (style en
   * ligne) ou son pseudo-élément (règle propre, cf. grayCss)
   */
  toGray(){
    const rules = []
    let n = 0
    for ( const el of this.content.querySelectorAll('*') ) {
      if ( el.tagName == 'IMG' ) continue
      for ( const pseudo of [null, '::before', '::after'] ) {
        const cs = getComputedStyle(el, pseudo)
        if ( pseudo && (!cs.content || cs.content == 'none' || cs.content == 'normal') ) continue
        const decls = COLOR_PROPS.map(prop => [prop, cs.getPropertyValue(prop)]).filter(([, v]) => isColored(v))
        if ( !decls.length ) continue
        if ( !pseudo ) { decls.forEach(([prop, v]) => el.style.setProperty(prop, grayOf(v), 'important')) ; continue }
        // (sélecteur plus fort que ceux du mode couleur)
        const cls = `sa-gray-${++n}`
        el.classList.add(cls)
        rules.push(`section#content .${cls}${pseudo} {${decls.map(([prop, v]) => `${prop}:${grayOf(v)} !important;`).join('')}}`)
      }
    }
    this.grayCss = rules.join('\n')
    rules.length && this.holder.appendChild(DCreate('STYLE', {text: this.grayCss}))
  }

  /**
   * Numéros de mesure de chaque système (et leur ligne) remontés juste
   * sous le système et ses harmonies, cadences et pédales (#457) : sur la
   * table, ils peuvent en être éloignés pour laisser la place à des
   * textes, des extraits…
   */
  raiseMeasures(){
    return this.placeMeasures('under_harmonies')
  }

  /**
   * Numéros de mesure de chaque système placés selon +position+ (menu
   * « Numéros ») :
   *  - under_harmonies : remontés juste sous le système et ses harmonies,
   *    cadences et pédales (#457) ;
   *  - under_system : à la hauteur du haut de la plus haute des harmonies
   *    et cadences ; toutes les marques du système dont le bord bas est
   *    sous cette hauteur descendent de la place des numéros ;
   *  - over_system : à la hauteur du bas de la plus basse des marques
   *    d'accord (seulement d'accord) ; toutes les marques du système dont
   *    le bord haut est au-dessus de cette hauteur montent de la place des
   *    numéros ;
   *  - over_chords : juste au-dessus du système, de ses accords et
   *    modulations ;
   *  - current : où ils sont sur la table ;
   *  - none : retirés.
   * (export seulement)
   */
  placeMeasures(position){
    if ( !position || position == 'current' ) return
    const GAP = 8
    const isNum = c => c.contains('measure-line') || (c.contains('amark') && c.contains('txt') && c.contains('mes'))
    if ( position == 'none' ) {
      this.items.forEach(item => isNum(item.el.classList) && item.el.remove())
      this.items = this.measureItems()
      return
    }
    const bySys = new Map()
    this.items.forEach(item => {
      const i = systemIndexOf(item.el)
      if ( null === i ) return
      bySys.has(i) || bySys.set(i, {sys: null, nums: [], others: []})
      const g = bySys.get(i), c = item.el.classList
      if ( c.contains('systeme') ) g.sys = item
      else if ( isNum(c) ) g.nums.push(item)
      else g.others.push(item)
    })
    const moveBy = (item, dy) => { item.el.style.top = `${parseFloat(getComputedStyle(item.el).top) + dy}px` }
    const has = (item, ...types) => item.el.classList.contains('amark') && types.some(tp => item.el.classList.contains(tp))
    if ( position == 'over_chords' ) {
      // (juste au-dessus du système, de ses accords et modulations)
      bySys.forEach(({sys, nums, others}) => {
        const base = [sys, ...others.filter(i => has(i, 'acc', 'mod'))].filter(Boolean)
        if ( !base.length || !nums.length ) return
        const top = Math.min(...base.map(i => i.top))
        nums.forEach(i => moveBy(i, top - GAP - Math.max(...nums.map(n => n.bottom))))
      })
    } else if ( position == 'under_harmonies' ) {
      bySys.forEach(({sys, nums, others}) => {
        const base = [sys, ...others.filter(i => has(i, 'har', 'cad', 'ped'))].filter(Boolean)
        if ( !base.length || !nums.length ) return
        const bottom = Math.max(...base.map(i => i.bottom))
        const delta = bottom + GAP - Math.min(...nums.map(i => i.top))
        if ( delta >= 0 ) return
        nums.forEach(i => moveBy(i, delta))
      })
    } else {
      bySys.forEach(({sys, nums, others}) => {
        if ( !sys || !nums.length ) return
        const numTop = Math.min(...nums.map(i => i.top)), numBottom = Math.max(...nums.map(i => i.bottom))
        const room = numBottom - numTop + GAP
        if ( position == 'under_system' ) {
          const harms = others.filter(i => has(i, 'har', 'cad') && i.top >= sys.top)
          const H = harms.length ? Math.min(...harms.map(i => i.top)) : sys.bottom + GAP
          others.forEach(i => i.bottom > H && moveBy(i, room))
          nums.forEach(i => moveBy(i, H - numTop))
        } else if ( position == 'over_system' ) {
          const chords = others.filter(i => has(i, 'acc') && i.bottom <= sys.bottom)
          const L = chords.length ? Math.max(...chords.map(i => i.bottom)) : sys.top - GAP
          others.forEach(i => i.top < L && moveBy(i, -room))
          nums.forEach(i => moveBy(i, L - numBottom))
        }
      })
    }
    this.items = this.measureItems()
  }

  /**
   * Seuls les systèmes d'index +indexes+ (Set) sont exportés, avec leurs
   * éléments (les éléments sans système sont gardés)
   */
  keepSystems(indexes){
    this.items.forEach(item => {
      const index = systemIndexOf(item.el)
      null !== index && !indexes.has(index) && item.el.remove()
    })
    this.items = this.measureItems()
  }

  /**
   * Éléments de premier niveau de la table, avec leur étendue (y compris
   * leurs enfants) en coordonnées de la table
   */
  measureItems(){
    const base = this.content.getBoundingClientRect()
    this.base = base
    return Array.from(this.content.children).map((el, index) => {
      if ( getComputedStyle(el).display == 'none' ) return null
      let {left, top, right, bottom} = el.getBoundingClientRect()
      el.querySelectorAll('*').forEach(sub => {
        const r = sub.getBoundingClientRect()
        if ( r.width == 0 && r.height == 0 ) return
        left = Math.min(left, r.left) ; top = Math.min(top, r.top)
        right = Math.max(right, r.right) ; bottom = Math.max(bottom, r.bottom)
      })
      if ( right - left == 0 && bottom - top == 0 ) return null
      return {el, index, left: left - base.left, top: top - base.top, right: right - base.left, bottom: bottom - base.top}
    }).filter(Boolean)
  }

  /**
   * Espaces verticaux de la copie, avant le découpage en pages. Blocs :
   * chaque système avec ses éléments (marques associées, ligne des
   * numéros), chaque titre de mise en page. Espace avant un bloc :
   *  - après une délimitation (marque de mise en page) : sa hauteur ;
   *  - avant ou après un titre : l'espace avant/après de son niveau
   *    (préférences layout_title_<n>_before/after) ;
   *  - sinon, au plus +opts.gap+ (pt, à l'échelle de l'export, espace
   *    blanc vertical maximal) : un espace plus grand est réduit.
   * Sauts de page : positions retenues pour le découpage (cf. paginate).
   * Délimitations et sauts de page ne sont pas exportés.
   */
  respace(opts){
    this.breaks = []
    if ( !this.items.length ) return
    const x0 = Math.min(...this.items.map(i => i.left)), x1 = Math.max(...this.items.map(i => i.right))
    const scale = opts.mode == 'book'
      ? (opts.width - hMargins(opts.margin)) / (x1 - x0)
      : Math.min(1 / PX_PER_MM, (MAX_PDF_MM - hMargins(opts.margin)) / (x1 - x0))
    const gapPx = opts.gap >= 0 ? opts.gap * 25.4 / 72 / scale : null
    const systemOf = systemIndexOf
    // Marque de mise en page de l'élément : {kind, level, content}, ou null
    const layoutOf = (el) => {
      if ( !el.classList.contains('lay') || !el.id.startsWith('amark-') ) return null
      const ao = AObjet.get(Number(el.id.split('-')[1]))
      return ao ? {kind: ao.subtype, level: ao.data.level || 1, content: ao.content} : null
    }
    const blocks = new Map(), seps = []
    this.items.forEach(item => {
      const lay = layoutOf(item.el)
      if ( lay && lay.kind != 'tit' ) return seps.push(Object.assign({item}, lay))
      const key = lay ? `title-${item.index}` : systemOf(item.el)
      if ( key === null ) return
      blocks.has(key) || blocks.set(key, {items: [], title: lay})
      blocks.get(key).items.push(item)
    })
    const list = Array.from(blocks.values()).map(b => Object.assign(b, {
        top:    Math.min(...b.items.map(i => i.top))
      , bottom: Math.max(...b.items.map(i => i.bottom))
    })).sort((a, b) => a.top - b.top)
    const titlePx = (b, where) => Number(pref(`layout_title_${b.title.level}_${where}`)) || 0
    let cursor = null, prev = null
    list.forEach(b => {
      // Délimitations et sauts de page entre le bloc précédent et celui-ci
      const between = seps.filter(s => s.item.top >= (prev ? prev.top : -Infinity) && s.item.top < b.top)
      const del = between.filter(s => s.kind == 'del').pop()
      let gap = null
      if ( del && heightMm(del.content) !== null ) gap = heightMm(del.content) / scale
      else if ( b.title ) gap = titlePx(b, 'before')
      else if ( prev && prev.title ) gap = titlePx(prev, 'after')
      let diff = 0
      if ( cursor !== null ) {
        if ( gap !== null ) diff = cursor + gap - b.top
        // (case « Réduire les blancs » décochée : aucun blanc réduit, #385)
        else if ( gapPx !== null && opts.blanks !== false ) diff = Math.min(0, cursor + gapPx - b.top)
      }
      if ( diff ) b.items.forEach(i => { i.el.style.top = `${parseFloat(getComputedStyle(i.el).top) + diff}px` })
      Object.assign(b, {diff, cursorBefore: cursor})
      cursor = b.bottom + diff
      prev = b
    })
    // Sauts de page : chacun à sa place (#448). Dans la hauteur d'un bloc
    // (p.e. textes au-dessus d'un système) : à sa hauteur, déplacée avec
    // le bloc ; entre deux blocs : au milieu du blanc
    seps.filter(s => s.kind == 'pag').forEach(s => {
      const y = s.item.top
      const inside = list.find(b => y >= b.top && y <= b.bottom)
      if ( inside ) return this.breaks.push(y + inside.diff)
      const next = list.find(b => b.top > y)
      if ( !next ) return
      this.breaks.push(next.cursorBefore === null ? next.top + next.diff : (next.cursorBefore + next.top + next.diff) / 2)
    })
    seps.forEach(s => { s.item.el.style.display = 'none' })
    // Liaisons redessinées entre leurs marques déplacées
    Liaison.drawIn(this.content)
    this.items = this.measureItems()
    this.gapPx = gapPx || 0
    this.replaceForm(gapPx || 0)
  }

  /**
   * Taille des pages (mm), échelle (mm par px de la table) et tranches
   * de la table [y0, y1] de chaque page
   */
  /**
   * Page de nomenclature : les types de notes utilisés (signe tel qu'il
   * apparait dans l'analyse et nom), posée au-dessus de l'analyse, sur
   * une page à elle seule (cf. layout). Aspect : thème +themeId+ de la
   * sortie (cf. export_themes, #255), styles en ligne (tous les exports)
   */
  addLegend(themeId = pref('export_theme')){
    // Marque « {nomenclature} » (casse indifférente) : place de la
    // nomenclature, jamais exportée elle-même (#449)
    // (« {nomenclature no-num} » / « {nomenclature num} » : page de la
    // nomenclature non numérotée / numérotée, #476)
    const marker = [...this.content.querySelectorAll('div.amark.txt')].find(e => NOMENCLATURE_RE.test(e.textContent))
    this.legendNum = marker ? (marker.textContent.match(NOMENCLATURE_RE)[1] || '').toLowerCase() || null : null
    const used = Object.keys(TYPES_NOTES).map(subtype => this.content.querySelector(`div.amark.not.${subtype}`)).filter(Boolean)
    if ( !used.length ) { marker && (marker.style.display = 'none', this.items = this.measureItems()) ; return }
    const items = this.items
    const theme = exportTheme(themeId)
    const S = theme.styles
    const el = (tag, style, attrs = {}) => {
      const e = DCreate(tag, attrs)
      style && Object.assign(e.style, style)
      return e
    }
    const legend = el('DIV', S.legend, {class: `sa-legend theme-${theme.id}`})
    Object.assign(legend.style, {position: 'absolute', left: `${Math.min(...items.map(i => i.left))}px`, top: '0'})
    legend.appendChild(el('DIV', S.title1, {class: 'sa-legend-title', text: t('ui.panels.export.legend_title')}))
    S.rule && legend.appendChild(el('DIV', S.rule))
    const entries = used.map(mark => {
      const sign = mark.cloneNode(true)
      sign.removeAttribute('id')
      sign.querySelectorAll('span.pline, .ui-resizable-handle, div.handler_prolong').forEach(e => e.remove())
      Object.assign(sign.style, {position: 'relative', left: 'auto', top: 'auto', width: 'auto', height: 'auto', display: 'inline-block'})
      S.signShape && Object.assign(sign.querySelector('span.content').style, S.signShape)
      const subtype = Object.keys(TYPES_NOTES).find(st => mark.classList.contains(st))
      return {sign, text: TYPES_NOTES[subtype].full || TYPES_NOTES[subtype].name}
    })
    if ( theme.layout == 'table' ) {
      const table = el('TABLE', S.table)
      theme.header && table.appendChild(el('TR', null, {inner: [
          el('TH', Object.assign({}, S.th, {textAlign: 'center'}), {text: t('ui.panels.export.legend_mark')})
        , el('TH', S.th, {text: t('ui.panels.export.legend_description')})
      ]}))
      entries.forEach(({sign, text}) => table.appendChild(el('TR', null, {inner: [
          el('TD', Object.assign({}, S.td, S.sign), {class: 'sa-legend-sign', inner: [sign]})
        , el('TD', Object.assign({}, S.td, S.description), {class: 'sa-legend-desc', text})
      ]})))
      legend.appendChild(table)
    } else {
      const box = el('DIV', S.items)
      entries.forEach(({sign, text}) => box.appendChild(el('DIV', S.item, {class: 'sa-legend-item', inner: [
          el('DIV', S.sign, {class: 'sa-legend-sign', inner: [sign]})
        , el('SPAN', S.description, {class: 'sa-legend-desc', text})
      ]})))
      legend.appendChild(box)
    }
    this.content.appendChild(legend)
    this.legendEl = legend
    if ( marker ) return this.placeLegendAt(marker)
    const minTop = Math.min(...items.map(i => i.top))
    legend.style.top = `${minTop - 400 - legend.getBoundingClientRect().height}px`
    this.items = this.measureItems()
  }

  /**
   * Nomenclature à la place de la marque +marker+ (« {nomenclature} »,
   * #449) : ce qui suit est descendu d'autant (sauts de page compris)
   */
  placeLegendAt(marker){
    const legend = this.legendEl
    const mItem = this.items.find(i => i.el === marker)
    const mTop = mItem.top, mH = mItem.bottom - mItem.top
    legend.style.top = getComputedStyle(marker).top
    marker.style.display = 'none'
    const delta = legend.getBoundingClientRect().height - mH
    if ( delta > 0 ) {
      this.items.forEach(i => {
        if ( i.el === marker || i.el === legend || i.top <= mTop ) return
        i.el.style.top = `${parseFloat(getComputedStyle(i.el).top) + delta}px`
      })
      this.breaks = (this.breaks || []).map(b => b > mTop ? b + delta : b)
    }
    this.legendInline = true
    this.items = this.measureItems()
  }

  // Éléments de l'analyse (sans la nomenclature ni la forme)
  // (nomenclature à la place de « {nomenclature} » : dans l'analyse, #449)
  get analyseItems(){
    return this.items.filter(i => (this.legendInline || i.el !== this.legendEl) && i.el.id != 'form-diagram')
  }

  /**
   * Nomenclature posée au-dessus du reste (analyse, forme), à +gapPx+
   * (espace blanc vertical maximal, page unique, #343)
   */
  placeLegendAbove(gapPx){
    if ( this.legendInline ) return
    const legend = this.items.find(i => i.el === this.legendEl)
    if ( !legend ) return
    const others = this.items.filter(i => i !== legend)
    if ( !others.length ) return
    const top = Math.min(...others.map(i => i.top)) - gapPx - (legend.bottom - legend.top)
    legend.el.style.top = `${parseFloat(getComputedStyle(legend.el).top) + top - legend.top}px`
    this.items = this.measureItems()
  }

  // Forme construite (cf. FormeBuilder), sur sa propre page
  get formItem(){
    return this.items.find(i => i.el.id == 'form-diagram')
  }

  /**
   * Forme replacée avant ou après la partition (déplacée par respace)
   */
  replaceForm(gapPx){
    const form = this.formItem
    if ( !form ) return
    const items = this.analyseItems
    const top = form.el.dataset.position == 'before'
      ? Math.min(...items.map(i => i.top)) - gapPx - (form.bottom - form.top)
      : Math.max(...items.map(i => i.bottom)) + gapPx
    form.el.style.top = `${parseFloat(getComputedStyle(form.el).top) + top - form.top}px`
    this.items = this.measureItems()
  }

  layout(opts){
    // Nomenclature décochée (pages liminaires) : jamais sur sa propre page
    if ( opts.liminary && opts.liminary.nomenclature === false && this.legendEl && !this.legendInline ) {
      this.legendEl.remove() ; this.legendEl = null
      this.items = this.measureItems()
    }
    const items = this.analyseItems
    if ( !items.length ) throw new Error(t('errors.nothing_to_export'))
    let x0 = Math.min(...items.map(i => i.left))
    const x1 = Math.max(...items.map(i => i.right))
    const top    = Math.min(...items.map(i => i.top)) - PAD
    const bottom = Math.max(...items.map(i => i.bottom)) + PAD
    let contentW = x1 - x0, contentH = bottom - top
    let {width, height} = opts
    const margin = marginsOf(opts.margin)
    const mh = margin.left + margin.right, mv = margin.top + margin.bottom
    let scale, slices
    if ( opts.mode == 'book' ) {
      scale  = this.bookScale(opts, contentW)
      // Systèmes réduits (#474) : centrés dans la largeur utile
      const fullW = (width - mh) / scale
      if ( fullW > contentW + 0.01 ) {
        x0 -= (fullW - contentW) / 2
        contentW = fullW
      }
      slices = this.paginate(top, bottom, (height - mv) / scale)
    } else {
      // Page unique : nomenclature, forme et analyse sur la même page,
      // jamais plus espacées que l'espace blanc vertical maximal (#343)
      this.placeLegendAbove(this.gapPx || 0)
      const all = this.items
      const t0 = Math.min(...all.map(i => i.top)) - PAD, b0 = Math.max(...all.map(i => i.bottom)) + PAD
      scale  = Math.min(1 / PX_PER_MM, (MAX_PDF_MM - mv) / (b0 - t0), (MAX_PDF_MM - mh) / contentW)
      width  = contentW * scale + mh
      height = (b0 - t0) * scale + mv
      const crop = opts.document == 'printer' ? CROP_ZONE_MM : 0
      return {width, height, margin, scale, x0, contentW, slices: [[t0, b0]], crop, double: !!opts.double}
    }
    // Forme : pages à elle seule, avant ou après la partition. En mode
    // livre, à sa propre échelle : sa largeur (construite sur celle de
    // la page, cf. FormeBuilder) remplit la largeur utile de la page
    const form = this.formItem
    if ( form ) {
      let fslices
      if ( opts.mode == 'book' ) {
        const fw = form.right - form.left, fscale = (width - mh) / fw
        fslices = this.formSlices(form, (height - mv) / fscale)
        fslices.forEach(sl => Object.assign(sl, {scale: fscale, x0: form.left, contentW: fw}))
      } else {
        fslices = [[form.top - PAD, form.bottom + PAD]]
      }
      // (pages liminaires : avant la partition, #476)
      fslices.forEach(sl => sl.kind = form.el.dataset.position == 'before' ? 'liminary' : 'form')
      form.el.dataset.position == 'before' ? slices.unshift(...fslices) : slices.push(...fslices)
    }
    // Nomenclature : première page, à elle seule
    const legend = !this.legendInline && this.items.find(i => i.el === this.legendEl)
    legend && slices.unshift(Object.assign([legend.top - PAD, legend.bottom + PAD], {kind: 'liminary'}))
    // Pages liminaires (page titre, faux-titre, copyright, table des
    // matières, page crédits)
    opts.liminary && this.addLiminaryPages(slices, opts, {width, height, margin})
    // Document pour imprimeur : page agrandie d'une bande où sont posées
    // les hirondelles (traits de coupe), cf. cropMarks
    const crop = opts.document == 'printer' ? CROP_ZONE_MM : 0
    return {width, height, margin, scale, x0, contentW, slices, crop, double: !!opts.double, headers: opts.headers || null}
  }

  /**
   * Pages liminaires (mode livre) ajoutées aux pages +slices+ : faux-titre,
   * copyright (en regard de la page titre, ou du faux-titre sans page
   * titre), page titre, table des matières (au début, après la page titre,
   * ou à la fin), page crédits (colophon, dernière page). Double page :
   * faux-titre, page titre et table des matières au recto, copyright au
   * verso (page blanche ajoutée si besoin). Chaque page : un bloc de la
   * taille de la page utile, à sa propre échelle (1 px = 1 px CSS), posé
   * au-dessus de la table. Aspect : thème de la sortie (cf. export_themes).
   */
  addLiminaryPages(slices, opts, {width, height, margin}){
    const lim = opts.liminary
    if ( !LIMINARY_KEYS.some(k => k != 'nomenclature' && lim[k]) ) return
    const theme = exportTheme(opts.theme)
    const variant = Object.assign({title: 'a', credits: 'center'}, theme.liminary || {})
    const font = (theme.styles.legend || {}).fontFamily || 'Georgia, serif'
    const W = (width - margin.left - margin.right) * PX_PER_MM
    const H = (height - margin.top - margin.bottom) * PX_PER_MM
    const infos = (Analyse.current && Analyse.current.infos) || {}
    const piece = String(infos.piece_title || infos.analyse_title || '').trim()
    const analyst = String(infos.analyst || '').trim()
    const T = (k, v) => t(`ui.panels.export.${k}`, v)
    const left0 = this.items.length ? Math.min(...this.items.map(i => i.left)) : 0
    let cursor = (this.items.length ? Math.min(...this.items.map(i => i.top)) : 0) - 2000
    const el = (tag, style, attrs = {}) => {
      const e = DCreate(tag, attrs)
      style && Object.assign(e.style, style)
      return e
    }
    const txt = (text, style) => el('DIV', Object.assign({textAlign: 'center', whiteSpace: 'pre-wrap'}, style), {text})
    const rule = () => el('DIV', {width: '40mm', borderTop: '0.6pt solid #222', margin: '5mm auto'})
    // Bloc d'une page (contenu posé à +top+ %, ou en bas)
    const newPage = (kind) => {
      const page = el('DIV', {position: 'absolute', left: `${left0}px`, width: `${W}px`, height: `${H}px`, fontFamily: font, color: '#000', overflow: 'hidden'}, {class: `sa-liminary sa-liminary-${kind}`})
      return page
    }
    const at = (page, top, ...children) => page.appendChild(el('DIV', {position: 'absolute', left: '0', right: '0', top: `${top}%`}, {inner: children}))
    const atBottom = (page, ...children) => page.appendChild(el('DIV', {position: 'absolute', left: '0', right: '0', bottom: '0'}, {inner: children}))
    const logo = () => {
      const rel = Credits.valueOf('logo')
      if ( !rel ) return null
      const img = el('IMG', {display: 'block', margin: '0 auto', maxWidth: '30mm', maxHeight: '18mm'}, {src: analyseUrl(rel)})
      return img
    }
    const creditsBlock = (lines) => el('DIV', {fontSize: '8.5pt', lineHeight: '1.6', textAlign: variant.credits == 'left' ? 'left' : 'center'}, {inner: lines.map(l => el('DIV', null, {text: l}))})
    const builders = {
        half: () => {
          const p = newPage('half')
          at(p, 22, txt(T('analysis_of', {title: piece}), {fontSize: '18pt', fontStyle: 'italic'}), txt(analyst, {fontSize: '12pt', marginTop: '6mm'}))
          return [p]
        }
      , title: () => {
          const p = newPage('title')
          const publisher = Credits.valueOf('publisher')
          const lg = logo()
          if ( variant.title == 'b' ) {
            at(p, 24, txt(T('analysis_of', {title: piece}), {fontSize: '26pt', fontStyle: 'italic'}), txt(analyst, {fontSize: '14pt', marginTop: '14mm'}))
            atBottom(p, ...[lg, publisher ? txt(publisher.toUpperCase(), {fontSize: '9pt', letterSpacing: '0.15em', marginTop: '4mm'}) : null].filter(Boolean))
          } else {
            publisher && at(p, 4, txt(publisher.toUpperCase(), {fontSize: '9pt', letterSpacing: '0.15em'}))
            at(p, 30, txt(T('analysis_of_alone'), {fontSize: '13pt', fontStyle: 'italic'}), rule(), txt(piece, {fontSize: '26pt', fontStyle: 'italic'}), rule(), txt(analyst, {fontSize: '14pt'}))
            lg && atBottom(p, lg)
          }
          return [p]
        }
      , copyright: () => {
          const p = newPage('copyright')
          atBottom(p, creditsBlock(Credits.lines(true)))
          return [p]
        }
      , credits: () => {
          const p = newPage('credits')
          atBottom(p, creditsBlock(Credits.lines(lim.copyright ? false : null)))
          return [p]
        }
      , toc: () => {
          // Titres de l'analyse (marques de titre), dans l'ordre de la page
          const titles = this.items.map(i => {
            const m = i.el.id.match(/^amark-(\d+)$/)
            const ao = m && AObjet.get(Number(m[1]))
            return ao && ao.type == 'lay' && ao.subtype == 'tit' ? {item: i, text: String(ao.content || '').trim(), level: Number(ao.data.level) || 1} : null
          }).filter(e => e && e.text).sort((a, b) => a.item.top - b.item.top)
          const pages = []
          let page = null, box = null
          const start = (first) => {
            page = newPage('toc')
            box = el('DIV', {position: 'absolute', left: '0', right: '0', top: '0'})
            first && box.appendChild(txt(T('toc_title'), {fontSize: '18pt', marginBottom: '10mm'}))
            page.appendChild(box)
            this.content.appendChild(page)
            pages.push(page)
          }
          start(true)
          this.tocNumbers = []
          titles.forEach(e => {
            const num = el('SPAN', {flexShrink: '0'}, {text: '000'})
            const line = el('DIV', {display: 'flex', alignItems: 'baseline', gap: '2mm', fontSize: e.level == 1 ? '12pt' : '11pt', margin: `${e.level == 1 ? 3 : 1.5}mm 0 0 ${(e.level - 1) * 8}mm`}, {inner: [
                el('SPAN', null, {text: e.text})
              , el('SPAN', {flex: '1', borderBottom: '1px dotted #888', transform: 'translateY(-0.3em)'})
              , num
            ]})
            box.appendChild(line)
            if ( box.getBoundingClientRect().height > H ) { line.remove() ; start(false) ; box.appendChild(line) }
            this.tocNumbers.push({item: e.item, span: num})
          })
          pages.forEach(p => p.remove())
          return pages
        }
    }
    const blank = () => {
      cursor -= 100
      return Object.assign([cursor, cursor + 1], {kind: 'liminary'})
    }
    const place = (pages, kind) => pages.map(p => {
      cursor -= H + 200
      p.style.top = `${cursor}px`
      this.content.appendChild(p)
      return {el: p, kind}
    })
    // Pages, avec leur côté imposé (double page)
    const front = []
    const push = (key, side) => lim[key] && front.push({pages: place(builders[key](), key == 'toc' ? 'toc' : 'liminary'), side})
    if ( lim.title ) { push('half', 'recto') ; push('copyright', 'verso') ; push('title', 'recto') }
    else { push('copyright', 'verso') ; push('half', 'recto') }
    lim.toc && lim.tocPosition != 'end' && push('toc', 'recto')
    const back = []
    lim.toc && lim.tocPosition == 'end' && back.push({pages: place(builders.toc(), 'toc')})
    lim.credits && back.push({pages: place(builders.credits(), 'liminary')})
    this.items = this.measureItems()
    const sliceOf = ({el, kind}) => {
      const it = this.items.find(i => i.el === el)
      const top = parseFloat(el.style.top)
      return Object.assign([top, top + H], {kind, scale: 1 / PX_PER_MM, x0: it ? it.left : left0, contentW: W})
    }
    const head = []
    front.forEach(({pages, side}) => {
      if ( opts.double && side && (head.length % 2 == 0) != (side == 'recto') ) head.push(blank())
      pages.forEach(p => head.push(sliceOf(p)))
    })
    slices.unshift(...head)
    back.forEach(({pages}) => pages.forEach(p => slices.push(sliceOf(p))))
    // Numéros de page de la table des matières (pages comptées toutes)
    ;(this.tocNumbers || []).forEach(({item, span}) => {
      const y = (item.top + item.bottom) / 2
      const i = slices.findIndex(sl => !sl.scale && y >= sl[0] && y < sl[1])
      span.textContent = i >= 0 ? String(i + 1) : ''
    })
  }

  /**
   * Entête et pied de page de la page +index+ (#476) : {header, footer}
   * ([gauche, centre, droite], marques remplacées), ou null (page non
   * numérotée : ni entête ni pied de page). Pages comptées toutes,
   * liminaires et blanches comprises.
   */
  headerFooter(layout, index){
    const hf = layout.headers
    if ( !hf ) return null
    const slice = layout.slices[index]
    const all = [...hf.header, ...hf.header_verso, ...hf.footer, ...hf.footer_verso]
    if ( all.every(v => !String(v).trim()) ) return null
    // Page non numérotée ?
    const items = this.itemsIn(slice)
    const legend = this.legendEl && items.some(i => i.el === this.legendEl)
    let numbered = true
    if ( slice.kind == 'liminary' && hf.noNumLiminary ) numbered = false
    if ( !items.length && hf.noNumBlank ) numbered = false
    if ( slice.kind == 'toc' && hf.noNumToc ) numbered = false
    if ( legend && hf.noNumNomenclature ) numbered = false
    if ( legend && this.legendNum == 'no-num' ) numbered = false
    if ( legend && this.legendNum == 'num' ) numbered = true
    // Texte incluant un fichier (#477) : « {include(…) no-num} » : page non
    // numérotée ; « {include(…) num} » : numérotée
    const incl = items.map(i => {
      const m = i.el.id.match(/^amark-(\d+)$/)
      const ao = m && AObjet.get(Number(m[1]))
      return ao ? [...String(ao.content || '').matchAll(INCLUDE_REG)].map(x => (x[2] || '').toLowerCase()) : []
    }).flat()
    if ( incl.includes('no-num') ) numbered = false
    if ( incl.includes('num') ) numbered = true
    if ( !numbered ) return null
    // Systèmes et mesures de la page
    const systems = items.map(i => i.el.id.match(/^systeme-(\d+)$/)).filter(Boolean).map(m => Systeme.all.find(s => s.index == Number(m[1]))).filter(Boolean)
    const first = systems[0], last = systems[systems.length - 1]
    const pos = sys => sys ? Systeme.all.indexOf(sys) + 1 : null
    const measureAt = (sys, end) => {
      if ( !sys || !sys.obj ) return null
      const r = sys.obj.getBoundingClientRect()
      return Forme.measureNumberAt(sys, end ? Forme.systemEndX(sys) - 1 : r.left + 1)
    }
    const infos = (Analyse.current && Analyse.current.infos) || {}
    const info = {p: index + 1, P: layout.slices.length, s: pos(first), S: pos(last), m: measureAt(first, false), M: measureAt(last, true), T: infos.piece_title || null, C: infos.composer || null, A: infos.analyst || null}
    // Double page : pages paires (verso) ; lignes verso vides : celles du recto
    const verso = layout.double && index % 2 == 1
    const useVerso = k => verso && hf[`${k}_verso`].some(v => String(v).trim())
    const pick = k => useVerso(k) ? hf[`${k}_verso`] : hf[k]
    const styles = hf.styles || {}
    const stylesOf = k => ((styles[k] || {})[useVerso(k) ? 'verso' : 'recto'] || [0, 1, 2].map(() => DEFAULT_HF_STYLE))
    return {
        header: pick('header').map(v => hfText(v, info)), footer: pick('footer').map(v => hfText(v, info))
      , styles: {header: stylesOf('header'), footer: stylesOf('footer')}
    }
  }

  /**
   * Place (mm, dans la page sans hirondelles) de l'entête ou du pied
   * (+k+) de la page +index+ : {top, height} ; hauteur : une ligne de son
   * plus grand texte (toutes les portions, recto et verso) ; décalage non
   * défini : centré dans sa marge
   */
  hfBox(layout, index, k){
    const hf = layout.headers, margin = pageMargins(layout, index)
    const styles = (hf.styles || {})[k]
    const all = styles ? [...styles.recto, ...(layout.double ? styles.verso : [])] : [DEFAULT_HF_STYLE]
    const height = Math.max(...all.map(st => lineHeightMm(st)))
    const room = k == 'header' ? margin.top : margin.bottom
    const given = hf[`${k}Offset`]
    const offset = null === given || undefined === given ? Math.max(0, (room - height) / 2) : given
    return {top: k == 'header' ? offset : layout.height - offset - height, height}
  }

  /**
   * Échelle (mm par px de la table) du mode livre : largeur des systèmes
   * sur la largeur utile de la page, réduite de +opts.reduction+ (%, #474)
   */
  bookScale(opts, contentW){
    if ( undefined === contentW ) {
      const items = this.analyseItems
      contentW = Math.max(...items.map(i => i.right)) - Math.min(...items.map(i => i.left))
    }
    return (opts.width - hMargins(opts.margin)) / contentW * ((Number(opts.reduction) || 100) / 100)
  }

  /**
   * Hauteur (px de la table) du plus haut bloc d'éléments (système avec
   * ses marques), jamais coupé entre deux pages (#474)
   */
  get tallestBlockPx(){
    const merged = []
    this.analyseItems.map(i => [i.top, i.bottom]).sort((a, b) => a[0] - b[0]).forEach(iv => {
      const last = merged[merged.length - 1]
      if ( last && iv[0] <= last[1] ) last[1] = Math.max(last[1], iv[1])
      else merged.push(iv.slice())
    })
    return Math.max(0, ...merged.map(([a, b]) => b - a))
  }

  /**
   * Hauteur (mm) qui manque à la page +opts+ (mode livre) pour le plus
   * haut bloc ; négative : place en trop (#474)
   */
  missingHeightMm(opts){
    if ( !this.analyseItems.length ) return -Infinity
    return this.tallestBlockPx * this.bookScale(opts) - (opts.height - vMargins(opts.margin))
  }

  /**
   * Page (1 : première, pages liminaires comprises) de chaque marque de
   * la copie, d'après les pages +layout+ (cf. layout) : celle qui contient
   * le milieu de la marque. @return Map(id de la marque => page)
   */
  pagesOfMarks(layout){
    const res = new Map()
    this.items.forEach(item => {
      const m = item.el.id.match(/^amark-(\d+)$/)
      if ( !m ) return
      const y = (item.top + item.bottom) / 2
      const i = layout.slices.findIndex(([y0, y1]) => y >= y0 && y < y1)
      i >= 0 && res.set(Number(m[1]), i + 1)
    })
    return res
  }

  /**
   * Pages de la forme (hauteur +pageH+ px) : coupées entre ses blocs,
   * un titre restant avec le bloc qui le suit
   */
  formSlices(form, pageH){
    const rects = Array.from(form.el.children).map(el => {
      const r = el.getBoundingClientRect()
      return {top: r.top - this.base.top, bottom: r.bottom - this.base.top, title: ['fsubtitle', 'fpart'].some(c => el.classList.contains(c))}
    })
    // Titre + bloc suivant : un seul morceau
    const parts = []
    rects.forEach((r, i) => {
      const prev = parts[parts.length - 1]
      if ( prev && prev.title ) { prev.bottom = r.bottom ; prev.title = r.title }
      else parts.push(Object.assign({}, r))
    })
    const slices = []
    let start = parts[0].top - PAD, end = start
    parts.forEach(p => {
      if ( p.bottom + PAD - start > pageH && end > start ) {
        slices.push([start, end])
        start = p.top - PAD
      }
      end = p.bottom + PAD
    })
    slices.push([start, end])
    return slices
  }

  /**
   * Coupe la hauteur [top, bottom] en pages de +pageH+ px, au milieu des
   * blancs entre les éléments quand c'est possible
   */
  paginate(top, bottom, pageH){
    const merged = []
    this.analyseItems.map(i => [i.top, i.bottom]).sort((a, b) => a[0] - b[0]).forEach(iv => {
      const last = merged[merged.length - 1]
      if ( last && iv[0] <= last[1] ) last[1] = Math.max(last[1], iv[1])
      else merged.push(iv.slice())
    })
    const cuts = merged.slice(1).map((iv, i) => (merged[i][1] + iv[0]) / 2)
    // Sauts de page (marques de mise en page, cf. respace)
    // (saut de page sans rien au-dessus : ignoré, #448)
    const breaks = (this.breaks || []).filter(b => b > top + PAD + 1 && b < bottom).sort((a, b) => a - b)
    const slices = []
    let y = top
    while ( bottom - y > 0.5 ) {
      const limit = y + pageH
      const forced = breaks.find(b => b > y + 1 && b <= limit)
      if ( forced ) { slices.push([y, forced]) ; y = forced ; continue }
      if ( limit >= bottom ) { slices.push([y, bottom]) ; break }
      const fit = cuts.filter(c => c > y + 1 && c <= limit)
      const cut = fit.length ? fit[fit.length - 1] : limit
      slices.push([y, cut])
      y = cut
    }
    return slices
  }

  itemsIn([y0, y1]){
    return this.items.filter(i => i.bottom > y0 && i.top < y1)
  }

  /* --- PDF --- */

  /**
   * Code HTML des pages (images en dur, originales) pour le processus
   * principal, qui en fait le PDF
   */
  async pdfData(layout){
    const embedded = this.content.cloneNode(true)
    const cache = new Map()
    for ( const img of embedded.querySelectorAll('img') ) {
      const src = img.getAttribute('src')
      if ( !src || src.startsWith('data:') ) continue
      cache.has(src) || cache.set(src, await dataUrl(src))
      img.setAttribute('src', cache.get(src))
    }
    const children = Array.from(embedded.children)
    // Aspect de l'analyse (modes gris, cf. Aspect.js)
    const aspect = Array.from(this.content.classList).filter(c => c.startsWith('aspect-')).join(' ')
    const {width, height, crop = 0} = layout
    const marks = crop ? cropMarksSvg(width, height, crop, 'position:absolute;left:0;top:0;') : ''
    const pages = layout.slices.map((slice, index) => {
      const margin = pageMargins(layout, index)
      const [y0, y1] = slice
      const {scale, x0, contentW} = Object.assign({}, layout, slice.scale ? slice : {})
      const s = scale * PX_PER_MM // px de page par px de table
      const inner = this.itemsIn(slice).map(i => children[i.index].outerHTML).join('\n')
      // Entête et pied de page (#476) : au milieu des marges haute et basse
      const hf = this.headerFooter(layout, index)
      // (dans les marges, à leur décalage ; style de chaque portion)
      const hfHtml = hf ? ['header', 'footer'].map(k => {
        const box = this.hfBox(layout, index, k)
        return `<div class="sa-${k}" style="position:absolute;top:${crop + box.top}mm;height:${box.height}mm;left:${margin.left + crop}mm;width:${width - margin.left - margin.right}mm;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;white-space:pre;">${hf[k].map((v, i) => `<span style="text-align:${['left', 'center', 'right'][i]};line-height:${box.height}mm;${hfCss(hf.styles[k][i])}">${escapeXml(v)}</span>`).join('')}</div>`
      }).join('\n') : ''
      return `<div class="pdf-page" style="width:${width + 2 * crop}mm;height:${height + 2 * crop}mm;">${marks}${hfHtml}
  <div style="position:absolute;overflow:hidden;left:${margin.left + crop}mm;top:${margin.top + crop}mm;width:${contentW * s}px;height:${(y1 - y0) * s}px;">
    <div style="position:absolute;left:0;top:0;transform:scale(${s});transform-origin:0 0;">
      <section id="content" class="${aspect}" style="position:absolute;margin:0 !important;left:${-x0}px;top:${-y0}px;width:${this.content.scrollWidth}px;height:${y1}px;">
${inner}
      </section>
    </div>
  </div>
</div>`
    })
    // Couleurs : celles du mode couleur (export en couleur) ou les gris
    // des pseudo-éléments (export sans couleur, cf. toGray)
    // (couleurs exactes des préférences, même si l'écran est en noir et
    // blanc, #321)
    const colorCss = this.colors && Analyse.current ? Analyse.current.stylesForModeColor(true) : ''
    // Polices du dossier « fonts » de l'analyse utilisées (#390)
    const html = pages.join('\n')
    const faces = await Fonts.fontFaces(Fonts.analyse.map(f => f.family).filter(f => html.includes(f)), dataUrl)
    const styles = `<style type="text/css">\n${faces}\n${PreferencesPanel.buildSelectorsInHead()}\n${TextStyles.scoped()}\n${colorCss}\n${this.grayCss || ''}\n</style>`
    return {code_html: styles + pages.join('\n'), width: width + 2 * crop, height: height + 2 * crop}
  }

  /* --- SVG --- */

  async svgPages(layout){
    this.prepareForSvg()
    this.images = new Map()
    const pages = []
    for ( const [index, slice] of layout.slices.entries() ) pages.push(await this.svgPage(layout, slice, index))
    return pages
  }

  /**
   * Pseudo-éléments (::before, ::after) changés en vrais éléments et
   * transformations relevées puis retirées (mesures sans transformation,
   * rendues ensuite par des groupes SVG)
   */
  prepareForSvg(){
    const style = DCreate('STYLE', {text: '.sa-nopseudo::before, .sa-nopseudo::after {content: none !important;}'})
    this.holder.appendChild(style)
    const all = Array.from(this.content.querySelectorAll('*'))
    const pseudos = []
    all.forEach(el => {
      ;['::before', '::after'].forEach(p => {
        const cs = getComputedStyle(el, p)
        if ( !cs.content || cs.content == 'none' || cs.content == 'normal' || cs.display == 'none' ) return
        const span = document.createElement('span')
        for ( const prop of cs ) span.style.setProperty(prop, cs.getPropertyValue(prop))
        span.textContent = cs.content.replace(/^["']|["']$/g, '')
        pseudos.push({el, span, before: p == '::before'})
      })
    })
    pseudos.forEach(({el, span, before}) => {
      el.classList.add('sa-nopseudo')
      before ? el.insertBefore(span, el.firstChild) : el.appendChild(span)
    })
    this.transforms = new Map()
    ;[this.content, ...this.content.querySelectorAll('*')].forEach(el => {
      const cs = getComputedStyle(el)
      if ( !cs.transform || cs.transform == 'none' ) return
      this.transforms.set(el, {matrix: cs.transform, origin: cs.transformOrigin.split(' ').map(parseFloat)})
    })
    this.transforms.forEach((v, el) => el.style.setProperty('transform', 'none', 'important'))
  }

  async svgPage(layout, slice, index = 0){
    const [y0, y1] = slice
    const {crop = 0} = layout
    const width = layout.width + 2 * crop, height = layout.height + 2 * crop, margin = pageMargins(layout, index)
    const {scale, x0, contentW} = Object.assign({}, layout, slice.scale ? slice : {})
    const parts = []
    for ( const item of this.itemsIn(slice) ) parts.push(await this.svgOf(item.el))
    const fonts = await this.svgFonts(parts.join('\n'))
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${num(width)}mm" height="${num(height)}mm" viewBox="0 0 ${num(width)} ${num(height)}">
<defs>${fonts}<clipPath id="page"><rect x="${num(x0)}" y="${num(y0)}" width="${num(contentW)}" height="${num(y1 - y0)}"/></clipPath></defs>
<g transform="translate(${num(margin.left + crop)} ${num(margin.top + crop)}) scale(${num(scale, 6)}) translate(${num(-x0)} ${num(-y0)})" clip-path="url(#page)">
${parts.join('\n')}
</g>
${this.svgHeaderFooter(layout, index)}
${crop ? cropMarksLines(layout.width, layout.height, crop) : ''}
</svg>
`
  }

  // Entête et pied de page de la page +index+ en SVG (#476, mm)
  svgHeaderFooter(layout, index){
    const hf = this.headerFooter(layout, index)
    if ( !hf ) return ''
    const {crop = 0} = layout, margin = pageMargins(layout, index)
    const xs = [margin.left, (layout.width + margin.left - margin.right) / 2, layout.width - margin.right].map(x => x + crop)
    const anchors = ['start', 'middle', 'end']
    return ['header', 'footer'].map(k => {
      const box = this.hfBox(layout, index, k)
      const y = crop + box.top + box.height / 2
      return hf[k].map((v, i) => v ? `<text class="sa-${k}" x="${num(xs[i])}" y="${num(y)}" text-anchor="${anchors[i]}" dominant-baseline="middle" ${hfSvgAttrs(hf.styles[k][i])} xml:space="preserve">${escapeXml(v)}</text>` : '').join('')
    }).join('\n')
  }

  /**
   * Polices de l'application (PhilNote) incluses dans le fichier quand
   * la page les utilise : affichage correct sans les installer
   */
  async svgFonts(code){
    const used = APP_FONTS.filter(f => new RegExp(`font-family="'?${f.family}['",]`).test(code) && (f.weight == 'normal' || /font-weight="(bold|[6-9]00)"/.test(code)))
    // (polices du dossier « fonts » de l'analyse, #390)
    const own = await Fonts.fontFaces(Fonts.analyse.map(f => f.family).filter(f => code.includes(f)), dataUrl)
    if ( !used.length ) return own ? `<style type="text/css"><![CDATA[\n${own}\n]]></style>` : ''
    this.fontData || (this.fontData = new Map())
    const faces = []
    for ( const f of used ) {
      if ( !this.fontData.has(f.file) ) this.fontData.set(f.file, await dataUrl(`assets/fonts/${f.file}`))
      faces.push(`@font-face { font-family: ${f.family}; font-weight: ${f.weight}; src: url(${this.fontData.get(f.file)}) format('opentype'); }`)
    }
    own && faces.push(own)
    return `<style type="text/css"><![CDATA[\n${faces.join('\n')}\n]]></style>`
  }

  async svgOf(el){
    const cs = getComputedStyle(el)
    if ( cs.display == 'none' || cs.visibility == 'hidden' ) return ''
    const r = this.rect(el)
    const out = []
    const tag = el.tagName.toLowerCase()
    if ( tag == 'img' ) {
      out.push(await this.svgImage(el, r))
    } else if ( tag == 'svg' ) {
      out.push(inlineSvg(new XMLSerializer().serializeToString(el), r))
    } else {
      out.push(boxSvg(cs, r))
      for ( const node of el.childNodes ) {
        if ( node.nodeType == Node.TEXT_NODE ) out.push(this.svgText(node, cs))
        else if ( node.nodeType == Node.ELEMENT_NODE ) out.push(await this.svgOf(node))
      }
    }
    let code = out.filter(Boolean).join('\n')
    if ( !code ) return ''
    const opacity = parseFloat(cs.opacity)
    if ( opacity < 1 ) code = `<g opacity="${num(opacity)}">\n${code}\n</g>`
    const tr = this.transforms.get(el)
    if ( tr ) {
      const ox = r.x + tr.origin[0], oy = r.y + tr.origin[1]
      code = `<g transform="translate(${num(ox)} ${num(oy)}) ${tr.matrix.replace(/,/g, ' ')} translate(${num(-ox)} ${num(-oy)})">\n${code}\n</g>`
    }
    return code
  }

  // Boite de l'élément en coordonnées de la table
  rect(el){
    const r = el.getBoundingClientRect()
    return {x: r.left - this.base.left, y: r.top - this.base.top, w: r.width, h: r.height}
  }

  async svgImage(img, r){
    const src = img.getAttribute('src')
    if ( !src ) return ''
    if ( !this.images.has(src) ) {
      if ( src.toLowerCase().endsWith('.svg') ) {
        const res = await fetch(src)
        this.images.set(src, {svg: await res.text()})
      } else {
        this.images.set(src, {data: await dataUrl(src)})
      }
    }
    const image = this.images.get(src)
    if ( image.svg ) return inlineSvg(image.svg, r)
    return `<image x="${num(r.x)}" y="${num(r.y)}" width="${num(r.w)}" height="${num(r.h)}" preserveAspectRatio="none" xlink:href="${image.data}"/>`
  }

  /**
   * Texte d'un nœud, une ligne SVG par ligne affichée
   */
  svgText(node, cs){
    const text = node.textContent
    if ( !text.trim() ) return ''
    const range = document.createRange()
    const runs = []
    let cur = null
    for ( let i = 0 ; i < text.length ; ++i ) {
      range.setStart(node, i) ; range.setEnd(node, i + 1)
      const rc = range.getClientRects()[0]
      if ( !rc ) continue
      // Même ligne : décalage vertical inférieur à la demi-hauteur
      // (glyphes surélevés de PhilNote, p.e. chiffrages des accords)
      if ( cur && Math.abs(rc.top - cur.top) < Math.max(rc.height, cur.height) / 2 ) { cur.text += text[i] ; continue }
      if ( /\s/.test(text[i]) ) continue
      cur = {text: text[i], left: rc.left, top: rc.top, height: rc.height}
      runs.push(cur)
    }
    const {ascent, descent} = fontMetrics(cs)
    const fill = color(cs.color)
    if ( !fill ) return ''
    // Souligné (style du texte, #469) : propre à l'élément ou à un parent
    // dans la marque (text-decoration ne s'hérite pas)
    let underline = false
    for ( let el = node.parentElement ; el && !underline ; el = el.classList.contains('amark') ? null : el.parentElement ) {
      underline = /underline/.test(getComputedStyle(el).textDecorationLine)
    }
    const attrs = [
        `font-family="${cs.fontFamily.replace(/"/g, "'")}"`
      , `font-size="${num(parseFloat(cs.fontSize))}"`
      , cs.fontWeight != '400' ? `font-weight="${cs.fontWeight}"` : ''
      , cs.fontStyle != 'normal' ? `font-style="${cs.fontStyle}"` : ''
      // (petites capitales : titre du thème « Tableau », #255)
      , cs.fontVariantCaps == 'small-caps' ? 'font-variant="small-caps"' : ''
      , cs.letterSpacing != 'normal' ? `letter-spacing="${num(parseFloat(cs.letterSpacing))}"` : ''
      , underline ? 'text-decoration="underline"' : ''
      , `fill="${fill.rgb}"`, fill.a < 1 ? `fill-opacity="${num(fill.a)}"` : ''
    ].filter(Boolean).join(' ')
    return runs.map(run => {
      let str = run.text.replace(/\s+/g, ' ').trimEnd()
      if ( cs.textTransform == 'uppercase' ) str = str.toUpperCase()
      else if ( cs.textTransform == 'lowercase' ) str = str.toLowerCase()
      const x = run.left - this.base.left
      const y = run.top - this.base.top + (run.height - (ascent + descent)) / 2 + ascent
      return `<text x="${num(x)}" y="${num(y)}" ${attrs} xml:space="preserve">${escapeXml(str)}</text>`
    }).join('\n')
  }
}

/* --- Fonctions utilitaires (SVG) --- */

// Propriétés de couleur examinées (export en couleur, #247)
const COLOR_PROPS = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'fill', 'stroke', 'text-decoration-color']
// Composantes [r, g, b, a] d'une couleur CSS calculée (rgb[a](…)), ou null
function rgbaOf(css){
  const m = String(css).match(/^rgba?\(([^)]+)\)$/)
  if ( !m ) return null
  const [r, g, b, a = 1] = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number)
  return [r, g, b, a]
}
// Couleur visible qui n'est pas un gris (écart entre composantes)
function isColored(css){
  const c = rgbaOf(css)
  return !!c && c[3] > 0 && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 12
}
// Gris de même luminance (transparence gardée)
function grayOf(css){
  const [r, g, b, a] = rgbaOf(css)
  const l = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
  return a < 1 ? `rgba(${l}, ${l}, ${l}, ${a})` : `rgb(${l}, ${l}, ${l})`
}

function num(n, decimals = 3){
  return String(Math.round(n * 10 ** decimals) / 10 ** decimals)
}

function escapeXml(str){
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// Couleur CSS → {rgb: '#rrggbb', a}, null si transparente
function color(css){
  const m = css && css.match(/rgba?\(([^)]+)\)/)
  if ( !m ) return null
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
  if ( a == 0 ) return null
  return {rgb: '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), a}
}

const metricsCache = new Map()
function fontMetrics(cs){
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  if ( !metricsCache.has(font) ) {
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.font = font
    const m = ctx.measureText('Hg')
    metricsCache.set(font, {ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent})
  }
  return metricsCache.get(font)
}

function radius(value, size){
  const v = parseFloat(value) || 0
  return String(value).endsWith('%') ? v * size / 100 : v
}

function dashArray(style, w){
  if ( style == 'dashed' ) return ` stroke-dasharray="${num(3 * w)} ${num(2 * w)}"`
  if ( style == 'dotted' ) return ` stroke-dasharray="${num(w)} ${num(w)}"`
  return ''
}

/**
 * Fond et bords d'une boite
 */
function boxSvg(cs, r){
  if ( r.w == 0 && r.h == 0 ) return ''
  const out = []
  const rx = Math.min(radius(cs.borderTopLeftRadius.split(' ')[0], r.w), r.w / 2)
  const ry = Math.min(radius(cs.borderTopLeftRadius.split(' ')[1] || cs.borderTopLeftRadius.split(' ')[0], r.h), r.h / 2)
  const bg = color(cs.backgroundColor)
  if ( bg ) {
    out.push(`<rect x="${num(r.x)}" y="${num(r.y)}" width="${num(r.w)}" height="${num(r.h)}"${rx ? ` rx="${num(rx)}" ry="${num(ry)}"` : ''} fill="${bg.rgb}"${bg.a < 1 ? ` fill-opacity="${num(bg.a)}"` : ''}/>`)
  }
  const sides = ['top', 'right', 'bottom', 'left'].map(side => {
    const w = parseFloat(cs.getPropertyValue(`border-${side}-width`)) || 0
    const style = cs.getPropertyValue(`border-${side}-style`)
    const c = color(cs.getPropertyValue(`border-${side}-color`))
    return {side, w, style, c, visible: w > 0 && c && !['none', 'hidden'].includes(style)}
  })
  const stroke = (s) => `stroke="${s.c.rgb}"${s.c.a < 1 ? ` stroke-opacity="${num(s.c.a)}"` : ''} stroke-width="${num(s.w)}"${dashArray(s.style, s.w)}`
  const [t0] = sides
  const uniform = sides.every(s => s.visible && s.w == t0.w && s.style == t0.style && s.c.rgb == t0.c.rgb && s.c.a == t0.c.a)
  // Coins arrondis sur des côtés non tous tracés (segment courbé, #371) :
  // un seul tracé, arcs compris
  const vis = sides.filter(s => s.visible)
  const corner = (k) => {
    const v = cs.getPropertyValue(`border-${k}-radius`).split(' ')
    return {x: Math.min(radius(v[0], r.w), r.w / 2), y: Math.min(radius(v[1] || v[0], r.h), r.h)}
  }
  const corners = {tl: corner('top-left'), tr: corner('top-right'), br: corner('bottom-right'), bl: corner('bottom-left')}
  const rounded = Object.values(corners).some(c => c.x > 0 && c.y > 0)
  if ( !uniform && rounded && vis.length && vis.every(s => s.w == vis[0].w && s.style == vis[0].style && s.c.rgb == vis[0].c.rgb && s.c.a == vis[0].c.a) ) {
    const h = vis[0].w / 2
    const x0 = r.x + h, y0 = r.y + h, x1 = r.x + r.w - h, y1 = r.y + r.h - h
    const c = Object.fromEntries(Object.entries(corners).map(([k, v]) => [k, {x: Math.max(0, v.x - h), y: Math.max(0, v.y - h)}]))
    const on = Object.fromEntries(sides.map(s => [s.side, s.visible]))
    const arc = (cc, x, y) => cc.x > 0 && cc.y > 0 ? `A ${num(cc.x)} ${num(cc.y)} 0 0 1 ${num(x)} ${num(y)}` : `L ${num(x)} ${num(y)}`
    // Pièces dans le sens des aiguilles : [visible, départ, tracé]
    const pieces = [
        [on.top,              [x0 + c.tl.x, y0], `L ${num(x1 - c.tr.x)} ${num(y0)}`]
      , [on.top || on.right,  [x1 - c.tr.x, y0], arc(c.tr, x1, y0 + c.tr.y)]
      , [on.right,            [x1, y0 + c.tr.y], `L ${num(x1)} ${num(y1 - c.br.y)}`]
      , [on.right || on.bottom, [x1, y1 - c.br.y], arc(c.br, x1 - c.br.x, y1)]
      , [on.bottom,           [x1 - c.br.x, y1], `L ${num(x0 + c.bl.x)} ${num(y1)}`]
      , [on.bottom || on.left, [x0 + c.bl.x, y1], arc(c.bl, x0, y1 - c.bl.y)]
      , [on.left,             [x0, y1 - c.bl.y], `L ${num(x0)} ${num(y0 + c.tl.y)}`]
      , [on.left || on.top,   [x0, y0 + c.tl.y], arc(c.tl, x0 + c.tl.x, y0)]
    ]
    // Départ juste après une pièce non tracée (tracé continu)
    const start = Math.max(0, pieces.findIndex((p, i) => !pieces[(i + 7) % 8][0] && p[0]))
    let d = '', prev = false
    for ( let k = 0 ; k < 8 ; ++k ) {
      const [visible, [sx, sy], cmd] = pieces[(start + k) % 8]
      if ( visible ) { d += `${prev ? '' : `M ${num(sx)} ${num(sy)} `}${cmd} ` }
      prev = visible
    }
    out.push(`<path d="${d.trim()}" fill="none" ${stroke(vis[0])}/>`)
  } else if ( uniform ) {
    const h = t0.w / 2
    out.push(`<rect x="${num(r.x + h)}" y="${num(r.y + h)}" width="${num(Math.max(0, r.w - t0.w))}" height="${num(Math.max(0, r.h - t0.w))}"${rx ? ` rx="${num(Math.max(0, rx - h))}" ry="${num(Math.max(0, ry - h))}"` : ''} fill="none" ${stroke(t0)}/>`)
  } else {
    sides.filter(s => s.visible).forEach(s => {
      const h = s.w / 2
      const line = {
          top:    [r.x, r.y + h, r.x + r.w, r.y + h]
        , bottom: [r.x, r.y + r.h - h, r.x + r.w, r.y + r.h - h]
        , left:   [r.x + h, r.y, r.x + h, r.y + r.h]
        , right:  [r.x + r.w - h, r.y, r.x + r.w - h, r.y + r.h]
      }[s.side]
      out.push(`<line x1="${num(line[0])}" y1="${num(line[1])}" x2="${num(line[2])}" y2="${num(line[3])}" ${stroke(s)}/>`)
    })
  }
  return out.join('\n')
}

/**
 * Code SVG (fichier ou élément) placé dans la boite +r+
 */
function inlineSvg(code, r){
  const doc = new DOMParser().parseFromString(code.substring(code.indexOf('<svg')), 'image/svg+xml')
  const svg = doc.documentElement
  if ( svg.nodeName != 'svg' ) return ''
  if ( !svg.getAttribute('viewBox') ) {
    const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'))
    if ( w && h ) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  }
  ;['x', 'y', 'width', 'height'].forEach((a, i) => svg.setAttribute(a, num([r.x, r.y, r.w, r.h][i])))
  svg.removeAttribute('style')
  return new XMLSerializer().serializeToString(svg)
}

async function dataUrl(src){
  // (image déjà en data URL, p.e. extrait pas encore enregistré)
  if ( /^data:/.test(src) ) return src
  const res = await fetch(src)
  if ( !res.ok ) throw new Error(t('errors.image_not_found', {src}))
  const blob = await res.blob()
  return await new Promise((ok, ko) => {
    const reader = new FileReader()
    reader.onload = () => ok(reader.result)
    reader.onerror = () => ko(reader.error)
    reader.readAsDataURL(blob)
  })
}

export const Exporter = new ExporterClass()

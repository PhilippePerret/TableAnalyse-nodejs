/*

  Panneau des préférences de l'analyse
  ------------------------------------

*/
import { DCreate, DGet, listen, stopEvent , IS_MAC } from './dom.js'
import { isBool } from './lib/common.js'
import { erreur, message } from './lib/Message.js'
import { Current } from './Current.js'
import { draggable } from './lib/interact.js'
import { Panneau } from './Panneau.js'
import { Preferences } from './Preferences.js'
import { ColumnsMenu } from './ColumnsMenu.js'
import { PreferencesAppData, BORDER_INTENSITY, HARMONY_VALUES, harmonyValuesFor } from './Preferences_AppData.js'
import { FIGURED_VALUES } from './lib/figuredBass.js'
import { Grid } from './Grid.js'
import { Systeme } from './Systeme.js'
import { UI } from './UI.js'
import { emit, once } from './events.js'
import { onKeyDownUniversel } from './KeyboardEvents.js'
import { t } from './i18n.js'
import { notationCss } from './Notation.js'
import { Verifications } from './Verifications.js'
import { invoke, isSpectator } from './api.js'
import { AObjet } from './AObjet.js'
import { setModified } from './Current.js'
import { Aspect } from './Aspect.js'
import { Reglette } from './Reglette.js'
import { holdRepeat, MultiField, repaintRange } from './RangeField.js'
import { Fonts } from './Fonts.js'
import { alignPicto, LINE_TYPES } from './pictos.js'
import { toExportPt, fromExportPt, fontSizeUnitOf, FONT_PT_MIN, FONT_PT_MAX } from './ExportSize.js'

// Groupes du panneau (titres : ui.prefs_groups.<id>)
// Traits (tableau de la section « Traits ») : [nom, préférence d'épaisseur]
const LINES_KEYS = [
    ['circle', 'border_circle'], ['box', 'border_box'], ['cellule', 'thiness_cellule_line']
  , ['text', 'thiness_border'], ['motif', 'thiness_motif_line'], ['segment', 'thiness_segment_line']
  , ['emprunt', 'border_emprunt'], ['cadence', 'border_cadence'], ['note', 'border_note']
  , ['form', 'border_form'], ['measure', 'border_measure'], ['text_note', 'border_text_note']
]
// Classes d'une marque de chaque type de trait (et bord sur son contenu)
// : intensité des traits sans réglage (cf. naturalIntensity, #410)
const NATURAL_PROBES = {
    circle: ['cir'], box: ['bbx box'], cellule: ['bbx cel'], text: ['bbx bxt']
  , motif: ['mot'], segment: ['seg h-up'], emprunt: ['emp'], cadence: ['cad']
  , note: ['not', true], form: ['bbx prt', true], measure: ['txt mes on-line', true], text_note: ['ntx l']
}
// Tailles (tableau de la section « Taille des marques », #281) : [nom,
// préférence]
const MARKS_KEYS = [
    ['accords', 'marque_accords_size'], ['harmonie', 'marque_harmonie_size'], ['degre', 'marque_degre_size'], ['cadence', 'marque_cadence_type_size']
  , ['modulation', 'marque_modulation_size'], ['emprunt', 'marque_emprunt_size'], ['cellule', 'marque_cellule_size']
  , ['motif', 'marque_motif_size'], ['pedale', 'marque_pedale_size']
  , ['ntx_l', 'marque_ntx_l_size'], ['ntx_n', 'marque_ntx_n_size']
  , ['partie', 'marque_partie_size'], ['section', 'marque_section_size'], ['segment', 'marque_segment_size']
]
// Bornes du curseur des valeurs numériques (#281) ; sinon de 0 au triple
// de la valeur par défaut
const RANGES = {
    systeme_width: [200, 4000], window_width: [400, 5000], window_height: [300, 3000]
  , last_scroll: [0, 50000], animation_tempo: [10, 240], top_first_system: [0, 2000]
  , measure_line_offset: [0, 2000], distance_systemes: [0, 1000], reglette_transparency: [0, 100], reglette_min_rate: [10, 60]
  , voice_delay: [0, 5], scroll_fine_step: [1, 200]
}
const rangeOf = dp => RANGES[dp.id] || (dp.id.startsWith('intensity_') ? [0, 100] : [0, Math.max(10, Math.ceil(Number(dp.default || 0) * 3))])
// Valeurs courantes (boutons des préférences de la fenêtre, #248)
const CURRENT_VALUES = {
    width:  () => window.outerWidth
  , height: () => window.outerHeight
  , scroll: () => Math.round(window.scrollY)
}
// Réglette des accords et des harmonies (#309)
const REGLETTE_KEYS = ['reglette_position_acc', 'reglette_position_har', 'reglette_hideable', 'reglette_aspect', 'reglette_transparency', 'reglette_size', 'reglette_min_rate']
// Textes longs (#390) : valeurs par défaut (cf. buildLongTextRows,
// longTextCss)
const LONG_TEXT_KEYS = ['font', 'size', 'style', 'leading', 'align', 'indent', 'hyphens', 'full_width', 'padding', 'columns', 'gutter', 'widows', 'orphans', 'line', 'border', 'sides', 'border_intensity', 'color', 'intensity'].map(k => `long_text_${k}`)
// Fenêtre à l'ouverture (#532) : bloc « À l'ouverture », réglages propres
// à l'analyse (cadenas fermé, inactif)
const WINDOW_OPEN_KEYS = ['window_width', 'window_height', 'last_scroll']

// Textes (#547) : tailles de « Gros » (1) à « Mini » (4)
const TEXT_SIZES = [1, 2, 3, 4]
// Préférence +k+ (font, size, style, color, intensity) de la taille +n+
const textKey = (n, k) => k == 'size' ? `marque_texte_size_${n}` : `marque_texte_${k}_${n}`
// « Moyen » identique aux textes longs (#547)
const TEXT_SAME_LONG = 'marque_texte_same_long'
const TEXT_KEYS = [TEXT_SAME_LONG, ...TEXT_SIZES.flatMap(n => ['font', 'size', 'style', 'color', 'intensity'].map(k => textKey(n, k)))]

const PREFS_GROUPS = [
    {id: 'general',  keys: ['autosave', 'theme', 'auto_update', 'help_format']}
  , {id: 'mark_values', keys: ['mark_creation_click', 'marks_suggestions']}
  , {id: 'notation', keys: ['notation_input', 'notation_display', 'note_char', 'harmony_system', 'chord_convention', 'harmony_values']}
  , {id: 'grid',     keys: ['adjust_same_mark', 'snap_for_adjust_pos', 'grid_horizontal_space', 'grid_vertical_space']}
  , {id: 'voice',    keys: ['voice_mic_open', 'voice_delay']}
  , {id: 'measures', keys: ['measure_line_offset', 'distance_after_measure_line', 'marque_measure', 'color_mesure', 'measure_in_texts']}
  , {id: 'reglette', keys: REGLETTE_KEYS}
  , {id: 'systems',  keys: ['lock_systems', 'systeme_width', 'top_first_system', 'distance_systemes', 'max_table_blank', 'export_systems_gap']}
  , {id: 'marks',    keys: MARKS_KEYS.map(([, k]) => k)}
  , {id: 'form',     keys: ['form_height_1', 'form_height_2', 'form_height_3', 'form_position']}
  , {id: 'texts',    keys: TEXT_KEYS}
  , {id: 'long_texts', keys: LONG_TEXT_KEYS}
  , {id: 'layout',   keys: [1, 2, 3].flatMap(n => ['font', 'size', 'before', 'after'].map(k => `layout_title_${n}_${k}`))}
  , {id: 'lines',    keys: LINES_KEYS.flatMap(([, k]) => [k, BORDER_INTENSITY[k]])}
  , {id: 'colors',   keys: ['color_accords', 'color_harmonie', 'color_mark_parties', 'color_mark_sections', 'color_cellule', 'color_modulations', 'color_emprunts', 'color_segments']}
  , {id: 'window',   keys: [...WINDOW_OPEN_KEYS, 'scroll_fine_step']}
  , {id: 'animation', keys: ['animate', 'animation_tempo']}
]

class PreferencesPanelClass {

toggle(){
  this.panneau.toggle.call(this.panneau)
  this.obj && this.updateHarmonySystemState()
  isSpectator() && this.obj && this.lockAnalysePrefs()
}

/**
 * Participant d'un partage (#512) : réglages de l'analyse inactifs ;
 * seuls ceux de l'application restent modifiables
 */
lockAnalysePrefs(){
  this.obj.querySelectorAll('input, select, textarea, button').forEach(el => {
    if ( el.closest('div.buttons, .pref-version') ) return
    const row = el.closest('div.type-valeur, div.div-data')
    const field = row && row.querySelector('[id^="pref-"]')
    const dp = field && PreferencesAppData[field.id.replace(/^pref-/, '')]
    el.disabled = !(dp && dp.app)
  })
  this.obj.querySelectorAll('button.btn-defaults').forEach(b => b.disabled = true)
}
get panneau(){return this._pano || (this._pano = new Panneau(this))}
get panneauId(){return 'preferences-panel'}
get panneauTitle(){return t('ui.panels.prefs.title')}
get panneauFixedPosition(){return true} // toujours au même endroit (#239)
onKeyPress(e){
  var returnU = onKeyDownUniversel(e)
  if ( isBool(returnU) ) return returnU
}

/**
 * Bouton « Appliquer » de la préférence +key+ : traitement propre
 * (onApply_<key>) ou, sinon, styles (taille, épaisseur), couleurs et
 * traitement du changement (onChange_<key>). +old+ : valeur avant le
 * changement
 */
apply(key, old){
  if ( 'function' == typeof this[`onApply_${key}`] ) return this[`onApply_${key}`]()
  const dp = PreferencesAppData[key]
  if ( dp.border ) return this.applyBorder(key, old)
  dp.selector && this.updateStylesInHead()
  dp.typeV == 'color' && Current.analyse && Current.analyse.updateModeColor()
  'function' == typeof this[`onChange_${key}`] && this[`onChange_${key}`](old)
}

/**
 * Épaisseur ou intensité de bord par défaut +key+ (cf. :border, la
 * propriété) changée : appliquée aux marques de ce type qui suivent la
 * valeur par défaut ; celles qui ont leur propre valeur la gardent (#410)
 */
async applyBorder(key, old){
  this.updateStylesInHead()
}

// Mesure des notes de texte dans les textes (#465) : textes réécrits
// (après l'enregistrement de la valeur)
onChange_measure_in_texts(){
  setTimeout(() => emit('variables:refresh'), 0)
}

// +old+ (valeur précédente) : tout ce qui suit la ligne de chaque système
// (sans distance propre) est décalé d'autant (#300)
onChange_measure_line_offset(old){
  const value = Number(Preferences.getValueOf('measure_line_offset'))
  if ( null == old || '' === old || isNaN(Number(old)) ) return Systeme.placeMeasureNumbers(value)
  // (préférence déjà changée : ancienne valeur remise le temps de relever
  // l'appartenance des marques)
  Preferences.set('measure_line_offset', old)
  Systeme.changeMeasureOffsets(() => Preferences.set('measure_line_offset', value))
}
onApply_top_first_system(){
  Systeme.moveToFirstSystemTop()
}
onApply_distance_systemes(){
  Systeme.spaceSystems()
}
onApply_distance_after_measure_line(){
  Systeme.spaceAfterMeasureLines()
}
onChange_systeme_width(){
  Current.analyse && Current.analyse.fitWindowToSystems()
}
onChange_lock_systems(){
  Systeme.toggleLock(null, Preferences.getValueOf('lock_systems'))
}
onChange_thiness_cellule_line(){
  Grid.bSnap = Preferences.getValueOf('thiness_cellule_line')
}
onChange_grid_horizontal_space(){
  Grid.hSnap && (Grid.hSnap = Number(Preferences.getValueOf('grid_horizontal_space')))
  UI.rebuildGrid()
}
onChange_grid_vertical_space(){
  Grid.vSnap && (Grid.vSnap = Number(Preferences.getValueOf('grid_vertical_space')))
  UI.rebuildGrid()
}
// Notation d'affichage des accords : police des marques (cf. Notation.js)
// Distance de magnétisation grisée, inaccessible, quand « Ajuster en
// hauteur les marques de même type » est décoché (#246)
onChange_adjust_same_mark(){
  const cb = DGet('#pref-adjust_same_mark'), field = DGet('#pref-snap_for_adjust_pos')
  if ( !cb || !field ) return
  field.disabled = !cb.checked
  const row = field.closest('.div-data')
  row.classList.toggle('pref-disabled', !cb.checked)
  // Tout le texte de la ligne grisé (libellé, champ, unité ; la ligne
  // elle-même n'a pas de boite, cf. display: contents)
  ;[row, ...row.children].forEach(e => {
    e.style.opacity = cb.checked ? '' : '0.4'
    e.style.pointerEvents = cb.checked ? '' : 'none'
  })
}
// Réglette des accords et des harmonies (#309) : préférence enregistrée
// (avant l'enregistrement commun, cf. prepareOnChangeMethods), réglette
// refaite
reglettePref(key, rebuild = true){
  const field = DGet(`#pref-${key}`)
  field && field.tagName == 'SELECT' && Preferences.saveData(key, field.value)
  rebuild ? Reglette.update() : Reglette.restyle()
}
onChange_reglette_position_acc(){ this.reglettePref('reglette_position_acc') }
onChange_reglette_position_har(){ this.reglettePref('reglette_position_har') }
onChange_reglette_hideable(){ this.reglettePref('reglette_hideable') }
onChange_reglette_aspect(){ this.reglettePref('reglette_aspect', false) }
onChange_reglette_transparency(){ this.reglettePref('reglette_transparency', false) }
onChange_reglette_size(){ this.reglettePref('reglette_size', false) }
onChange_reglette_min_rate(){ this.reglettePref('reglette_min_rate', false) }
onChange_notation_display(){
  Preferences.saveData('notation_display', Preferences.getValueOf('notation_display'))
  this.updateStylesInHead()
}
// Convention pour les accords (#504) : harmonies proposées par défaut
// suivant la convention, sauf si l'utilisateur a redéfini les siennes
onChange_chord_convention(){
  const conv = Preferences.getValueOf('chord_convention')
  Preferences.saveData('chord_convention', conv)
  this.defaultHarmonyValues()
}
// Harmonies proposées par défaut suivant la convention et le système des
// harmonies, sauf si l'utilisateur a redéfini les siennes
defaultHarmonyValues(){
  const vals = harmonyValuesFor(Preferences.get('chord_convention'), Preferences.get('harmony_system'))
  const field = document.querySelector('#pref-harmony_values')
  const cur = String(field ? field.value : Preferences.get('harmony_values') || '').trim()
  if ( ![...Object.values(HARMONY_VALUES), FIGURED_VALUES].includes(cur) ) return
  Preferences.set('harmony_values', vals)
  Preferences.saveData('harmony_values', vals)
  field && (field.value = vals)
  Reglette.refresh && Reglette.refresh()
}
// Système des harmonies (degrés ou basse chiffrée) : aucune conversion ;
// harmonies existantes : alerte (chiffrages à corriger) ; convention des
// minuscules sans objet en basse chiffrée
onChange_harmony_system(){
  Preferences.saveData('harmony_system', Preferences.getValueOf('harmony_system'))
  this.hasHarmonies() && message(t('messages.harmony_system_change'))
  // (harmonies affichées suivant le système, cf. AMark#formated_content)
  AObjet.items.forEach(m => m.type == 'har' && m.contentSpan && (m.contentSpan.innerHTML = m.formated_content))
  this.defaultHarmonyValues()
  this.updateHarmonySystemState()
}
hasHarmonies(){
  return AObjet.items.some(o => o.type == 'har')
}
updateHarmonySystemState(){
  const sel = document.querySelector('#pref-harmony_system')
  if ( !sel ) return
  // (menu à colonnes : son bouton, cf. ColumnsMenu)
  const off  = sel.value == 'figured'
  const conv = document.querySelector('#pref-chord_convention')
  if ( conv ) {
    conv.disabled = off
    const btn = conv.closest('span.cm-menu')?.querySelector('button.cm-button')
    btn && (btn.disabled = off)
    conv.closest('div.div-data')?.classList.toggle('pref-off', off)
  }
}
// Caractère de note : textes des marques réécrits (#250)
onChange_note_char(){
  Preferences.saveData('note_char', Preferences.getValueOf('note_char'))
  AObjet.items.forEach(m => m.isMark && m.contentSpan && (m.contentSpan.innerHTML = m.formated_content))
}
onChange_theme(){
  const theme = Preferences.getValueOf('theme')
  const theme_data = Preferences.themes[theme]
  // console.debug("theme_data = ", theme_data)
  for (var key in theme_data) {
    if ( key == 'name' ) continue
    Preferences.set(key, theme_data[key])
    // (enregistré : application ou analyse si verrouillé, #346)
    Preferences.data[key] && Preferences.saveData(key, theme_data[key])
  }
  Preferences.set('theme', theme)
  Preferences.saveData('theme', theme)
  Aspect.apply()
  Current.analyse && Current.analyse.updateModeColor()
  /*
  |  Actualisation des codes en dur pour l'analyse courante
  */
  this.insertStylesCSSInHead()
}


/**
 * Appelé après le chargement de l'analyse (et donc, par exemple, la
 * fabrication des systèmes)
 */
afterLoadingAnalyse(){
  this.build()
  this.insertStylesCSSInHead();
  Aspect.apply()
  this.prepareOnChangeMethods()
  this.onChange_adjust_same_mark()
  // Couleurs des préférences (en gris hors mode couleur, #321)
  Current.analyse && Current.analyse.updateModeColor()
  // Accords qui se chevauchent, une fois les systèmes affichés
  once('systems:loaded', () => Verifications.schedule())
  Verifications.schedule()
  // Systèmes toujours verrouillés à l'ouverture
  Preferences.set('lock_systems', true)
  Systeme.systemsLocked = true
  Systeme.lockAll()
  emit('systems:locked', {locked: true})
}

prepareOnChangeMethods(){
  const my = this
  Object.values(PreferencesAppData).forEach(dpref => {
    if ( dpref.hidden ) return
    // (réglages à ligne propre, p.e. textes longs : enregistrés par leur
    // ligne, cf. buildLongTextRows)
    if ( dpref.type == 'custom' ) return
    const key = dpref.id
    // Valeurs numériques : cf. buildNumberControl
    if ( dpref.type == 'inputtext' && dpref.typeV == 'number' ) return
    const methChange = `onChange_${key}`
    const obj = DGet(`#pref-${key}`)
    if ( 'function' == typeof my[methChange] ) {
      listen(obj,'change', my[methChange].bind(my))
    }
    /*
    |   Dans tous les cas, on met une méthode lambda qui va consigner
    |   la valeur
    */
    var methode ;
    switch(dpref.type){
    case 'checkbox':
      methode = (function(key, obj){Preferences.saveData(key, obj.checked)}).bind(my, key, obj)
      break
    case 'inputtext':
      // Enregistrement (et application des styles) à chaque frappe
      // Épaisseur de bord par défaut : enregistrée par « Appliquer »
      // seulement (cf. applyBorder)
      if ( dpref.border ) return
      methode = (function(key, obj){
        Preferences.saveData(key, obj.value)
        Preferences.data[key].selector && this.updateStylesInHead()
      }).bind(my, key, obj)
      listen(obj,'input', methode)
      return
    case 'select':
      methode = (function(key, obj){Preferences.saveData(key, obj.value)}).bind(my, key, obj)
      break
    }
    listen(obj,'change', methode)
  })
}


/**
 * Méthode qui applique les préférences de style dans l'interface
 * 
 * Fonctionnement
 * --------------
 * On écrit une balise STYLE dans le dom, à la fin du HEAD (donc 
 * après toutes les définitions) où vont être reprises toutes les
 * valeurs en les affectant aux classes (selectors) adéquats.
 * Par exemple, la préférence 'marque_accords_size' définit la taille
 * des marques d'accord dans l'application Table d'analyse. Donc, on
 * met dans cette balise style :
 *    div.aobj.acc {font-size: <size>px;}
 * 
 * Dès qu'une préférence de ce type (on les reconnait au fait 
 * qu'elles définisssent la propriété 'selector') est modifiée, on 
 * actualise cette balise style.
 */
insertStylesCSSInHead(){
  const my = this
  if ( this.stylesTagInHead ) {
    this.updateStylesInHead()
  } else {
    this.stylesTagInHead = DCreate('STYLE',{id:'styles-selectors', type:'text/css', text: this.buildSelectorsInHead()})
    document.head.appendChild(this.stylesTagInHead)
    this.stylesTagInHead.disabled = false
  }
}
/**
 * Méthode pour actualiser les préférences dans les selectors de
 * head
 */
updateStylesInHead(){
  this.stylesTagInHead.innerHTML = this.buildSelectorsInHead()
  // (couleurs des traits modulées par leur intensité, #436)
  Current.analyse && DGet('style#mode_couleur') && Current.analyse.updateModeColor()
  // Tailles, écriture des accords : chevauchements à recontrôler
  Verifications.schedule()
}
/**
 * Règles CSS des textes longs d'après la section « Textes longs » des
 * préférences (#390) : réglages propres d'une marque (styles en ligne,
 * classes d'alignement) prioritaires
 */
// (exporté pour les exports, cf. Exporter)
buildSelectorsInHead(){
  const my = this
  var selectors = []
  selectors.push('/* Code produit automatiquement par les propriétés \'selector:\' des préférences */')
  Object.values(PreferencesAppData).forEach(dp => {
    if ( undefined == dp.selector ) return ;
    selectors.push(`${dp.selector} {${dp.selector_value.replace(/__VALUE__/g, Preferences.get(dp.id))}}`)
  })
  // Textes (#547), textes longs : valeurs par défaut (#390)
  selectors.push(textCss())
  selectors.push(longTextCss())
  // Notation des accords (police des marques)
  selectors.push(notationCss())
  selectors = selectors.join("\n")
  // console.debug("selectors = ", selectors)
  return selectors
}


// Construction du panneau
build(){
  if ( this.isBuilt ) {
    console.error("Le panneau préférences est déjà construit.")
    return
  }
  var o = DCreate('SECTION', {id:'preferences-panel', class:'hidden'})

  // Préférences par groupe (titre), puis celles d'aucun groupe
  const grouped = new Set(PREFS_GROUPS.flatMap(g => g.keys))
  const others  = Object.keys(PreferencesAppData).filter(k => !grouped.has(k))
  ;[...PREFS_GROUPS, {id: 'others', keys: others}].forEach(group => {
    const prefs = group.keys.map(k => PreferencesAppData[k]).filter(dp => dp && !dp.hidden)
    if ( !prefs.length ) return
    o.appendChild(DCreate('DIV', {class:'pref-group', text: t(`ui.prefs_groups.${group.id}`)}))
    if ( group.id == 'layout' ) return this.buildLayoutRows(o)
    if ( group.id == 'texts' ) return this.buildTextRows(o)
    if ( group.id == 'long_texts' ) return this.buildLongTextRows(o)
    if ( group.id == 'window' ) return this.buildWindowRows(o, prefs)
    if ( group.id == 'lines' )  return this.buildLinesRows(o)
    if ( group.id == 'marks' )  return this.buildMarksRows(o)
    if ( group.id == 'measures' ) return this.buildMeasuresRows(o, prefs)
    prefs.forEach(dp => {
      this.buildPref(o, dp)
      dp.id == 'auto_update' && o.appendChild(this.buildVersionRow())
      // Convention des accords : sous-libellé de « Chiffrage accords »
      dp.id == 'chord_convention' && o.lastElementChild.classList.add('pref-indent', 'pref-sub')
    })
  })

  // Cadenas « analyse » de chaque réglage de l'application (#346),
  // troisième colonne
  // (lignes à cadenas propre : textes longs, traits)
  o.querySelectorAll('div.type-valeur:not(.own-lock)').forEach(row => {
    const field = row.querySelector('[id^="pref-"]')
    const key = field && field.id.replace(/^pref-/, '')
    row.appendChild(key && WINDOW_OPEN_KEYS.includes(key) ? this.buildLock(key, {fixed: true})
      : key && Preferences.hasLockUI(key) ? this.buildLock(key) : DCreate('SPAN', {class: 'pref-lock-none'}))
  })

  // Explication de chaque libellé au survol (#467)
  this.applyTitles(o)
  // (raccourci du défilement doux : Ctrl + Alt hors macOS, #532)
  IS_MAC || o.querySelectorAll('#div-scroll_fine_step label').forEach(l => {
    l.textContent = l.textContent.replace('⌘⌥', 'Ctrl+Alt+')
    l.title && (l.title = l.title.replaceAll('⌘⌥', 'Ctrl+Alt+'))
  })

  // Pied de page : « Réglages par défaut », « Enregistrer » (bouton par
  // défaut)
  const btnDefaults = DCreate('BUTTON', {class:'btn-defaults', text: t('ui.buttons.defaults')})
  listen(btnDefaults, 'click', this.resetToDefaults.bind(this))
  const btnSave = DCreate('BUTTON', {class:'btn-default', text: t('ui.buttons.save')})
  listen(btnSave, 'click', this.save.bind(this))
  o.appendChild(DCreate('DIV', {class:'buttons', inner: [btnDefaults, btnSave]}))

  document.body.appendChild(o)

  this.obj = o
  this.observe()

  this.isBuilt = true

}

/**
 * Cadenas « analyse » du réglage +key+ (#346) : coché, le réglage ne vaut
 * que pour l'analyse courante ; décoché, il reprend celui de
 * l'application
 */
buildLock(keyOrKeys, {fixed = false} = {}){
  // (plusieurs réglages sur une ligne : un seul cadenas pour tous)
  // (+fixed+ : réglage propre à l'analyse, cadenas fermé et inactif, #532)
  const keys = [keyOrKeys].flat()
  const key = keys[0]
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '16') ; svg.setAttribute('height', '16')
  svg.setAttribute('class', 'lock-picto')
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag) ; Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v))) ; svg.appendChild(e) ; return e }
  el('rect', {x: 3, y: 7, width: 10, height: 7.5, rx: 1.2, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4'})
  const shackle = el('path', {fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round'})
  const cb = DCreate('INPUT', {type: 'checkbox', class: 'lock-cb', id: `lock-${key}`})
  const draw = () => {
    // Fermé : anse posée des deux côtés ; ouvert : anse levée à droite
    shackle.setAttribute('d', cb.checked ? 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2' : 'M5.5 7V5a2.5 2.5 0 0 1 5 0v-0.5')
    lab.classList.toggle('locked', cb.checked)
  }
  const lab = DCreate('LABEL', {class: 'pref-lock', for: cb.id, title: t(fixed ? 'ui.prefs_lock.fixed' : 'ui.prefs_lock.title'), inner: [cb]})
  lab.appendChild(svg)
  lab.appendChild(DCreate('SPAN', {text: t('ui.prefs_lock.label')}))
  cb.checked = fixed || Preferences.isLocked(key)
  draw()
  if ( fixed ) {
    cb.disabled = true
    lab.classList.add('fixed')
    return lab
  }
  listen(cb, 'click', e => e.stopPropagation())
  listen(cb, 'change', () => {
    keys.forEach(key => {
      const old = Preferences.get(key)
      Preferences.setLocked(key, cb.checked)
      // Déverrouillé : valeur de l'application, appliquée
      if ( !cb.checked && String(Preferences.get(key)) !== String(old) ) {
        Preferences.set(key, Preferences.get(key))
        this.apply(key, old)
      }
    })
    draw()
  })
  return lab
}

/**
 * Version de l'application (#249) : « Vérifier la version » (version
 * publiée comparée à celle chargée), « Actualiser maintenant » (page de
 * téléchargement), possible quand les versions diffèrent
 */
buildVersionRow(){
  const T = (k, d) => t(`ui.prefs_version.${k}`, d)
  const status   = DCreate('SPAN', {class: 'pref-version-status'})
  const btnCheck = DCreate('BUTTON', {class: 'btn-check-version', text: T('check')})
  const btnNow   = DCreate('BUTTON', {class: 'btn-update-now', text: T('update_now')})
  btnNow.disabled = true
  listen(btnCheck, 'click', async (e) => {
    stopEvent(e)
    status.textContent = T('checking')
    btnNow.disabled = true
    try {
      const res = await invoke('app:checkVersion')
      status.textContent = T(res.different ? 'available' : 'up_to_date', res)
      btnNow.disabled = !res.different
    } catch(err) {
      status.textContent = T('error', {error: err.message})
    }
  })
  listen(btnNow, 'click', (e) => {
    stopEvent(e)
    invoke('app:openDownloadPage').catch(err => erreur(err.message))
  })
  return DCreate('DIV', {class: 'div-data pref-version', inner: [btnCheck, btnNow, status]})
}

/**
 * Ligne de la grille (colonne 1 : libellé, colonne 2 : réglage) de la
 * préférence +key+, libellé +main+ et, éventuellement, sous-libellé
 * discret +sub+ (aligné à droite dans la colonne 1), #306
 */
subRow(o, key, main, sub){
  const dp = PreferencesAppData[key]
  if ( !dp ) return
  const div = this.buildInputText(dp)
  const lab = div.querySelector('label')
  lab.textContent = ''
  main && lab.appendChild(DCreate('SPAN', {class: 'main', text: main}))
  // Sous-libellé (« police », « espace avant »…) en tête de la colonne
  // des réglages, aligné sur les noms des Traits (« épaisseur », #431)
  const cell = div.querySelector('span.pref-field')
  sub && cell && cell.insertBefore(DCreate('LABEL', {class: 'sub', for: lab.htmlFor, text: sub}), cell.firstChild)
  div.classList.add('pref-row')
  o.appendChild(div)
}

/**
 * Section « Textes » (#547) : une taille (« Gros » à « Mini ») par deux
 * lignes : police, taille, style ; couleur, intensité. « Moyen » : case
 * « Identique aux textes longs » (cochée : ses réglages inactifs).
 */
// Lignes « Textes » refaites (valeurs changées ailleurs, p.e. « Définir
// comme préférence » d'un texte)
refreshTextRows(){
  const block = this.obj && this.obj.querySelector('div.texts-block')
  if ( !block ) return
  const box = DCreate('DIV')
  this.buildTextRows(box)
  block.replaceWith(box.children[0])
}
buildTextRows(o){
  // (taille en pt d'export, enregistrée en px de la table, #413)
  const sizeStep = (W, n) => {
    const st = W.stepper('size', {min: FONT_PT_MIN, max: FONT_PT_MAX, conv: {view: v => toExportPt(v, 'px'), store: v => fromExportPt(v, 'px')}})
    const f = st.querySelector('input')
    f.dataset.fontSize = 'px' ; f.dataset.key = textKey(n, 'size')
    return st
  }
  const block = DCreate('DIV', {class: 'lt-block texts-block'})
  const box = DCreate('DIV', {class: 'lt-box'})
  block.appendChild(box)
  const R = (label, keys, items) => DCreate('DIV', {class: 'lt-row', inner: [
      DCreate('LABEL', {class: 'lt-lab', text: label}), DCreate('SPAN', {class: 'pref-field lt-f', inner: items})
    , this.buildLock(keys)
  ]})
  TEXT_SIZES.forEach(n => {
    const set = (k, v) => {
      const key = textKey(n, k)
      Preferences.set(key, v)
      Preferences.saveData(key, v)
      this.updateStylesInHead()
    }
    const W = textWidgets(k => textKey(n, k), k => Preferences.get(textKey(n, k)), set)
    const [picker, colorField] = W.color('color')
    const rows = [
        R(t(`ui.marks.texts.size${n}.name`), ['font', 'size', 'style'].map(k => textKey(n, k)), [W.font('font'), sizeStep(W, n), W.unit('pt'), W.style('style')])
      , R('', ['color', 'intensity'].map(k => textKey(n, k)), [picker, colorField, DCreate('SPAN', {class: 'lt-named', inner: [W.inlineSub(t('ui.prefs_long_text.intensity_sub')), W.stepper('intensity', {max: 100, width: '2.4em'}), W.unit('%')]})])
    ]
    if ( n == 2 ) {
      // « Identique aux textes longs » : cochée, réglages inactifs
      const same = DCreate('INPUT', {type: 'checkbox', id: `pref-${TEXT_SAME_LONG}`})
      same.checked = !!Preferences.get(TEXT_SAME_LONG)
      const sameRow = R('', [TEXT_SAME_LONG], [W.inlineSub(t('ui.prefs_texts.same_long')), same])
      const lock = () => rows.forEach(r => { r.classList.toggle('off', same.checked) ; r.querySelectorAll('span.lt-f input, span.lt-f select, span.lt-f button').forEach(el => el.disabled = same.checked) })
      listen(same, 'change', () => {
        Preferences.set(TEXT_SAME_LONG, same.checked)
        Preferences.saveData(TEXT_SAME_LONG, same.checked)
        this.updateStylesInHead()
        lock()
      })
      lock()
      rows[0].querySelector('label.lt-lab').textContent = ''
      const lab = sameRow.querySelector('label.lt-lab')
      lab.textContent = t(`ui.marks.texts.size${n}.name`)
      // (explications, cf. applyTitles)
      lab.dataset.titleKey = textKey(n, 'font')
      sameRow.querySelector('label.inline').dataset.titleKey = TEXT_SAME_LONG
      rows.unshift(sameRow)
    }
    rows.forEach(r => box.appendChild(r))
  })
  o.appendChild(block)
}

/**
 * Section « Textes longs » (#390) : réglages liés sur une même ligne,
 * sans curseur (charte des panneaux) ; chaque ligne fixable pour
 * l'analyse (cadenas, tous ses réglages). Effet immédiat (règles CSS,
 * cf. longTextCss).
 */
// Lignes « Textes longs » refaites (valeurs changées ailleurs, p.e.
// « Définir comme préférence » d'un texte long)
refreshLongTextRows(){
  if ( !this.obj ) return
  const block = this.obj.querySelector('div.lt-block.long-block')
  if ( !block ) return
  const box = DCreate('DIV')
  this.buildLongTextRows(box)
  block.replaceWith(box.children[0])
}
/**
 * Section « Fenêtre » (#532) : bloc « À l'ouverture » (taille, défilement,
 * propres à l'analyse), puis le pas du défilement doux
 */
buildWindowRows(o, prefs){
  const box = DCreate('DIV', {class: 'lt-box'})
  o.appendChild(DCreate('DIV', {class: 'lt-block win-block', inner: [DCreate('DIV', {class: 'lt-gname', text: t('ui.prefs_window.open')}), box]}))
  prefs.forEach(dp => this.buildPref(WINDOW_OPEN_KEYS.includes(dp.id) ? box : o, dp))
  // « pas de » devant le champ du défilement doux
  const field = o.querySelector('#div-scroll_fine_step > span.pref-field')
  field && field.prepend(DCreate('LABEL', {class: 'sub inline', for: 'pref-scroll_fine_step', text: t('ui.prefs_window.step')}))
}

buildLongTextRows(o){
  const L = k => t(`ui.prefs_long_text.${k}`)
  const P = k => Preferences.get(`long_text_${k}`)
  const set = (k, v) => {
    const key = `long_text_${k}`
    Preferences.set(key, v)
    Preferences.saveData(key, v)
    this.updateStylesInHead()
    // (colonnes visibles des textes longs, #393)
    AObjet.items.forEach(m => m.isLongText && m.updateColumnGuides && m.updateColumnGuides())
  }
  const W = textWidgets(k => `long_text_${k}`, P, set)
  const { unit, stepper, inlineSub } = W
  const font = W.font('font')
  // Alignement : pictos
  const aligns = ['left', 'center', 'right', 'justify'].map(v => {
    const input = DCreate('INPUT', {type: 'radio', name: 'pref-long_text_align', value: v})
    input.checked = P('align') == v
    listen(input, 'change', () => input.checked && set('align', v))
    return DCreate('LABEL', {class: 'align-choice', title: t(`ui.panels.border.align_${v}`), inner: [input, alignPicto(v)]})
  })
  // Césures
  const hyphens = DCreate('INPUT', {type: 'checkbox', id: 'pref-long_text_hyphens'})
  hyphens.checked = !!P('hyphens')
  listen(hyphens, 'change', () => set('hyphens', hyphens.checked))
  // Marges : haut, droite, bas, gauche
  const pads = (marginsOfText(P('padding')))
  const padding = new MultiField({names: ['top', 'right', 'bottom', 'left'].map(k => t(`ui.panels.border.side_${k}`)), values: pads, min: 0, max: 300, steppers: false, onInput: vs => set('padding', vs.every(v => v == vs[0]) ? vs[0] : vs.join(' '))})
  padding.obj.id = 'pref-long_text_padding'
  // Traits : type, épaisseur (0 : sans)
  const line = DCreate('SELECT', {id: 'pref-long_text_line', inner: LINE_TYPES.map(v => DCreate('OPTION', {value: v, text: t('ui.panels.liaison.lines')[v]}))})
  line.value = P('line')
  listen(line, 'change', () => set('line', line.value))
  // Couleur
  const [picker, colorField] = W.color('color')
  // Style (gras, italique, souligné, #516)
  const styleBox = W.style('style')
  // Pleine largeur (#516)
  const full = DCreate('INPUT', {type: 'checkbox', id: 'pref-long_text_full_width'})
  full.checked = !!P('full_width')
  listen(full, 'change', () => { set('full_width', full.checked) ; AObjet.items.forEach(m => m.isLongText && m.applyTextLayout()) })
  // Côtés des traits (#516) : chaque côté cliqué est tracé ou retiré
  const SIDES4 = ['top', 'right', 'bottom', 'left']
  const sidesOf = () => String(P('sides') ?? '').split(/\s+/).filter(d => SIDES4.includes(d))
  const sides = DCreate('DIV', {id: 'pref-long_text_sides', class: 'sides-box', inner: SIDES4.map(d => DCreate('SPAN', {class: `side side-${d}`, 'data-side': d}))})
  const drawSides = () => SIDES4.forEach(d => sides.querySelector(`.side-${d}`).classList.toggle('off', !sidesOf().includes(d)))
  listen(sides, 'click', e => {
    const d = e.target.closest('span.side') && e.target.closest('span.side').dataset.side
    if ( !d ) return
    const cur = sidesOf()
    set('sides', SIDES4.filter(x => x == d ? !cur.includes(x) : cur.includes(x)).join(' '))
    drawSides()
  })
  drawSides()
  // (nom d'un réglage sur la ligne, avec son champ)
  const named = (n, ...items) => DCreate('SPAN', {class: 'lt-named', inner: [inlineSub(n), ...items]})
  // Groupes (texte, mise en page, traits), libellés à droite, collés à
  // leurs réglages (#516)
  const R = (label, keys, items) => DCreate('DIV', {class: 'lt-row', inner: [
      DCreate('LABEL', {class: 'lt-lab', text: label}), DCreate('SPAN', {class: 'pref-field lt-f', inner: items})
    , this.buildLock(keys.map(k => `long_text_${k}`))
  ]})
  const group = (name, rows) => [DCreate('DIV', {class: 'lt-gname', text: name}), DCreate('DIV', {class: 'lt-box', inner: rows})]
  const sizeStep = stepper('size', {min: FONT_PT_MIN, max: FONT_PT_MAX, conv: {view: v => toExportPt(v, 'pt'), store: v => fromExportPt(v, 'pt')}})
  o.appendChild(DCreate('DIV', {class: 'lt-block long-block', inner: [
      ...group(L('group_text'), [
          R(L('font'), ['font', 'size', 'style'], [font, sizeStep, unit('pt'), styleBox])
        , R('', ['align'], aligns)
        , R('', ['color', 'intensity'], [picker, colorField, named(L('intensity_sub'), stepper('intensity', {max: 100, width: '2.4em'}), unit('%'))])
        , R(L('leading'), ['leading', 'indent'], [stepper('leading', {min: 0.5, max: 5, step: 0.1, width: '2.8em'}), named(L('indent_sub'), stepper('indent', {max: 300}), unit('px'))])
        , R(L('hyphens'), ['hyphens'], [hyphens])
      ])
    , ...group(L('group_layout'), [
          R(L('full_width'), ['full_width'], [full])
        , R(L('columns'), ['columns', 'gutter'], [stepper('columns', {min: 1, max: 12, width: '2em'}), named(L('gutter'), stepper('gutter', {max: 200, width: '2em'}), unit('px'))])
        , R(L('widows_label'), ['widows', 'orphans'], [stepper('widows', {min: 1, max: 9, width: '2em'}), named(L('orphans'), stepper('orphans', {min: 1, max: 9, width: '2em'}))])
        , R(L('margins'), ['padding'], [padding.obj, unit('px')])
      ])
    , ...group(L('group_traits'), [
          R('', ['line', 'border', 'sides'], [line, stepper('border', {max: 20, width: '2em'}), sides])
        , R(L('intensity'), ['border_intensity'], [stepper('border_intensity', {max: 100, width: '2.4em'}), unit('%')])
      ])
  ]}))
}

/**
 * Numéros de mesure (#507) : « Distance » seul, puis ses deux réglages
 * en retrait ; taille et couleur sur une même ligne (« Taille et
 * couleur », un cadenas pour les deux) ; « Écriture dans textes »
 */
buildMeasuresRows(o, prefs){
  const tmp = DCreate('DIV')
  prefs.forEach(dp => this.buildPref(tmp, dp))
  const rowOf = id => tmp.querySelector(`#pref-${id}`).closest('.div-data')
  // « Distance »
  o.appendChild(DCreate('DIV', {class: 'div-data type-valeur own-lock pref-head-row', inner: [
      DCreate('LABEL', {text: t('ui.prefs.measure_distance.label'), 'data-title-key': 'measure_distance'}), DCreate('SPAN'), DCreate('SPAN', {class: 'pref-lock-none'})
  ]}))
  ;['measure_line_offset', 'distance_after_measure_line'].forEach(id => {
    const r = rowOf(id) ; r.classList.add('pref-indent') ; o.appendChild(r)
  })
  // Taille et couleur
  const size = rowOf('marque_measure'), color = rowOf('color_mesure')
  const sizeLabel = size.querySelector('label')
  sizeLabel.textContent = t('ui.prefs.measure_size_color.label')
  sizeLabel.dataset.titleKey = 'measure_size_color'
  const cell = size.querySelector('span.pref-field')
  cell.classList.add('pref-pair')
  ;[...color.querySelector('span.pref-field').childNodes].forEach(n => cell.appendChild(n))
  size.classList.add('own-lock')
  size.appendChild(this.buildLock(['marque_measure', 'color_mesure']))
  o.appendChild(size)
  o.appendChild(rowOf('measure_in_texts'))
}

/**
 * Explication courte de chaque libellé (title), cf. ui.prefs_titles
 * (#467) : propre à la préférence, sinon commune à sa section (tailles,
 * traits, couleurs, titres) ; sous-libellés (taille, gouttière,
 * épaisseur…) : la leur
 */
applyTitles(o){
  const T = (k, p) => { const v = t(`ui.prefs_titles.${k}`, p) ; return v == `ui.prefs_titles.${k}` ? null : v }
  const keyOf = el => {
    // (libellé propre à une ligne composée, #507)
    if ( el.dataset.titleKey ) return el.dataset.titleKey
    if ( el.htmlFor ) return el.htmlFor.replace(/^pref-/, '')
    // (nom d'un second réglage sur la ligne : celui du champ qui le suit)
    if ( el.classList.contains('inline') ) { const f = el.nextElementSibling && el.nextElementSibling.querySelector('[id^="pref-"]') ; return f ? f.id.replace(/^pref-/, '') : null }
    const box = el.closest('span.pref-named, span.lt-named') || el.parentNode
    let f = box.querySelector('[id^="pref-"]')
    if ( !f ) { const r = box.querySelector('input[type="radio"][name^="pref-"]') ; return r ? r.name.replace(/^pref-/, '') : null }
    return f.id.replace(/^pref-/, '')
  }
  const lineKeys = new Set(LINES_KEYS.map(([, k]) => k))
  const markKeys = new Set(MARKS_KEYS.map(([, k]) => k))
  o.querySelectorAll('label, span.pref-name').forEach(el => {
    if ( el.closest('label.pref-lock, label.align-choice') || el.classList.contains('cb-label') ) return
    const label = el.textContent.trim()
    if ( !label ) return
    const key = keyOf(el)
    if ( !key ) return
    const sub = el.classList.contains('sub') || el.classList.contains('pref-name')
    let title
    const layout = key.match(/^layout_title_(\d)_(font|size|before|after)$/)
    if ( el.classList.contains('pref-name') ) title = T(key.startsWith('intensity_') ? 'sub_intensity' : 'sub_thickness')
    else if ( layout ) title = sub ? T(`sub_layout_${layout[2]}`) : T('_layout', {n: layout[1]})
    else if ( !sub && key == 'long_text_widows' ) title = T('long_text_widows_orphans')
    else title = T(key) || (markKeys.has(key) && T('_size_mark', {label})) || (lineKeys.has(key) && T('_line', {label})) || (/^color_/.test(key) && T('_color', {label}))
    title && (el.title = title)
  })
}

// Tailles (section « Taille des marques ») : une ligne par marque (#281)
buildMarksRows(o){
  MARKS_KEYS.forEach(([name, key]) => this.subRow(o, key, t(`ui.prefs_marks.kinds.${name}`)))
}

// Titres (section « Mise en page ») : police, taille, espace avant,
// espace après, une ligne chacun
buildLayoutRows(o){
  const S = k => t(`ui.prefs_rows.${k}`)
  ;[1, 2, 3].forEach(n => {
    this.subRow(o, `layout_title_${n}_font`,   t('ui.prefs_layout.level', {n}), S('font'))
    this.fontMenuFor(o, `layout_title_${n}_font`)
    this.subRow(o, `layout_title_${n}_size`,   '', S('size'))
    this.subRow(o, `layout_title_${n}_before`, '', S('before'))
    this.subRow(o, `layout_title_${n}_after`,  '', S('after'))
  })
}

// Police d'un titre : menu des polices (celles de l'analyse, puis celles
// du système), à la place du champ (même identifiant, « input » comme
// le champ : enregistrement et styles aussitôt), #507
fontMenuFor(o, key){
  const field = o.querySelector(`#pref-${key}`)
  if ( !field ) return
  const menu = DCreate('SELECT', {id: field.id, class: 'pref-font-menu'})
  const fill = fams => {
    const cur = String(Preferences.get(key) || '')
    menu.innerHTML = ''
    const all = [...Fonts.analyse.map(f => f.family), ...fams]
    cur && !all.includes(cur) && all.unshift(cur)
    ;[...new Set(all)].forEach(f => menu.appendChild(DCreate('OPTION', {value: f, text: f})))
    menu.value = cur
  }
  fill([])
  Fonts.systemFamilies().then(fill)
  field.replaceWith(menu)
}

// Traits (section « Traits », #403) : épaisseur et intensité sur une
// même ligne, nom de chacune au-dessus de son champ (charte), un seul
// cadenas pour les deux
buildLinesRows(o){
  const S = k => t(`ui.prefs_rows.${k}`)
  LINES_KEYS.forEach(([name, key]) => {
    const ikey = BORDER_INTENSITY[key]
    const w = this.buildInputText(PreferencesAppData[key])
    const i = this.buildInputText(PreferencesAppData[ikey])
    const col = (div, label) => DCreate('SPAN', {class: 'pref-named', inner: [DCreate('SPAN', {class: 'pref-name', text: label}), DCreate('SPAN', {class: 'pref-named-field', inner: [...div.querySelector('span.pref-field').childNodes]})]})
    const field = DCreate('SPAN', {class: 'pref-field', inner: [col(w, S('thickness')), col(i, S('intensity'))]})
    const row = DCreate('DIV', {class: 'div-data type-valeur pref-row own-lock', inner: [DCreate('LABEL', {for: `pref-${key}`, text: t(`ui.prefs_lines.kinds.${name}`)}), field, this.buildLock([key, ikey])]})
    o.appendChild(row)
  })
}

// Ouverture : intensités des traits non réglées affichées (#410)
onOpen(){
  this.showNaturalIntensities()
  this.refreshFontSizes()
}
/**
 * Tailles de police affichées en pt d'export (#413) : recalculées
 * (format de page, marges, largeur des systèmes changés ailleurs)
 */
refreshFontSizes(){
  if ( !this.obj ) return
  this.obj.querySelectorAll('input[data-font-size]').forEach(field => {
    const v = toExportPt(Preferences.get(field.dataset.key), field.dataset.fontSize)
    field.value = String(v)
    const slider = field.closest('.pref-slider')?.querySelector('input[type="range"]')
    slider && (slider.value = String(v))
  })
  const lt = this.obj.querySelector('#pref-long_text_size')
  lt && (lt.value = decimal(toExportPt(Preferences.get('long_text_size'), 'pt')))
}
/**
 * Intensités des traits non réglées (préférence vide) : champ et curseur
 * à l'intensité des traits affichés, sans rien enregistrer (#410)
 */
showNaturalIntensities(){
  if ( !this.obj ) return
  LINES_KEYS.forEach(([name, key]) => {
    const ikey = BORDER_INTENSITY[key], v = Preferences.get(ikey)
    if ( '' !== v && null != v ) return
    const field = this.obj.querySelector(`#pref-${ikey}`)
    const n = field && this.naturalIntensity(name)
    if ( !field || '' === n ) return
    field.value = String(n)
    const slider = field.closest('.pref-named-field')?.querySelector('input[type="range"]')
    slider && (slider.value = String(n))
  })
}
/**
 * Intensité (0 à 100) des traits d'un type de marque +name+ (cf.
 * LINES_KEYS) sans réglage : celle de sa feuille de styles, lue sur un
 * élément témoin de la table (classes d'une vraie marque), ou '' si elle
 * n'est pas lisible
 */
naturalIntensity(name){
  const [cls, inner] = NATURAL_PROBES[name] || []
  if ( !cls || !UI.TableAnalyse ) return ''
  const o = DCreate('DIV', {class: `amark aobj ${cls}`, style: 'position:absolute;left:-10000px;top:0;visibility:hidden;'})
  const target = inner ? o.appendChild(DCreate('SPAN', {class: 'content', text: 'x'})) : o
  UI.TableAnalyse.appendChild(o)
  const cs = getComputedStyle(target)
  const side = ['top', 'right', 'bottom', 'left'].find(d => parseFloat(cs.getPropertyValue(`border-${d}-width`)) > 0)
  const rgb = side && cs.getPropertyValue(`border-${side}-color`).match(/[\d.]+/g)
  o.remove()
  return rgb ? Math.round(100 * (1 - (Number(rgb[0]) + Number(rgb[1]) + Number(rgb[2])) / 3 / 255)) : ''
}

buildPref(o, dp){
  if ( dp.type == 'inputtext'){
    o.appendChild(this.buildInputText(dp))
  } else if ( dp.type == 'checkbox' ) {
    o.appendChild(this.buildCheckBox(dp))
  } else if ( dp.type == 'select' ) {
    o.appendChild(this.buildMenuSelect(dp))
  } else if ( dp.type == 'pressoir' ) {
    o.appendChild(this.buildChoixPressoirs(dp))
  }
  // Si des précisions sont à apporter
  if ( dp.precision ) {
    o.appendChild(DCreate('DIV',{class:'description', text:dp.precision}))
  }
}

// « Réglages par défaut » : valeurs par défaut réaffectées à toutes les
// préférences du panneau
resetToDefaults(){
  Object.values(PreferencesAppData).forEach(dp => {
    if ( dp.hidden ) return
    Preferences.set(dp.id, dp.default)
    Preferences.saveData(dp.id, dp.default)
  })
  this.updateStylesInHead()
  Current.analyse && Current.analyse.updateModeColor()
  this.onChange_adjust_same_mark()
  Reglette.update()
  this.refreshFontSizes()
}

// Enregistrement des préférences de l'analyse, puis fermeture
save(){
  if ( !Current.analyse ) return erreur(t('errors.no_analyse_open'))
  Current.analyse.savePreferences()
  this.panneau.isOpened && this.toggle()
}

observe(){
  draggable(this.obj)
  listen(this.obj, 'dblclick', e => {
    console.log("-> double click préférences")
    return stopEvent(e)
  })
  // Pas de preventDefault : il empêcherait de cocher en cliquant le libellé
  listen(this.obj, 'click', e => { e.stopPropagation() })
}
 

buildMenuSelect(params){
  /**
   ** Construit et retourne un menu select
   **/
  const div = DCreate('DIV', {class:'div-data type-valeur'})

  const label = DCreate('LABEL', {for: `pref-${params.id}`, text: params.label })
  div.appendChild(label)

  const menu = DCreate('SELECT', {id: `pref-${params.id}`})
  // Texte après le menu (« + note », #506) : menu et texte dans une même
  // cellule, comme l'unité d'un champ
  if ( params.columns ) {
    // (menu en colonnes, #506 : le vrai menu reste, caché, dans la cellule)
    div.appendChild(new ColumnsMenu(menu, {heads: params.columns, rows: Object.fromEntries(params.values.map(v => [v.value, v.cols]))}).obj)
  } else if ( params.unite ) {
    div.appendChild(DCreate('SPAN', {class:'pref-field', inner: [menu, DCreate('SPAN', {class:'pref-unit', text: params.unite})]}))
  } else {
    div.appendChild(menu)
  }

  
  var values = params.values;
  if ( 'function' == typeof values) {
    values = values.call()
  }
  values.forEach( dvalue => {
    menu.appendChild( DCreate('OPTION',{value:dvalue.value, text:dvalue.name} ) )
  })
  const current = Preferences.get(params.id)
  null != current && (menu.value = current)
  // (menu en colonnes : valeur affichée)
  menu.dispatchEvent(new Event('cm-sync'))

  return div
}
/**
 * Construction d'un checkbox pour le panneau de préférences
 * 
 */
buildCheckBox(params){
  // Libellé en colonne 1, case en colonne 2 (#306)
  const d = DCreate('DIV', {class:'div-checkbox div-data type-valeur'})

  /*
  |  ID DOM de l'élément
  */
  const domId = `pref-${params.id}`

  // La case à cocher    
  const cb = DCreate('INPUT',{type:'checkbox', id: domId, value:params.value})

  if ( undefined == params.value ) {
    cb.checked = params.default
  } else {
    cb.checked = params.value
  }

  listen(cb, 'click', e => {
    e.stopPropagation()
    Preferences.set(params.id, !Preferences.get(params.id))
    return true
  })

  // Le label
  const lab = DCreate('LABEL', {for:domId, text: params.label})
  d.appendChild(lab)
  // (libellé propre de la case, p.e. « ouvert à l’activation »)
  const cbLab = params.cb_label ? [DCreate('LABEL', {for: domId, class: 'cb-label', text: params.cb_label})] : []
  d.appendChild(DCreate('SPAN', {class: 'pref-field', inner: [cb, ...cbLab]}))

  // listen(lab, 'click', e => {
  //   e.stopPropagation()
  //   return true
  // })

  // La description (if any)
  if (params.description){
    const dd = DCreate('DIV', {class:'description', text:params.description})
    d.appendChild(dd)
  };

  return d

}

/**
 * Construction d'un pressoir à valeurs pour le panneau des préférences
 * 
 */
buildChoixPressoirs(params){
  const my = this
  const div = DCreate('DIV', {id:`div-${params.id}`, class:'type-valeur div-data'})
  const lab = DCreate('LABEL', {for: params.id, text:params.label})
  div.appendChild(lab)
  const val = Number(Preferences.data[params.id].value||0)
  const btn = DCreate('BUTTON', {id:params.id, text: params.values[val]})
  btn.setAttribute('data-index', val)
  div.appendChild(btn)
  btn.addEventListener('click', function(e){
    let curIdx = Number(btn.getAttribute('data-index'))
    curIdx = (curIdx + 1) % params.values.length
    btn.innerHTML = params.values[curIdx]
    btn.setAttribute('data-index', curIdx)
    Preferences.saveData(params.id, curIdx)
  })
  // La description (if any)
  if (params.description){
    div.appendChild(DCreate('DIV', {class:'description', text:params.description}))
  };

  return div
}
/**
 * Construction d'un pressoir à valeurs pour le panneau des préférences
 * 
 * L'identifiant doit toujours être construit avec le nom :
 * 
 *    default-<nom de la propriété Preferences>
 * 
 * Par exemple, si la propriété est 'snap_width' (qu'on obtient dans
 * le programme par 'Preferences.snap_width') alors l'identifiant ici
 * doit être "default-snap_width"
 * 
 */
/**
 * Curseur « < [====] > » de la valeur numérique +params+ (champ +field+) :
 * le champ, le curseur et les flèches (± 1) changent la valeur, enregistrée
 * et appliquée tout de suite (cf. apply). Épaisseurs et intensités de bord
 * par défaut : styles à chaque changement, marques à valeur propre à la
 * fin du réglage seulement (question, cf. applyBorder)
 */
buildNumberControl(params, field){
  // Taille de police : affichée et saisie en pt d'export, enregistrée
  // dans son unité de la table (#413)
  const fsUnit = fontSizeUnitOf(params)
  const store = v => fsUnit ? fromExportPt(v, fsUnit) : v
  const [min, max] = fsUnit ? [FONT_PT_MIN, FONT_PT_MAX] : rangeOf(params)
  // Pas (1 par défaut ; p.e. 0,5 pour le taux de la réglette, #319)
  const stepSize = Number(params.step) || 1
  const slider = DCreate('INPUT', {type: 'range', min: String(min), max: String(max), step: String(stepSize)})
  const minus  = DCreate('BUTTON', {class: 'pref-step', text: '<'})
  const plus   = DCreate('BUTTON', {class: 'pref-step', text: '>'})
  const syncSlider = () => { const n = Number(field.value) ; '' !== field.value && !isNaN(n) && (slider.value = String(n), repaintRange(slider)) }
  syncSlider()
  let borderOld = null
  const set = (value, commit) => {
    const n = Number(value)
    if ( '' === String(value).trim() || isNaN(n) ) return
    const old = Preferences.get(params.id)
    if ( params.border && null === borderOld ) borderOld = old
    field.value = String(value)
    syncSlider()
    Preferences.saveData(params.id, fsUnit ? store(n) : field.value)
    if ( params.border ) {
      this.updateStylesInHead()
      if ( commit ) { const o = borderOld ; borderOld = null ; this.applyBorder(params.id, o) }
    } else {
      this.apply(params.id, old)
    }
  }
  // (frappe : styles seulement, tout de suite ; le reste — systèmes,
  // fenêtre… — à la validation, pour ne pas suivre « 1 », « 18 »…)
  listen(field,  'input',  () => params.selector ? set(field.value, false) : syncSlider())
  listen(field,  'change', () => set(field.value, true))
  listen(slider, 'input',  () => set(slider.value, false))
  listen(slider, 'change', () => set(slider.value, true))
  const step = d => () => {
    const v = Math.round((Number(field.value) || 0) / stepSize) * stepSize + d * stepSize
    const r = Math.round(v * 1000) / 1000
    // (pas propre : bornes du curseur respectées)
    set(params.step ? Math.max(min, Math.min(max, r)) : r, true)
  }
  // (souris tenue : la valeur défile, cf. holdRepeat)
  holdRepeat(minus, step(-1))
  holdRepeat(plus,  step(+1))
  // (charte des panneaux, #390 : curseur, puis « < [valeur] > » collés)
  minus.classList.add('range-step') ; plus.classList.add('range-step')
  field.classList.add('range-value')
  // (sans curseur : formulaires courts ; curseur seul quand la valeur
  // n'est pas affichée, p.e. taux de la réglette)
  return DCreate('SPAN', {class: 'pref-slider', inner: [...(params.noValue ? [slider] : []), DCreate('SPAN', {class: 'range-stepper', inner: [minus, field, plus]})]})
}

buildInputText(params){
  const my = this
  const domId = `pref-${params.id}`
  const prop = params.id.split('-')[1]
  const div = DCreate('DIV', {id:`div-${params.id}`, class:'type-valeur div-data'})
  const lab = DCreate('LABEL', {for: domId, text:params.label})
  div.appendChild(lab)
  // 0 est une valeur (seules les valeurs absentes prennent le défaut)
  const value = (undefined === params.value || null === params.value || '' === params.value) ? params.default : params.value
  // (taille de police : en pt d'export, #413)
  const fsUnit = params.typeV == 'number' && fontSizeUnitOf(params)
  const field = DCreate('INPUT', {type:'text', id:domId, value: fsUnit ? toExportPt(value, fsUnit) : value})
  fsUnit && Object.assign(field.dataset, {fontSize: fsUnit, key: params.id})
  // Sans valeur affichée (p.e. taux de la réglette, #319) : curseur seul
  params.noValue && (field.style.display = 'none')
  // Champ et bouton éventuel dans une même cellule (cf. Preferences.css)
  const cell = DCreate('SPAN', {class:'pref-field', inner: [field]})
  // Couleur : sélecteur de couleur avant le champ (#306)
  if ( params.typeV == 'color' ) {
    const hex = v => '#' + (String(v || '').replace(/^#/, '').match(/^[0-9a-f]{6}$/i) ? String(v).replace(/^#/, '') : '000000')
    const picker = DCreate('INPUT', {type: 'color', class: 'pref-color', value: hex(value)})
    listen(picker, 'input', () => {
      field.value = picker.value.slice(1).toUpperCase()
      field.dispatchEvent(new Event('input'))
    })
    listen(field, 'input', () => { /^#?[0-9a-f]{6}$/i.test(field.value) && (picker.value = hex(field.value)) })
    cell.insertBefore(picker, field)
  }
  // Unité après le champ
  const unite = fsUnit ? 'pt' : params.unite
  unite && cell.appendChild(DCreate('SPAN', {class:'pref-unit', text: unite}))
  div.appendChild(cell)
  // Valeur numérique : curseur entre « < » et « > » (pas de 1), effet
  // immédiat sur l'analyse (#281)
  // (« <curseur> < [valeur] > unité », charte des panneaux, #390)
  if ( params.typeV == 'number' ) {
    const unit = cell.querySelector('span.pref-unit')
    cell.insertBefore(this.buildNumberControl(params, field), unit || null)
  } else {
  // Bouton « Appliquer » (méthode onApply_<id>) pour régler tout de
  // suite l'analyse ouverte. Inutile pour les styles (taille,
  // épaisseur…), appliqués à chaque frappe (cf. prepareOnChangeMethods)
  const live = params.selector && !params.border && 'function' != typeof this[`onApply_${params.id}`]
  if ( params.apply && !live && params.liveApply ) {
    // (sans « Appliquer » : appliqué dès que la valeur est complète, #507)
    listen(field, 'input', () => {
      if ( !/^#?[0-9a-f]{6}$/i.test(field.value) ) return
      const old = Preferences.get(params.id)
      Preferences.saveData(params.id, field.value)
      this.apply(params.id, old)
    })
  } else if ( params.apply && !live ) {
    const btn = DCreate('BUTTON', {class:'btn-apply', text: t('ui.buttons.apply')})
    listen(btn, 'click', (e) => {
      stopEvent(e)
      // Valeur affichée dans le champ, celle qu'on applique
      const old = Preferences.get(params.id)
      Preferences.saveData(params.id, field.value)
      this.apply(params.id, old)
    })
    cell.appendChild(btn)
  }
  }
  // Bouton de la valeur courante (« Largeur courante », « Scroll
  // courant »…) : mise dans le champ (et enregistrée), #248
  if ( params.current ) {
    const btn = DCreate('BUTTON', {class:'btn-current', text: t(`ui.prefs_current.${params.current}`)})
    listen(btn, 'click', (e) => {
      stopEvent(e)
      field.value = String(CURRENT_VALUES[params.current]())
      field.dispatchEvent(new Event(params.typeV == 'number' ? 'change' : 'input'))
    })
    // (sous le réglage, cf. Preferences.css)
    cell.classList.add('with-current')
    const line = DCreate('SPAN', {class: 'pref-line', inner: [...cell.childNodes]})
    cell.appendChild(line)
    cell.appendChild(btn)
  }
  // La description (if any)
  if (params.description){
    div.appendChild(DCreate('DIV', {class:'description', text:params.description}))
  };
  return div
}


}//PreferencesPanelClass

export const PreferencesPanel = new PreferencesPanelClass()

// Marges [haut, droite, bas, gauche] d'une valeur de préférence (« 20 »,
// « 10 20 », « 10 20 30 40 »)
function marginsOfText(v){
  const vals = String(v ?? '').trim().split(/\s+/).filter(Boolean).map(x => Number(x.replace(',', '.')))
  if ( !vals.length || vals.some(isNaN) ) return [0, 0, 0, 0]
  if ( vals.length == 1 ) return [vals[0], vals[0], vals[0], vals[0]]
  if ( vals.length == 2 ) return [vals[0], vals[1], vals[0], vals[1]]
  return vals.slice(0, 4)
}
const decimal = v => String(v).replace('.', t('ui.decimal_separator'))

// Couleur +hex+ (« 112233 ») à l'intensité +intensity+ (0 blanc à 100,
// cf. AMark.colorAt)
const hex6 = v => /^#?[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).replace(/^#/, '') : '000000'
function colorAt(hex, intensity){
  const k = Math.max(0, Math.min(100, null == intensity || '' === intensity ? 100 : Number(intensity))) / 100
  const [r, g, b] = [0, 2, 4].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k))
  return `rgb(${r}, ${g}, ${b})`
}

/**
 * Réglages d'un texte (textes longs, #390 ; textes, #547) : +id+ (clé →
 * préférence), +P+ (clé → valeur), +set+ (clé, valeur)
 */
function textWidgets(id, P, set){
  const unit = u => DCreate('SPAN', {class: 'pref-unit', text: u})
  // « < [valeur] > » sans curseur
  // (+conv+ : valeur affichée ≠ valeur enregistrée, p.e. taille en pt
  // d'export, #413)
  const stepper = (k, {min = 0, max = 500, step = 1, width = '2.6em', conv} = {}) => {
    const view = v => conv ? conv.view(v) : v, store = v => conv ? conv.store(v) : v
    const field = DCreate('INPUT', {type: 'text', id: `pref-${id(k)}`, class: 'range-value', value: decimal(view(P(k))), style: `width:${width}`})
    const val = () => Number(String(field.value).replace(',', '.'))
    listen(field, 'input', () => { const v = val() ; '' !== field.value && !isNaN(v) && set(k, store(v)) })
    const btn = (text, d) => {
      const b = DCreate('BUTTON', {class: 'pref-step range-step', text})
      holdRepeat(b, () => {
        const v = Math.max(min, Math.min(max, Math.round(((val() || 0) + d * step) * 1000) / 1000))
        field.value = decimal(v) ; set(k, store(v))
      })
      return b
    }
    return DCreate('SPAN', {class: 'range-stepper', inner: [btn('<', -1), field, btn('>', +1)]})
  }
  // (nom d'un second réglage sur la ligne, sans largeur fixe, #507)
  const inlineSub = n => DCreate('LABEL', {class: 'sub inline', text: n})
  // Police
  const font = k => {
    const sel = DCreate('SELECT', {id: `pref-${id(k)}`, class: 'pref-font'})
    const fillFonts = fams => {
      const cur = P(k)
      sel.innerHTML = ''
      const all = [...Fonts.analyse.map(f => f.family), ...fams]
      all.includes(cur) || all.unshift(cur)
      ;[...new Set(all)].forEach(f => sel.appendChild(DCreate('OPTION', {value: f, text: f})))
      sel.value = cur
    }
    fillFonts([])
    Fonts.systemFamilies().then(fillFonts)
    listen(sel, 'change', () => set(k, sel.value))
    return sel
  }
  // Couleur : pastille et code
  const color = k => {
    const hex = v => '#' + (String(v || '').replace(/^#/, '').match(/^[0-9a-f]{6}$/i) ? String(v).replace(/^#/, '') : '000000')
    const picker = DCreate('INPUT', {type: 'color', class: 'pref-color', value: hex(P(k))})
    const field = DCreate('INPUT', {type: 'text', id: `pref-${id(k)}`, value: String(P(k)).replace(/^#/, ''), style: 'width:5em;text-align:center'})
    listen(picker, 'input', () => { field.value = picker.value.slice(1).toUpperCase() ; set(k, field.value) })
    listen(field, 'input', () => { /^#?[0-9a-f]{6}$/i.test(field.value) && (picker.value = hex(field.value), set(k, field.value.replace(/^#/, ''))) })
    return [picker, field]
  }
  // Style (gras, italique, souligné, #516)
  const style = k => {
    const styleOf = () => String(P(k) || '').split(/\s+/).filter(Boolean)
    const box = DCreate('SPAN', {id: `pref-${id(k)}`, class: 'lt-styles', inner: ['bold', 'italic', 'underline'].map(st => {
      const input = DCreate('INPUT', {type: 'checkbox', value: st})
      input.checked = styleOf().includes(st)
      listen(input, 'change', () => set(k, [...box.querySelectorAll('input:checked')].map(i => i.value).join(' ')))
      return DCreate('LABEL', {class: 'align-choice lt-style', title: t(`ui.panels.border.style_${st}`), inner: [input, DCreate('SPAN', {class: `style-letter style-${st}`, text: t(`ui.panels.border.style_letter_${st}`)})]})
    })})
    return box
  }
  return {unit, stepper, inlineSub, font, color, style}
}

// Règles CSS des textes (#547) : police, taille, style, couleur de chaque
// taille (« Moyen » identique aux textes longs : leurs réglages)
export function textCss(){
  return TEXT_SIZES.map(n => {
    const same = n == 2 && !!Preferences.get(TEXT_SAME_LONG)
    const P = k => same ? Preferences.get(`long_text_${k}`) : Preferences.get(textKey(n, k))
    const st = String(P('style') || '').split(/\s+/)
    const rules = [
        `font-family:"${P('font')}"`
      , same ? `font-size:${Number(P('size'))}pt` : `font-size:${Number(P('size'))}px`
      , `color:${colorAt(hex6(P('color')), P('intensity'))}`
      , `font-style:${st.includes('italic') ? 'italic' : 'normal'}`
      , `font-weight:${st.includes('bold') ? 'bold' : 'normal'}`
      , `text-decoration:${st.includes('underline') ? 'underline' : 'none'}`
    ]
    return `div.amark.txt.size${n} span.content {${rules.join(';')}}`
  }).join('\n')
}

// Règles CSS des textes longs (valeurs par défaut, #390, #396)
export function longTextCss(){
  const P = k => Preferences.get(`long_text_${k}`)
  const S = 'div.amark.txt.long span.content'
  const cols = Number(P('columns')) || 1
  const border = Number(P('border')) || 0
  const st = String(P('style') || '').split(/\s+/)
  const sides = String(P('sides') ?? '').split(/\s+/)
  const rules = [
      `font-family:"${P('font')}"`
    , `font-size:${Number(P('size'))}pt`
    , `line-height:${Number(P('leading'))}`
    , `padding:${marginsOfText(P('padding')).map(v => v + 'px').join(' ')}`
    , `hyphens:${P('hyphens') ? 'auto' : 'manual'}`
    , `widows:${Number(P('widows'))}`
    , `orphans:${Number(P('orphans'))}`
    , `color:${colorAt(hex6(P('color')), P('intensity'))}`
    // (style, #516)
    , ...(st.includes('italic') ? ['font-style:italic'] : []), ...(st.includes('bold') ? ['font-weight:bold'] : []), ...(st.includes('underline') ? ['text-decoration:underline'] : [])
    , ...(cols > 1 ? ['display:block', `column-count:${cols}`, `column-gap:${Number(P('gutter'))}px`] : [])
    // (trait transparent : invisible, sa place gardée, #402)
    , ...(border > 0 ? [P('line') == 'transparent' ? `border:${border}px solid transparent` : `border:${border}px ${P('line')} ${colorAt(hex6(P('color')), P('border_intensity'))}`] : [])
    // (côtés tracés, #516)
    , ...(border > 0 ? [`border-width:${['top', 'right', 'bottom', 'left'].map(d => sides.includes(d) ? border + 'px' : '0').join(' ')}`] : [])
  ]
  return [
      `${S} {${rules.join(';')}}`
    // Alignement : seulement sans réglage propre (classe d'alignement)
    , `${S}:not(.left):not(.center):not(.right):not(.justify) {text-align:${P('align')}}`
    // Paragraphes : indentation de la première ligne ; espace entre eux,
    // jamais en haut d'une colonne (marges tronquées aux coupures)
    , `${S} div.para {text-indent:${Number(P('indent'))}px}`
    , `${S} div.para + div.para {margin-top:.6em}`
  ].join('\n')
}

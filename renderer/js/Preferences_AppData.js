import { t, cmdText } from './i18n.js'
import { NOTE_CHARS } from './lib/notation.js'
// (import circulaire : Preferences n'est lu qu'à l'appel, cf. harmony_values)
import { Preferences } from './Preferences.js'
import { FIGURED_VALUES } from './lib/figuredBass.js'

/**
 * Préférences propres à l'application
 * 
 */

// Harmonies proposées par défaut suivant la convention pour les accords
// (#504) : minuscules = accords mineurs du mode majeur (ii, iii, vi, vii°)
export const HARMONY_VALUES = {
    classic: 'I I46 I* V V7 V* V** IV II II* II7 VII V/V VII/V'
  , minor:   'I I46 I* V V7 V* V** IV ii ii* ii7 iii vi vii° V/V vii°/V'
}
export function harmonyValuesFor(convention, system){
  if ( system == 'figured' ) return FIGURED_VALUES
  return HARMONY_VALUES[convention] || HARMONY_VALUES.classic
}

export const PreferencesAppData = {
    theme                   :{type:'select'       ,typeV:'string'   ,default:null, values: null /* défini par Preferences */}
  , lock_systems            :{type:'checkbox'     ,typeV:'boolean'  ,default:true}
  // Numéros de mesure (et leur ligne) verrouillés : acte volontaire,
  // menu Options (#295)
  , lock_measures           :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , hide_measures           :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  // Options du menu « Options » gardées avec l'analyse (#441)
  , color_mode              :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , grid_v                  :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , grid_h                  :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , show_coordinates        :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , split_on                :{type:'checkbox'     ,typeV:'boolean'  ,default:false, hidden:true}
  , split_measure           :{type:'inputtext'    ,typeV:'number'   ,default:'',    hidden:true}
  , grid_horizontal_space   :{type:'inputtext'    ,typeV:'number'   ,default:50 ,unite:'px' ,apply:true}
  , grid_vertical_space     :{type:'inputtext'    ,typeV:'number'   ,default:50 ,unite:'px' ,apply:true}
  , systeme_width           :{type:'inputtext'    ,typeV:'number'   ,default:1860, selector:'img.systeme', selector_value:"width:__VALUE__px;" ,unite:'px' ,apply:true}
  , top_first_system        :{type:'inputtext'    ,typeV:'number'   ,default:300, apply:true ,unite:'px'}
  , distance_systemes       :{type:'inputtext'    ,typeV:'number'   ,default:50, apply:true ,unite:'px'}
  , max_table_blank         :{type:'inputtext'    ,typeV:'number'   ,default:80 ,unite:'px'}
  , adjust_same_mark        :{type:'checkbox'     ,typeV:'boolean'  ,default:true}
  , snap_for_adjust_pos     :{type:'inputtext'    ,typeV:'number'   ,default:30 ,unite:'px'}
  , marque_accords_size     :{type:'inputtext'    ,typeV:'number'   ,default:26      ,unite:'pt' ,selector:'div.aobj.acc span.content', selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_harmonie_size    :{type:'inputtext'    ,typeV:'number'   ,default:26    ,unite:'pt' ,selector:'div.aobj.har span.content, div.aobj.cad span.content', selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_degre_size       :{type:'inputtext'    ,typeV:'number'   ,default:32    ,unite:'px' ,selector:'div.amark.deg span.content', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , marque_cadence_type_size:{type:'inputtext'    ,typeV:'number'   ,default:20    ,unite:'px' ,selector:'div.amark.cad div.mtype', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , marque_modulation_size  :{type:'inputtext'    ,typeV:'number'   ,default:26    ,unite:'pt' ,selector:'div.aobj.mod span.content', selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_emprunt_size     :{type:'inputtext'    ,typeV:'number'   ,default:24     ,unite:'pt' ,selector:'div.aobj.emp span.content', selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_motif_size       :{type:'inputtext'    ,typeV:'number'   ,default:24      ,unite:'px' ,selector:'div.amark.mot span.content', selector_value:'font-size:__VALUE__px;' ,apply:true}
  // Notes de texte (#461) : lettre dans un cercle, numéro entre crochets
  , marque_ntx_l_size       :{type:'inputtext'    ,typeV:'number'   ,default:28      ,unite:'px' ,selector:'div.amark.ntx.l', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , marque_ntx_n_size       :{type:'inputtext'    ,typeV:'number'   ,default:26      ,unite:'px' ,selector:'div.amark.ntx.n', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , marque_cellule_size     :{type:'inputtext'    ,typeV:'number'   ,default:26      ,unite:'pt' ,selector:'div.amark.cel span.content', selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , thiness_segment_line    :{type:'inputtext'    ,typeV:'number'   ,default:4         ,unite:'px' ,selector:'div.amark.seg'   ,selector_value:'border-width:__VALUE__px;--bw:__VALUE__px;' ,border:'width',apply:true}
  , thiness_cellule_line    :{type:'inputtext'    ,typeV:'number'   ,default:5         ,unite:'px' ,selector:'div.amark.cel'   ,selector_value:'border-width:__VALUE__px;--bw:__VALUE__px;' ,border:'width',apply:true}
  , thiness_motif_line      :{type:'inputtext'    ,typeV:'number'   ,default:1         ,unite:'px' ,selector:'div.amark.mot'   ,selector_value:'border-width:__VALUE__px;--bw:__VALUE__px;' ,border:'width',apply:true}
  , thiness_border          :{type:'inputtext'    ,typeV:'number'   ,default:4  ,unite:'px' ,selector:'div.amark.bbx.bxt' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_circle           :{type:'inputtext'    ,typeV:'number'   ,default:3  ,unite:'px' ,selector:'div.amark.cir' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_box              :{type:'inputtext'    ,typeV:'number'   ,default:5  ,unite:'px' ,selector:'div.amark.box' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_emprunt          :{type:'inputtext'    ,typeV:'number'   ,default:2  ,unite:'px' ,selector:'div.amark.emp' ,selector_value:'border-top-width:__VALUE__px;border-left-width:__VALUE__px;border-right-width:__VALUE__px;' ,border:'width',apply:true}
  , border_cadence          :{type:'inputtext'    ,typeV:'number'   ,default:5  ,unite:'px' ,selector:'div.amark.cad' ,selector_value:'border-right-width:__VALUE__px;border-bottom-width:__VALUE__px;' ,border:'width',apply:true}
  , border_note             :{type:'inputtext'    ,typeV:'number'   ,default:2  ,unite:'px' ,selector:'div.amark.not span.content' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_text_note        :{type:'inputtext'    ,typeV:'number'   ,default:2  ,unite:'px' ,selector:'div.amark.ntx.l' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_form             :{type:'inputtext'    ,typeV:'number'   ,default:4  ,unite:'px' ,selector:'div.amark.bbx.prt span.content, div.amark.bbx.prtz span.content, div.amark.bbx.sec span.content, div.amark.bbx.secz span.content' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , border_measure          :{type:'inputtext'    ,typeV:'number'   ,default:1  ,unite:'px' ,selector:'div.amark.txt.mes.on-line span.content' ,selector_value:'border-width:__VALUE__px;' ,border:'width',apply:true}
  , marque_pedale_size      :{type:'inputtext'    ,typeV:'number'   ,default:40             ,unite:'px' ,selector:'div.aobj.ped span.content', selector_value:'font-size:__VALUE__px;width:calc(__VALUE__px / 2);height:calc(__VALUE__px / 2);line-height:calc(__VALUE__px / 2);' ,apply:true}
  , measure_line_offset     :{type:'inputtext'    ,typeV:'number'   ,default:150 ,unite:'px' ,apply:true}
  , distance_after_measure_line :{type:'inputtext' ,typeV:'number'  ,default:250, apply:true ,unite:'px'}
  , marque_measure          :{type:'inputtext'    ,typeV:'number'   ,default:24        ,unite:'px' ,selector:'div.amark.txt.mes span.content'    ,selector_value:'font-size:__VALUE__px;' ,apply:true}
  // Parties, sections (cadres) et segments (#281)
  , marque_partie_size      :{type:'inputtext'    ,typeV:'number'   ,default:24     ,unite:'pt' ,selector:'div.amark.prt span.content, div.amark.prtz span.content'  ,selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_section_size     :{type:'inputtext'    ,typeV:'number'   ,default:18     ,unite:'pt' ,selector:'div.amark.sec span.content, div.amark.secz span.content'  ,selector_value:'font-size:__VALUE__pt;' ,apply:true}
  , marque_segment_size     :{type:'inputtext'    ,typeV:'number'   ,default:13     ,unite:'pt' ,selector:'div.amark.seg span.content'  ,selector_value:'font-size:__VALUE__pt;' ,apply:true}
  
  // --- Mise en page : titres (espaces avant et après : à l'export) ---
  , layout_title_1_font    :{type:'inputtext'    ,typeV:'string'   ,default:'Arial Narrow' ,selector:'div.amark.lay.tit.t1 span.content, div.amark span.content span.txt-title.t1', selector_value:'font-family:"__VALUE__";' ,apply:true}
  , layout_title_1_size    :{type:'inputtext'    ,typeV:'number'   ,default:60 ,unite:'px' ,selector:'div.amark.lay.tit.t1 span.content, div.amark span.content span.txt-title.t1', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , layout_title_1_before  :{type:'inputtext'    ,typeV:'number'   ,default:80 ,unite:'px'}
  , layout_title_1_after   :{type:'inputtext'    ,typeV:'number'   ,default:40 ,unite:'px'}
  , layout_title_2_font    :{type:'inputtext'    ,typeV:'string'   ,default:'Arial Narrow' ,selector:'div.amark.lay.tit.t2 span.content, div.amark span.content span.txt-title.t2', selector_value:'font-family:"__VALUE__";' ,apply:true}
  , layout_title_2_size    :{type:'inputtext'    ,typeV:'number'   ,default:44 ,unite:'px' ,selector:'div.amark.lay.tit.t2 span.content, div.amark span.content span.txt-title.t2', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , layout_title_2_before  :{type:'inputtext'    ,typeV:'number'   ,default:60 ,unite:'px'}
  , layout_title_2_after   :{type:'inputtext'    ,typeV:'number'   ,default:30 ,unite:'px'}
  , layout_title_3_font    :{type:'inputtext'    ,typeV:'string'   ,default:'Arial Narrow' ,selector:'div.amark.lay.tit.t3 span.content, div.amark span.content span.txt-title.t3', selector_value:'font-family:"__VALUE__";' ,apply:true}
  , layout_title_3_size    :{type:'inputtext'    ,typeV:'number'   ,default:32 ,unite:'px' ,selector:'div.amark.lay.tit.t3 span.content, div.amark span.content span.txt-title.t3', selector_value:'font-size:__VALUE__px;' ,apply:true}
  , layout_title_3_before  :{type:'inputtext'    ,typeV:'number'   ,default:40 ,unite:'px'}
  , layout_title_3_after   :{type:'inputtext'    ,typeV:'number'   ,default:20 ,unite:'px'}

  // --- Export PDF/SVG (mm), réglés dans le panneau d'export ---
  , export_page_format      :{type:'inputtext'    ,typeV:'string'   ,default:'A4'       ,hidden:true}
  , export_page_width       :{type:'inputtext'    ,typeV:'number'   ,default:210        ,hidden:true}
  , export_page_height      :{type:'inputtext'    ,typeV:'number'   ,default:297        ,hidden:true}
  , export_page_unit        :{type:'inputtext'    ,typeV:'string'   ,default:'mm'       ,hidden:true}
  , export_page_orientation :{type:'inputtext'    ,typeV:'string'   ,default:'portrait' ,hidden:true}
  , export_page_margin      :{type:'inputtext'    ,typeV:'string'   ,default:10         ,hidden:true}
  // Double page (#390) : marges gauche/droite = intérieure/extérieure,
  // inversées sur les pages paires
  , export_double_page      :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  // Entêtes et pieds de page (#476) : JSON {header, header_verso, footer,
  // footer_verso (trois portions : gauche, centre, droite), styles,
  // header_offset, footer_offset, no_num_nomenclature} ; pages non
  // numérotées
  , export_headers          :{type:'inputtext'    ,typeV:'string'   ,default:''         ,hidden:true}
  , export_no_num_blank     :{type:'checkbox'     ,typeV:'boolean'  ,default:true       ,hidden:true}
  , export_no_num_liminary  :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_no_num_toc       :{type:'checkbox'     ,typeV:'boolean'  ,default:true       ,hidden:true}
  // Réduction des systèmes (%) : système plus haut que la page (#474)
  , export_systems_reduction:{type:'inputtext'    ,typeV:'number'   ,default:100        ,hidden:true}
  // Textes (#547, section « Textes », cf. PreferencesPanel.buildTextRows ;
  // règles CSS, cf. textCss) : 1 « Gros », 2 « Moyen », 3 « Petit », 4
  // « Mini »
  , marque_texte_size_1     :{type:'custom'       ,typeV:'number'   ,default:60       ,unite:'px'}
  , marque_texte_font_1     :{type:'custom'       ,typeV:'string'   ,default:'Arial Narrow'}
  , marque_texte_style_1    :{type:'custom'       ,typeV:'string'   ,default:''}
  , marque_texte_color_1    :{type:'custom'       ,typeV:'color'    ,default:'000000'}
  , marque_texte_intensity_1:{type:'custom'       ,typeV:'number'   ,default:100}
  , marque_texte_size_2     :{type:'custom'       ,typeV:'number'   ,default:40       ,unite:'px'}
  , marque_texte_font_2     :{type:'custom'       ,typeV:'string'   ,default:'Arial Narrow'}
  , marque_texte_style_2    :{type:'custom'       ,typeV:'string'   ,default:''}
  , marque_texte_color_2    :{type:'custom'       ,typeV:'color'    ,default:'000000'}
  , marque_texte_intensity_2:{type:'custom'       ,typeV:'number'   ,default:100}
  , marque_texte_size_3     :{type:'custom'       ,typeV:'number'   ,default:24       ,unite:'px'}
  , marque_texte_font_3     :{type:'custom'       ,typeV:'string'   ,default:'Arial Narrow'}
  , marque_texte_style_3    :{type:'custom'       ,typeV:'string'   ,default:''}
  , marque_texte_color_3    :{type:'custom'       ,typeV:'color'    ,default:'000000'}
  , marque_texte_intensity_3:{type:'custom'       ,typeV:'number'   ,default:100}
  , marque_texte_size_4     :{type:'custom'       ,typeV:'number'   ,default:16       ,unite:'px'}
  , marque_texte_font_4     :{type:'custom'       ,typeV:'string'   ,default:'Arial Narrow'}
  , marque_texte_style_4    :{type:'custom'       ,typeV:'string'   ,default:''}
  , marque_texte_color_4    :{type:'custom'       ,typeV:'color'    ,default:'000000'}
  , marque_texte_intensity_4:{type:'custom'       ,typeV:'number'   ,default:100}
  , marque_texte_same_long  :{type:'custom'       ,typeV:'boolean'  ,default:true}
  // Textes longs (#390, #391, #396) : valeurs par défaut (section « Textes
  // longs », cf. PreferencesPanel.buildLongTextRows ; règles CSS, cf.
  // longTextCss)
  , long_text_font          :{type:'custom'       ,typeV:'string'   ,default:'Times'}
  , long_text_size          :{type:'custom'       ,typeV:'number'   ,default:12      ,unite:'pt'}
  , long_text_leading       :{type:'custom'       ,typeV:'number'   ,default:1.4}
  , long_text_align         :{type:'custom'       ,typeV:'string'   ,default:'justify'}
  , long_text_indent        :{type:'custom'       ,typeV:'number'   ,default:0       ,unite:'px'}
  , long_text_hyphens       :{type:'custom'       ,typeV:'boolean'  ,default:true}
  , long_text_padding       :{type:'custom'       ,typeV:'string'   ,default:'20'}
  , long_text_columns       :{type:'custom'       ,typeV:'number'   ,default:1}
  , long_text_gutter        :{type:'custom'       ,typeV:'number'   ,default:20      ,unite:'px'}
  , long_text_widows        :{type:'custom'       ,typeV:'number'   ,default:2}
  , long_text_orphans       :{type:'custom'       ,typeV:'number'   ,default:2}
  , long_text_line          :{type:'custom'       ,typeV:'string'   ,default:'solid'}
  , long_text_border        :{type:'custom'       ,typeV:'number'   ,default:0       ,unite:'px'}
  , long_text_color         :{type:'custom'       ,typeV:'color'    ,default:'000000'}
  // (#516 : intensités, style, pleine largeur, côtés des traits)
  , long_text_intensity     :{type:'custom'       ,typeV:'number'   ,default:100}
  , long_text_border_intensity:{type:'custom'     ,typeV:'number'   ,default:100}
  , long_text_style         :{type:'custom'       ,typeV:'string'   ,default:''}
  , long_text_full_width    :{type:'custom'       ,typeV:'boolean'  ,default:false}
  , long_text_sides         :{type:'custom'       ,typeV:'string'   ,default:'top right bottom left'}
  , export_systems_gap      :{type:'inputtext'    ,typeV:'number'   ,default:20         ,unite:'pt'}
  , export_type             :{type:'inputtext'    ,typeV:'string'   ,default:'pdf'      ,hidden:true}
  , export_document         :{type:'inputtext'    ,typeV:'string'   ,default:'normal'   ,hidden:true}
  , export_color            :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_reduce           :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_blanks           :{type:'checkbox'     ,typeV:'boolean'  ,default:true       ,hidden:true} // (#385)
  , export_raise_measures   :{type:'checkbox'     ,typeV:'boolean'  ,default:true       ,hidden:true} // (#457)
  , export_measures_position:{type:'inputtext'    ,typeV:'string'   ,default:'under_harmonies',hidden:true} // menu « Numéros » (#476, cf. Stage.placeMeasures)
  , export_theme            :{type:'inputtext'    ,typeV:'string'   ,default:'classique',hidden:true} // (#255, cf. export_themes)
  // Pages liminaires de l'export (cf. Exporter liminaryFromPrefs)
  , export_limin_title      :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_limin_half       :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_limin_copyright  :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_limin_nomenclature:{type:'checkbox'    ,typeV:'boolean'  ,default:true       ,hidden:true}
  , export_limin_toc        :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  , export_toc_position     :{type:'inputtext'    ,typeV:'string'   ,default:'start'    ,hidden:true}
  , export_limin_credits    :{type:'checkbox'     ,typeV:'boolean'  ,default:false      ,hidden:true}
  // Saisie rapide : marque de chaque touche du clavier {lettre: données} (#260)
  , quick_keys              :{type:'inputtext'    ,typeV:'object'   ,default:null       ,hidden:true}
  // Marques épinglées de la réglette, dans leur ordre (#311) : {acc: [{content, data}], har: […]}
  , reglette_pins           :{type:'inputtext'    ,typeV:'object'   ,default:null       ,hidden:true}

  // --- Window ---
  , window_width            :{type:'inputtext'    ,typeV:'number'   ,default:null ,current:'width'}
  , window_height           :{type:'inputtext'    ,typeV:'number'   ,default:null ,current:'height'}
    // Zoom choisi de l'affichage (menu « Fenêtre > Zoom », cf. main.js)
  , zoom                    :{type:'inputtext'    ,typeV:'number'   ,default:1      ,hidden:true}
  , last_scroll             :{type:'inputtext'    ,typeV:'number'   ,default:0 ,current:'scroll'}
    // Pas du défilement doux, ⌘⌥↑/↓ (#532)
  , scroll_fine_step        :{type:'inputtext'    ,typeV:'number'   ,default:10 ,unite:'px'}
  
  // --- Couleurs ---
  , color_mesure            :{type:'inputtext'    ,typeV:'color'    ,default:'000099'      ,selectors:'div.amark.txt.mes span.content' ,apply:true ,liveApply:true}
  , color_accords           :{type:'inputtext'    ,typeV:'color'    ,default:'999999'         ,selectors:'div.amark.acc span.content' ,apply:true}
  , color_harmonie          :{type:'inputtext'    ,typeV:'color'    ,default:'999999' ,selectors:'div.amark.har span.content' ,apply:true}
  , color_mark_parties      :{type:'inputtext'    ,typeV:'color'    ,default:'CC0000'      ,selectors:'div.amark.prt span.content, div.amark.prt span.vline, div.amark.prtz span.content, div.amark.prtz span.vline, div.form-diagram div.portion.fpar' ,apply:true}
  , color_mark_sections     :{type:'inputtext'    ,typeV:'color'    ,default:'CC0000'    ,selectors:'div.amark.sec span.content, div.amark.sec span.vline, div.amark.secz span.content, div.amark.secz span.vline, div.form-diagram div.portion.fsec' ,apply:true}
  , color_cellule           :{type:'inputtext'    ,typeV:'color'    ,default:'8383ed' ,selectors:'div.amark.cel, div.amark.cel span.content, div.amark.mot, div.amark.mot span.content' ,apply:true}
  , color_modulations       :{type:'inputtext'    ,typeV:'color'    ,default:'009900' ,selectors:'div.amark.mod:before, div.amark.mod span.content, div.amark.mod span.vline, div.form-diagram span.fkey' ,apply:true}
  , color_emprunts          :{type:'inputtext'    ,typeV:'color'    ,default:'22BB22'     ,selectors:'div.amark.emp, div.amark.emp span.content' ,apply:true}
  , color_segments          :{type:'inputtext'    ,typeV:'color'    ,default:'333333'               ,selectors:'div.amark.seg, div.amark.seg span.content, div.form-diagram div.portion.fseg' ,apply:true}
  

  // --- Forme (marques de forme et construction) ---
  , form_height_1           :{type:'inputtext'    ,typeV:'number'   ,default:160 ,unite:'px'}
  , form_height_2           :{type:'inputtext'    ,typeV:'number'   ,default:120 ,unite:'px'}
  , form_height_3           :{type:'inputtext'    ,typeV:'number'   ,default:80  ,unite:'px'}
  // Mesure d'une note de texte dans les textes, {mesure(a)} (#465) :
  // « mes. 12 » ou « mesure 12 »
  , measure_in_texts        :{type:'select'       ,typeV:'string'   ,default:'abbr', values: () => [
        {name: `${t('ui.variables.measures_abbr')} 12`, value: 'abbr'}
      // (abréviation sans point, « mes 12 », #507 ; seulement quand
      // l'abréviation en a un)
      , ...(/\.$/.test(t('ui.variables.measures_abbr')) ? [{name: `${t('ui.variables.measures_abbr').replace(/\.$/, '')} 12`, value: 'abbr_nodot'}] : [])
      , {name: `${t('ui.variables.measure_word')} 12`, value: 'full'}
    ]}
  , form_position           :{type:'select'       ,typeV:'string'   ,default:'after', values: [
        {name: t('ui.form_position.before'), value: 'before'}
      , {name: t('ui.form_position.after'),  value: 'after'}
    ]}
  , form_build_measures     :{type:'checkbox'     ,typeV:'boolean'  ,default:true   ,hidden:true}
  , form_build_keys         :{type:'checkbox'     ,typeV:'boolean'  ,default:true   ,hidden:true}
  , form_built              :{type:'checkbox'     ,typeV:'boolean'  ,default:false  ,hidden:true}
  // Place de la forme construite (#316) : haut, hauteur (px de la table),
  // position (before/after) choisie à sa construction
  , form_top                :{type:'inputtext'    ,typeV:'number'   ,default:''     ,hidden:true}
  , form_height             :{type:'inputtext'    ,typeV:'number'   ,default:''     ,hidden:true}
  , form_place              :{type:'inputtext'    ,typeV:'string'   ,default:''     ,hidden:true}
  , show_form_names         :{type:'checkbox'     ,typeV:'boolean'  ,default:false  ,hidden:true}
    // Erreurs de vérification retirées à la main (JSON, cf. Verifications.js)
  , checks_dismissed        :{type:'inputtext'    ,typeV:'string'   ,default:''     ,hidden:true}

  , animation_tempo         :{type:'inputtext'    ,typeV:'number'   ,default:60 ,unite:'BPM'}
  , autosave                :{type:'checkbox'     ,typeV:'boolean'  ,default:true}
  , mark_creation_click     :{type:'select'       ,typeV:'string'   ,default:'simple', values: [
        {name: t('ui.mark_creation_click.simple'), value: 'simple'}
      , {name: t('ui.mark_creation_click.double'), value: 'double'}
    ]}
  // Valeurs déjà utilisées proposées à la création d'une marque (#380)
  , marks_suggestions       :{type:'select'       ,typeV:'string'   ,default:'panel', values: () => ['none', 'menu', 'panel'].map(v => ({name: t(`ui.marks_suggestions.${v}`), value: v}))}
  , animate                 :{type:'checkbox'     ,typeV:'boolean'  ,default:false}
  // Préférence de l'APPLICATION (app:true : enregistrée pour toutes les
  // analyses, cf. Preferences.saveData), #249
  , auto_update             :{type:'checkbox'     ,typeV:'boolean'  ,default:true, app:true}
  // Format du manuel ouvert par ⌘/Ctrl + Maj + M (préférence de
  // l'application, #258)
  // Commande vocale : micro ouvert dès l'activation (cf. Voice.js)
  , voice_mic_open          :{type:'checkbox'     ,typeV:'boolean'  ,default:true, app:true}
  // Commande vocale : délai entre les parties d'une commande (secondes)
  , voice_delay             :{type:'inputtext'    ,typeV:'number'   ,default:1 ,unite:'s' ,step: 0.1, app:true}
  , help_format             :{type:'select'       ,typeV:'string'   ,default:'html', app:true, values: [
        {name: 'HTML', value: 'html'}, {name: 'PDF', value: 'pdf'}, {name: 'ePub', value: 'epub'}
    ]}

  // --- Notation des accords (cf. Notation.js) ---
  , notation_display        :{type:'select'       ,typeV:'string'   ,default:'bat', values: [
        {name: t('ui.notation.bat'), value: 'bat'}
      , {name: t('ui.notation.it'),  value: 'it'}
      , {name: t('ui.notation.us'),  value: 'us'}
    ]}
  , notation_input          :{type:'select'       ,typeV:'string'   ,default:'bat', values: [
        {name: t('ui.notation.bat'), value: 'bat'}
      , {name: t('ui.notation.it'),  value: 'it'}
    ]}
  // Caractère précédant une note dans les textes (« _A », #250)
  , note_char               :{type:'select'       ,typeV:'string'   ,default:'_', values: NOTE_CHARS.map(c => ({name: c, value: c})), unite: t('ui.note_char_after')}
  // Convention pour les accords (#504) : 'classic' (CAPITALE = accord,
  // minuscule = note) ou 'minor' (capitale = accord majeur, minuscule =
  // accord mineur). Le texte saisi n'est JAMAIS transformé.
  // Menu en colonnes (#506) : « Majuscules » et « Minuscules » au-dessus,
  // valeurs dessous (cf. ColumnsMenu.js)
  , chord_convention        :{type:'select'       ,typeV:'string'   ,default:'classic'
      , columns: [t('ui.chord_convention.upper'), t('ui.chord_convention.lower')]
      , values: ['classic', 'minor'].map(value => ({value, cols: t(`ui.chord_convention.${value}`), name: t(`ui.chord_convention.${value}`).join(' / ')}))
    }
  // Valeurs proposées pour les harmonies, séparées par une espace (#307) ;
  // par défaut, suivant la convention pour les accords (#504)
  // Système des harmonies : 'degrees' (degrés et renversements « * ») ou
  // 'figured' (basse chiffrée, cf. lib/figuredBass.js). Aucune conversion :
  // choisi pour l'analyse, figé dès qu'elle a une harmonie.
  , harmony_system          :{type:'select'       ,typeV:'string'   ,default:'degrees', analyse:true
      , values: () => ['degrees', 'figured'].map(value => ({value, name: t(`ui.harmony_system.${value}`)}))
    }
  , harmony_values          :{type:'inputtext'    ,typeV:'string'   ,get default(){ return harmonyValuesFor(Preferences.get('chord_convention'), Preferences.get('harmony_system')) }}
  // Réglette des accords et des harmonies (#309, cf. Reglette.js) : même
  // position (sauf « none ») = une seule réglette
  , reglette_position_acc   :{type:'select'       ,typeV:'string'   ,default:'left', values: () => ['left', 'right', 'bottom', 'none'].map(v => ({name: t(`ui.reglette.${v}`), value: v}))}
  , reglette_position_har   :{type:'select'       ,typeV:'string'   ,default:'left', values: () => ['left', 'right', 'bottom', 'none'].map(v => ({name: t(`ui.reglette.${v}`), value: v}))}
  , reglette_hideable       :{type:'checkbox'     ,typeV:'boolean'  ,default:false}
  , reglette_aspect         :{type:'select'       ,typeV:'string'   ,default:'dark', values: () => ['light', 'dark'].map(v => ({name: t(`ui.reglette.${v}`), value: v}))}
  , reglette_transparency   :{type:'inputtext'    ,typeV:'number'   ,default:70 ,unite:'%'}
  , reglette_size           :{type:'select'       ,typeV:'string'   ,default:'large', values: () => ['small', 'medium', 'large', 'xlarge'].map(v => ({name: t(`ui.reglette.${v}`), value: v}))}
  // Emplois (%) d'une valeur par rapport à la valeur la plus employée de
  // son type pour qu'elle soit dans la réglette (#319)
  , reglette_min_rate       :{type:'inputtext'    ,typeV:'number'   ,default:25, step: 0.5}
}

/**
 * Intensité des bords (0 blanc à 100 noir, vide : couleur du style) de
 * chaque type de marque à bord : préférence intensity_<nom>, associée à
 * celle de son épaisseur (cf. AMark#borderPrefKeyOf)
 */
const BORDER_KINDS = {
    circle:  {width: 'border_circle',        selector: 'div.amark.cir'}
  , box:     {width: 'border_box',           selector: 'div.amark.box'}
  , cellule: {width: 'thiness_cellule_line', selector: 'div.amark.cel'}
  , bxt:     {width: 'thiness_border',       selector: 'div.amark.bbx.bxt'}
  , motif:   {width: 'thiness_motif_line',   selector: 'div.amark.mot'}
  , segment: {width: 'thiness_segment_line', selector: 'div.amark.seg'}
  , emprunt: {width: 'border_emprunt',       selector: 'div.amark.emp'}
  , cadence: {width: 'border_cadence',       selector: 'div.amark.cad'}
  , note:    {width: 'border_note',          selector: 'div.amark.not span.content'}
  , text_note: {width: 'border_text_note',   selector: 'div.amark.ntx.l'}
  , form:    {width: 'border_form',          selector: 'div.amark.bbx.prt span.content, div.amark.bbx.prtz span.content, div.amark.bbx.sec span.content, div.amark.bbx.secz span.content'}
  , measure: {width: 'border_measure',       selector: 'div.amark.txt.mes.on-line span.content'}
}
// Préférence d'intensité de chaque préférence d'épaisseur
export const BORDER_INTENSITY = {}
Object.entries(BORDER_KINDS).forEach(([name, kind]) => {
  const key = `intensity_${name}`
  BORDER_INTENSITY[kind.width] = key
  PreferencesAppData[key] = {type:'inputtext', typeV:'number', default:'', unite:'%', selector: kind.selector, selector_value:'border-color:hsl(0 0% calc(100% - __VALUE__%));', border:'intensity', apply:true}
})

/**
 * Réglages propres à chaque analyse (#346, décision de Phil) : fenêtre,
 * zoom, défilement, et l'état de l'analyse (forme construite, marques
 * épinglées, saisie rapide, vérifications écartées, verrous). Tous les
 * autres (sauf ceux de l'application, app) : réglages de l'application,
 * verrouillables pour une analyse (cf. Preferences, isLockable)
 */
export const ANALYSE_ONLY_PREFS = [
    'window_width', 'window_height', 'zoom', 'last_scroll'
  , 'form_built', 'form_top', 'form_height', 'form_place'
  , 'reglette_pins', 'quick_keys', 'checks_dismissed', 'lock_systems', 'lock_measures', 'hide_measures'
  , 'color_mode', 'grid_v', 'grid_h', 'show_coordinates', 'split_on', 'split_measure'
]
ANALYSE_ONLY_PREFS.forEach(k => PreferencesAppData[k].analyse = true)
// Réglages de l'export verrouillés par la case « Mémoriser ces réglages
// dans l'analyse » du panneau d'export
export const EXPORT_PAGE_PREFS = ['export_page_format', 'export_page_width', 'export_page_height', 'export_page_unit', 'export_page_orientation', 'export_page_margin', 'export_double_page', 'export_systems_gap', 'export_systems_reduction', 'export_headers', 'export_no_num_blank', 'export_no_num_liminary', 'export_no_num_toc']

// Ajout de l'identifiant aux données
// et de ses textes (locales/<lang>/ui.yaml, prefs)
Object.keys(PreferencesAppData).forEach(keyPref => {
    PreferencesAppData[keyPref].id = keyPref
    Object.assign(PreferencesAppData[keyPref], t(`ui.prefs.${keyPref}`))
    // « ⌘ » : touche de commande du système
    const label = PreferencesAppData[keyPref].label
    typeof label == 'string' && (PreferencesAppData[keyPref].label = cmdText(label))
})


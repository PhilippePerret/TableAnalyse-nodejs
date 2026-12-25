import { mmPerTablePx } from './Exporter.js'

/**
 * Tailles de police (#413) : sur la table, en px (ou en pt CSS) à
 * l'échelle des systèmes ; affichées et saisies partout en points
 * réels de l'export (page, marges et largeur des systèmes des
 * préférences). Valeurs enregistrées inchangées (px de la table).
 *
 *    pt d'export = px de la table × mm par px de la table × 72 ÷ 25,4
 */

// Bornes des tailles de police (pt d'export) : 7 pt, minimum de
// l'imprimerie professionnelle ; 100 pt (#413)
export const FONT_PT_MIN = 7
export const FONT_PT_MAX = 100

// pt d'export par px de la table
export const exportPtPerPx = () => mmPerTablePx() * 72 / 25.4

// pt CSS → px (table)
const CSS_PX_PER_PT = 96 / 72

/**
 * Taille d'export (pt, au dixième) d'une taille de la table +v+, en
 * +unit+ ('px' ou 'pt' CSS)
 */
export function toExportPt(v, unit = 'px'){
  const px = Number(v) * (unit == 'pt' ? CSS_PX_PER_PT : 1)
  return Math.round(px * exportPtPerPx() * 10) / 10
}

/**
 * Taille de la table (en +unit+, au centième) d'une taille d'export +pt+
 */
export function fromExportPt(pt, unit = 'px'){
  const px = Number(pt) / exportPtPerPx()
  return Math.round(px / (unit == 'pt' ? CSS_PX_PER_PT : 1) * 100) / 100
}

/**
 * Préférence +dp+ de taille de police (cf. Preferences_AppData) :
 * unité de sa valeur ('px' ou 'pt'), sinon null
 */
export function fontSizeUnitOf(dp){
  if ( !dp ) return null
  if ( dp.id == 'long_text_size' ) return 'pt'
  // (textes, section « Textes », #547)
  if ( /^marque_texte_size_\d$/.test(dp.id) ) return 'px'
  return /font-size:__VALUE__/.test(dp.selector_value || '') ? (dp.unite || 'px') : null
}

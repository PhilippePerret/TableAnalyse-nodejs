/**
 * Renversements (« * », « ** », « *** ») des accords et des harmonies
 * (#525, #526) : astérisques sous l'accord, pour TOUT accord, avec ou sans
 * « 7 » (« C7*** », « ii* »…). Les accords que la police PhilNote dessine
 * déjà avec leurs astérisques (ligatures) restent à la police. « I** »
 * reste « I » et ses deux astérisques (quarte et sixte : « I46 »).
 */

// Ligatures de la police qui dessinent les astérisques sous l'accord
const FONT_DRAWN = new Set([
    'I*', 'II*', 'II**', 'II***', 'III*', 'III**', 'IV*', 'IV**', 'IV***'
  , 'V*', 'V**', 'V***', 'VI*', 'VI**', 'VI***', 'VII*', 'VII**', 'VII***'
  , 'V7*', 'V7**', 'I7***', 'T**'
])

// Accord (sans espace) +token+ : code HTML (astérisques sous la partie
// avant le premier chiffre, « C » de « C7 »)
function tokenHtml(token){
  const m = token.match(/^(.+?)(\*{1,3})$/)
  if ( !m || FONT_DRAWN.has(token) ) return token
  const [, base, stars] = m
  const i = base.search(/[0-9]/)
  const head = i > 0 ? base.slice(0, i) : base, tail = i > 0 ? base.slice(i) : ''
  return `<span class="inv-head">${head}<span class="inv-stars">${stars}</span></span>${tail}`
}

// Contenu +html+ (échappé) d'une marque d'accord ou d'harmonie
export function inversionsHtml(html){
  return String(html ?? '').split(/(\s+)/).map(t => /^\s*$/.test(t) ? t : tokenHtml(t)).join('')
}

/**
 * Anacrouse déduite de la première barre de mesure (propre à Table
 * d'analyse, absent de ScoreImage) : notes placées avant le premier « | »
 * couvrant moins d'une mesure → « \partial <durée couverte> » ajouté au
 * début du code de chaque portée.
 *
 * Rien n'est ajouté :
 * - si le code contient déjà « \partial » ;
 * - si le début (avant le premier « | ») contient un élément dont la
 *   durée n'est pas lue avec certitude (n-olet, appoggiature, voix,
 *   commande inconnue, texte…) ;
 * - si les portées (piano, plusieurs portées) ne donnent pas la même
 *   durée ;
 * - si la métrique n'est pas de la forme « a/b ».
 */

// Commandes seules (sans durée) admises avant la première barre
const NEUTRAL = new Set([
    'stemUp', 'stemDown', 'stemNeutral', 'slurUp', 'slurDown', 'slurNeutral'
  , 'tieUp', 'tieDown', 'tieNeutral', 'p', 'pp', 'ppp', 'pppp', 'mp', 'mf'
  , 'f', 'ff', 'fff', 'ffff', 'fp', 'sf', 'sff', 'sfz', 'sp', 'spp', 'rfz'
  , 'cresc', 'decresc', 'dim', '<', '>', '!'
])

const REG_ITEM = /^(?:<[^<>]+>|[a-g](?:isis|eses|is|es|s)?[',]*[!?]?|[rsR]|q)(?<num>\d+)?(?<dots>\.*)(?<reste>.*)$/
// Suite admise après la durée : liaisons, ligatures, articulations,
// doigtés, commandes attachées (\fermata, \p…)
const REG_RESTE = /^(?:[~()\[\]]|-[.>^_!+\-1-9]|[_^][.>^_!+\-]|[_^-]?\\[a-zA-Z]+|\\[<>!]|[1-9])*$/

const gcd = (a, b) => b ? gcd(b, a % b) : a
const frac = (n, d) => { const g = gcd(n, d) ; return [n / g, d / g] }
const add  = ([a, b], [c, d]) => frac(a * d + c * b, b * d)

// Durée (fraction de ronde) d'une valeur LilyPond : 4 → 1/4, 4. → 3/8
function valueOf(num, dots){
  let v = frac(1, num), part = frac(1, num)
  for ( let i = 0 ; i < dots ; ++i ) { part = frac(part[0], part[1] * 2) ; v = add(v, part) }
  return v
}

/**
 * Durée (fraction de ronde) des notes placées avant le premier « | » du
 * code LilyPond +code+, ou null (pas de barre, élément non lu)
 */
export function durationBeforeFirstBar(code){
  const i = code.indexOf('|')
  if ( i < 0 ) return null
  let head = code.slice(0, i)
  if ( /["#{}]|<<|\\\\/.test(head.replace(/\\clef\s+"[^"]*"/g, '')) ) return null
  head = head.replace(/\\clef\s+(?:"[^"]*"|\S+)/g, ' ')
             .replace(/\\key\s+[a-g](?:isis|eses|is|es|s)?\s+\\(?:major|minor)/g, ' ')
  // Accords : espaces intérieurs retirés (un seul mot)
  head = head.replace(/<([^<>]*)>/g, (all, inner) => `<${inner.trim().replace(/\s+/g, '_')}>`)
  let total = [0, 1], current = [1, 4], count = 0
  for ( const tok of head.split(/\s+/).filter(Boolean) ) {
    if ( /^[~()\[\]]+$/.test(tok) ) continue
    if ( tok.startsWith('\\') ) {
      if ( NEUTRAL.has(tok.slice(1)) ) continue
      return null
    }
    const m = tok.match(REG_ITEM)
    if ( !m || !REG_RESTE.test(m.groups.reste) ) return null
    if ( m.groups.num ) {
      const n = parseInt(m.groups.num, 10)
      if ( ![1, 2, 4, 8, 16, 32, 64, 128].includes(n) ) return null
      current = valueOf(n, m.groups.dots.length)
    } else if ( m.groups.dots ) {
      return null
    }
    total = add(total, current)
    ++count
  }
  return count ? total : null
}

// Durée LilyPond d'une fraction de ronde : 1/4 → « 4 », 3/8 → « 4. »,
// 5/8 → « 8*5 »
export function lilyDuration([n, d]){
  if ( n == 1 ) return String(d)
  if ( n == 3 && d >= 2 ) return `${d / 2}.`
  return `${d}*${n}`
}

// Mesure (fraction de ronde) de la métrique +time+ (« 3/4 », true :
// 4/4, absente : 4/4), ou null
function measureOf(time){
  if ( time === undefined || time === null || time === false || time === true || time === '' ) return [1, 1]
  const m = String(time).trim().match(/^(\d+)\/(\d+)$/)
  if ( !m ) return null
  return frac(parseInt(m[1], 10), parseInt(m[2], 10))
}

/**
 * +codes+ : code LilyPond de chaque portée (solo : seulement le
 * premier) ; +time+ : métrique. Retourne les codes, avec « \partial »
 * au début quand le début forme une anacrouse.
 */
export function addAnacrouse(codes, {time, solo} = {}){
  const used = solo ? codes.slice(0, 1) : codes
  if ( !used.length || used.some(c => /\\partial\b/.test(c)) ) return codes
  const measure = measureOf(time)
  if ( !measure ) return codes
  const durs = used.map(durationBeforeFirstBar)
  if ( durs.some(d => !d) ) return codes
  const [n, d] = durs[0]
  if ( durs.some(x => x[0] != n || x[1] != d) ) return codes
  // Plus courte qu'une mesure ?
  if ( n * measure[1] >= measure[0] * d ) return codes
  const partial = `\\partial ${lilyDuration([n, d])} `
  return codes.map((c, i) => i < used.length ? partial + c : c)
}

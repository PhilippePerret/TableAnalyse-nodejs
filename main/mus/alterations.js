/**
 * Altérations du langage Mus de Table d'analyse (#423, décisions de
 * Phil, 2026-12-07) : « - » (bémol), « -- » (double bémol), « + »
 * (dièse), « ++ » (double dièse), collés à la lettre de la note, comme
 * dans l'application. Tonalité : « B- », « F+ », mineur « m » (« B-m »).
 *
 * Transformées en altérations LilyPond (es, eses, is, isis) AVANT tout
 * traitement du code. Les anciennes notations (« aes », « fis » ;
 * tonalités « Bb », « F# », « Fd », « bb- ») sont des erreurs qui disent
 * quoi écrire.
 *
 * Articulations et doigtés : seulement par « ^ » et « _ » (« c-. » est
 * un do bémol pointé).
 */
import { MusError } from './errors.js'

const REG_DEFINITION = /^([a-zA-Z0-9_\/\-]+)\=\=?$/
const LILY = {'-': 'es', '--': 'eses', '+': 'is', '++': 'isis'}
const MUS  = {es: '-', eses: '--', is: '+', isis: '++'}

// Note : lettre précédée d'un non-mot (ni lettre, chiffre, « _ », « \ »,
// « # », « / », « ’ », « ' »), suivie d'une ancienne altération ou de
// signes « - »/« + », puis d'un non-lettre
const REG_NOTE = /(^|[^A-Za-z0-9_\\#\/'’])([a-g])(eses|isis|es|is)?([+\-]+)?(?![A-Za-z])/g

const ALTERATIONS_HELP = 'bémol « - » (double « -- »), dièse « + » (double « ++ »), collés à la lettre de la note'

/**
 * Tonalité Mus +value+ (« B- », « F+ », « Am », « B-m ») → tonalité lue
 * par la suite du traitement (« Bes », « Fis », « Am », « Besm »)
 */
export function tuneToLily(value, {keepCase = false} = {}){
  const [first, ...rest] = String(value).trim().split(/\s+/)
  if ( /^(off|OFF|Off)$/.test(first) || first === '' ) return value
  const m = first.match(/^([a-gA-G])([+\-])?(m)?$/)
  // (lettre en capitale : jamais prise pour une note ensuite)
  if ( m ) return [`${keepCase ? m[1] : m[1].toUpperCase()}${m[2] ? LILY[m[2]] : ''}${m[3] || ''}`, ...rest].join(' ')
  const old = first.match(/^([a-gA-G])(es|is|b|d|#)?([m\-])?$/)
  if ( old ) {
    const alt = old[2] ? (['es', 'b'].includes(old[2]) ? '-' : '+') : ''
    const good = `${old[1].toUpperCase()}${alt}${old[3] ? 'm' : ''}`
    throw new MusError(`Tonalité « ${first} » : écrire « ${good} » (bémol « - », dièse « + », mineur « m » : « B-m »).`)
  }
  throw new MusError(`Tonalité « ${first} » inconnue : écrire la note suivie de son altération (« - » bémol, « + » dièse) et de « m » si mineur (p.e. « B- », « F+m »).`)
}

// Noms des variables définies (« nom= », « nom== ») du code +lines+
function definedNames(lines){
  return new Set(lines.map(l => (l.trim().match(REG_DEFINITION) || [])[1]).filter(Boolean))
}

/**
 * Une ligne de notes : altérations Mus → LilyPond ; anciennes notations :
 * erreur. Textes entre guillemets et variables définies intacts.
 */
function noteLine(line, names){
  // Morceaux : textes entre guillemets, blancs, mots
  let prev = null
  return line.split(/("(?:[^"\\]|\\.)*"|\s+)/).map(part => {
    if ( !part || /^\s+$/.test(part) || part.startsWith('"') ) return part
    const afterKey = prev && /^\\(tune|key)$/.test(prev)
    prev = part
    // (\key et \tune dans les notes : tonalité, « \key e- »)
    if ( afterKey ) return tuneToLily(part, {keepCase: true})
    // Variable définie (avec octave, répétition : « intro’ », « alb_C*2 »)
    if ( names.has(part.replace(/[',’*0-9]+$/, '')) ) return part
    return part.replace(REG_NOTE, (all, before, note, oldAlt, signs) => {
      if ( oldAlt ) {
        throw new MusError(`Notation « ${note}${oldAlt} » (dans « ${part} ») : écrire « ${note}${MUS[oldAlt]} » (${ALTERATIONS_HELP}).`)
      }
      if ( !signs ) return all
      // « c-. », « c4-1 »… : seuls « - », « -- », « + », « ++ » collés
      const alt = signs.match(/^(--|-|\+\+|\+)/)[1]
      return `${before}${note}${LILY[alt]}${signs.slice(alt.length)}`
    })
  }).join('')
}

/**
 * Code Mus complet +code+ (inclusions faites, commentaires retirés) :
 * altérations Mus → LilyPond
 */
export function musAlterations(code){
  const lines = code.split('\n')
  const names = definedNames(lines)
  return lines.map(line => {
    const s = line.trim()
    if ( s === '' || s.startsWith('->') || REG_DEFINITION.test(s) ) return line
    if ( s.startsWith('--') ) {
      const m = s.match(/^--(tune|key)\s+(.+)$/)
      return m ? `--${m[1]} ${tuneToLily(m[2])}` : line
    }
    if ( /^[A-Z]{3,}(\s|$)/.test(s) ) return line
    return noteLine(line, names)
  }).join('\n')
}

/**
 * (Tests, fichiers de ScoreImage) Code Mus à l'ancienne +code+ → code
 * Mus de Table d'analyse
 */
export function fromOldAlterations(code){
  const lines = code.split('\n')
  const names = definedNames(lines)
  return lines.map(line => {
    const s = line.trim()
    if ( s === '' || s.startsWith('#') || s.startsWith('->') || REG_DEFINITION.test(s) || /^[A-Z]{3,}(\s|$)/.test(s) ) return line
    const tune = v => {
      const [first, ...rest] = v.trim().split(/\s+/)
      const old = first.match(/^([a-gA-G])(es|is|b|d|#)?([m\-])?$/)
      if ( !old ) return v
      return [`${old[1]}${old[2] ? (['es', 'b'].includes(old[2]) ? '-' : '+') : ''}${old[3] ? 'm' : ''}`, ...rest].join(' ')
    }
    if ( s.startsWith('--') ) {
      const m = s.match(/^--(tune|key)\s+(.+)$/)
      return m ? `--${m[1]} ${tune(m[2])}` : line
    }
    let prev = null
    return line.split(/("(?:[^"\\]|\\.)*"|\s+)/).map(part => {
      if ( !part || /^\s+$/.test(part) || part.startsWith('"') ) return part
      const afterKey = prev && /^\\(tune|key)$/.test(prev)
      prev = part
      if ( afterKey ) return tune(part)
      if ( names.has(part.replace(/[',’*0-9]+$/, '')) ) return part
      return part.replace(REG_NOTE, (all, before, note, oldAlt) => oldAlt ? `${before}${note}${MUS[oldAlt]}` : all)
    }).join('')
  }).join('\n')
}

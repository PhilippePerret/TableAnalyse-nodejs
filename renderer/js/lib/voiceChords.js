/**
 * Commande vocale (cf. .claude/commande_vocale.md) : phrases dites →
 * accords écrits selon les conventions de l'application (batave :
 * « - » bémol, « + » dièse, « m » mineur, « 7M », « 5- », « 7- »,
 * « m75- », « / » basse en minuscule).
 *
 * Module pur (aucune dépendance) :
 *   - VOICE_WORDS          mots reconnus (grammaire de la reconnaissance)
 *   - chordFromWords(txt)  « fa dièse mineur septième » → « F+m7 », ou null
 *   - markFromWords(txt)   marque dite : accord par défaut, « modulation
 *                          en … », « emprunt en … » (décision de Phil)
 *   - phraseKey(txt)       clé d'une phrase
 *   - typeCommand(txt)     « type accord » → 'acc'…, ou null
 */

const NOTES = {do: 'C', 'ré': 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B'}
const ALTERS = {'dièse': '+', 'bémol': '-'}

// Qualités : suites de mots → chiffrage (les plus longues d'abord)
// (manuel, « Natures des accords »)
const QUALITIES = [
    [['demi', 'diminué'],          'm75-']
  , [['demi', 'diminuée'],         'm75-']
  , [['sixte', 'augmentée'],       '6+']
  , [['sus', 'quatre'],            '+4']
  , [['sus', 'deux'],              '+2']
  , [['sus', 'six'],               '+6']
  , [['septième', 'majeure'],      '7M']
  , [['septième', 'diminuée'],     '7-']
  , [['septième', 'diminué'],      '7-']
  , [['sept', 'diminuée'],         '7-']
  , [['sept', 'diminué'],          '7-']
  , [['quinte', 'diminuée'],       '5-']
  , [['quinte', 'diminué'],        '5-']
  , [['sixte', 'augmenté'],        '6+']
  , [['majeur', 'sept'],           '7M']
  , [['mineur'],                   'm']
  , [['majeur'],                   '']
  , [['majeure'],                  '']
  , [['augmenté'],                 '5+']
  , [['augmentée'],                '5+']
  , [['septième'],                 '7']
  , [['sept'],                     '7']
  , [['neuvième'],                 '9']
  , [['neuf'],                     '9']
  , [['sixte'],                    '6']
  , [['six'],                      '6']
  , [['onzième'],                  '11']
  , [['treizième'],                '13']
]

// Types de marque nommables (« type accord ») → type de l'application
export const VOICE_TYPES = {
    accord:     'acc'
  , harmonie:   'har'
  , modulation: 'mod'
  , emprunt:    'emp'
  , cadence:    'cad'
  , texte:      'txt'
}

export const VOICE_WORDS = [...new Set([
    ...Object.keys(NOTES), ...Object.keys(ALTERS)
  , ...QUALITIES.flatMap(([ws]) => ws)
  , 'sur', 'pédale', 'entre', 'parenthèses', 'en', 'type', ...Object.keys(VOICE_TYPES)
])]

const words = txt => String(txt || '').toLowerCase().replace(/[-’']/g, ' ').trim().split(/\s+/).filter(Boolean)

// Clé d'une phrase (mots reconnus seulement, dans l'ordre)
export const phraseKey = txt => words(txt).join(' ')

/**
 * « type accord » → 'acc' (cf. VOICE_TYPES), sinon null
 */
export function typeCommand(txt){
  const w = words(txt)
  return w.length == 2 && w[0] == 'type' && VOICE_TYPES[w[1]] || null
}

/**
 * Marque dite +txt+ (Phil, 2026-12-07 : les ambiguïtés sont rares) :
 *   « fa septième »               → {type: 'acc', content: 'F7'}
 *   « modulation en ré mineur »   → {type: 'mod', content: 'Dm'}
 *   « emprunt en sol »            → {type: 'emp', content: 'G'}
 * sinon null
 */
export function markFromWords(txt){
  const w = words(txt)
  const trigger = {modulation: 'mod', emprunt: 'emp'}[w[0]]
  if ( trigger ) {
    if ( w[1] != 'en' ) return null
    const content = chordFromWords(w.slice(2).join(' '))
    return content ? {type: trigger, content} : null
  }
  const content = chordFromWords(txt)
  return content ? {type: 'acc', content} : null
}

/**
 * Accord dit +txt+ → chiffrage de l'application, ou null si la phrase
 * n'est pas un accord (note, altération, qualités, « sur » + basse)
 */
export function chordFromWords(txt){
  const w = words(txt)
  if ( !w.length || !NOTES[w[0]] ) return null
  let i = 1, out = NOTES[w[0]]
  if ( ALTERS[w[i]] ) out += ALTERS[w[i++]]
  while ( i < w.length && w[i] != 'sur' && w[i] != 'entre' ) {
    const q = QUALITIES.find(([ws]) => ws.every((x, k) => w[i + k] == x))
    if ( !q ) return null
    out += q[1]
    i += q[0].length
  }
  if ( w[i] == 'sur' && w[i + 1] != 'pédale' ) {
    const bass = NOTES[w[i + 1]]
    if ( !bass ) return null
    out += '/' + bass.toLowerCase()
    i += 2
    if ( ALTERS[w[i]] ) out += ALTERS[w[i++]]
  }
  // « sur pédale » (cf. PEDAL), « entre parenthèses »
  if ( w[i] == 'sur' && w[i + 1] == 'pédale' ) { out += PEDAL ; i += 2 }
  if ( w[i] == 'entre' && /^parenthèses?$/.test(w[i + 1] || '') ) { out = `(${out})` ; i += 2 }
  return i == w.length ? out : null
}

// Accord sur pédale : « F7/p »
export const PEDAL = '/p'

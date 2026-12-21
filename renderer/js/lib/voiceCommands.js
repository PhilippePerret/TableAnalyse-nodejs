/**
 * Commande vocale : grammaire des commandes (manuel, « Commande vocale »,
 * cf. .claude/commande_vocale.md).
 *
 * Module pur (aucune dépendance) :
 *   - parseCommand(txt)  phrase dite → commande, 'partial' (début valide
 *                        d'une commande, la suite peut venir) ou null
 *   - COMMAND_WORDS      mots de la grammaire de la reconnaissance
 *
 * Commandes :
 *   {kind: 'split'}                        « diviser la fenêtre »
 *   {kind: 'goto', measure}                « aller [à la] mesure <n> »
 *   {kind: 'delete'}                       « supprimer » (marques sélectionnées)
 *   {kind: 'undo'}                         « annuler » (dernière opération)
 *   {kind: 'cancel'}                       « annuler la commande »
 *   {kind: 'mark', type, subtype, content, at}
 *       at : {measure, place} (« mesure <n> [<emplacement>] … ») ou null
 *       (sous la souris) ; subtype/content absents : demandés par
 *       l'éditeur de la marque (texte entré à la main)
 */
import { chordFromWords } from './voiceChords.js'

/**
 * Mots absents du vocabulaire du modèle (vosk-model-small-fr-0.22) :
 * suites de mots connus qui s'en approchent à l'oreille, remplacées par
 * le mot attendu
 */
export const ALIASES = [
    [['apo', 'ja', 'ture'], 'appogiature'], [['appât', 'ja', 'ture'], 'appogiature'], [['à', 'pots', 'ja', 'ture'], 'appogiature']
  , [['ana', 'croûte'], 'anacrouse'], [['ana', 'cruz'], 'anacrouse'], [['anna', 'cruz'], 'anacrouse']
  , [['médian'], 'médiante'], [['médiane'], 'médiante'], [['mé', 'diane'], 'médiante']
  , [['plat', 'gale'], 'plagale'], [['plat', 'gal'], 'plagale'], [['plage'], 'plagale']
  , [['fauré', 'haine'], 'fauréenne'], [['fauré', 'aine'], 'fauréenne'], [['fauré', 'hyène'], 'fauréenne'], [['fauré'], 'fauréenne']
].sort((a, b) => b[0].length - a[0].length)
// (mots remplacés par ALIASES, absents de la grammaire)
const MISSING = ['appogiature', 'anacrouse', 'médiante', 'plagale', 'fauréenne', 'sustonique', 'sousdominante', 'susdominante']

// Mots : minuscules, sans trait d'union ni apostrophe, « 1er » → premier,
// suites de ALIASES remplacées
export function wordsOf(txt){
  const raw = String(txt || '').toLowerCase()
    .replace(/[-’'‑]/g, ' ').replace(/[,.;:!?]/g, ' ')
    .replace(/\b1(er|re)\b/g, 'premier').replace(/\b2(e|nd|nde)\b/g, 'deuxième').replace(/\b3e\b/g, 'troisième')
    .trim().split(/\s+/).filter(Boolean)
  const out = []
  for ( let i = 0 ; i < raw.length ; ) {
    const a = ALIASES.find(([ws]) => ws.every((x, k) => raw[i + k] == x))
    if ( a ) { out.push(a[1]) ; i += a[0].length }
    else out.push(raw[i++])
  }
  return out
}

/* --- Nombres --- */

const UNITS = {
    zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9
  , dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16
}
const TENS = {vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60}
const NUMBER_WORDS = [...Object.keys(UNITS), ...Object.keys(TENS), 'cent', 'cents', 'mille', 'et']

/**
 * Nombre dit à partir de w[i] (« vingt trois », « quatre vingt dix sept »,
 * « cent douze », ou chiffres) : {value, next} ou null
 */
export function readNumber(w, i){
  if ( /^\d+$/.test(w[i] || '') ) return {value: Number(w[i]), next: i + 1}
  let total = 0, cur = 0, j = i
  while ( j < w.length ) {
    const x = w[j]
    // (un chiffre ne suit qu'une dizaine, une centaine ou rien :
    // « quatre vingt dix sept trois quarts » → 97)
    if ( x in UNITS ) {
      if ( cur % 10 != 0 ) break
      cur += UNITS[x]
    } else if ( x in TENS ) {
      // « quatre vingt(s) » : 80
      if ( TENS[x] == 20 && cur % 100 == 4 && j > i && w[j - 1] == 'quatre' ) cur += 76
      else if ( cur % 100 != 0 ) break
      else cur += TENS[x]
    } else if ( x == 'cent' || x == 'cents' ) {
      cur = (cur || 1) * 100
    } else if ( x == 'mille' ) {
      total += (cur || 1) * 1000 ; cur = 0
    } else if ( x == 'et' && j > i && w[j + 1] in UNITS ) {
      // (« vingt et un »)
    } else break
    ++j
  }
  return j > i ? {value: total + cur, next: j} : null
}

/* --- Accords (cf. voiceChords) --- */

const NOTE_WORDS = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si']
// Mots d'un accord : altérations, genres, natures, basse, pédale…
const CHORD_TAIL = [
    'dièse', 'bémol', 'mineur', 'majeur', 'majeure', 'septième', 'sept', 'diminuée', 'diminué', 'demi', 'quinte'
  , 'sixte', 'six', 'augmentée', 'augmenté', 'sus', 'quatre', 'deux', 'neuvième', 'neuf', 'onzième', 'treizième'
  , 'sur', 'pédale', 'entre', 'parenthèses', 'parenthèse'
]
// Accord à partir de w[i] (le plus long possible) : {content, next}
function readChord(w, i){
  if ( !NOTE_WORDS.includes(w[i]) ) return null
  let j = i + 1
  while ( j < w.length && (CHORD_TAIL.includes(w[j]) || (w[j - 1] == 'sur' && NOTE_WORDS.includes(w[j]))) ) ++j
  // Suite d'accord encore incomplète en fin de phrase (« do sur »)
  if ( j == w.length && j > i + 1 && !chordFromWords(w.slice(i, j).join(' ')) ) return {partial: true}
  // (le plus long accord valide)
  for ( let k = j ; k > i ; --k ) {
    const content = chordFromWords(w.slice(i, k).join(' '))
    if ( content ) return {content, next: k}
  }
  // Accord commencé (p.e. « do sur »), à compléter
  return j == w.length ? {partial: true} : null
}

/* --- Harmonies --- */

const DEGREES = [
    [['tonique'], 'I']
  , [['sustonique'], 'II'], [['sus', 'tonique'], 'II']
  , [['médiante'], 'III']
  , [['sous', 'dominante'], 'IV'], [['sousdominante'], 'IV']
  , [['dominante'], 'V']
  , [['sus', 'dominante'], 'VI'], [['susdominante'], 'VI']
  , [['sub', 'tonique'], 'VII']
]
const ROMAN_OF = {un: 'I', deux: 'II', trois: 'III', quatre: 'IV', cinq: 'V', six: 'VI', sept: 'VII'}
const ORDINALS = {premier: 1, première: 1, deuxième: 2, second: 2, seconde: 2, troisième: 3}
const HARMONY_WORDS = [
    'tonique', 'sustonique', 'sus', 'sub', 'médiante', 'sous', 'dominante', 'sousdominante', 'susdominante'
  , 'quarte', 'et', 'sixte', 'renversement', ...Object.keys(ORDINALS), 'de', 'napolitaine', 'augmentée', ...Object.keys(ROMAN_OF)
]
const matchAt = (w, i, ws) => ws.every((x, k) => w[i + k] == x)

// Renversement à partir de w[i] : {stars, next} (rien : {stars: '', next: i})
function readInversion(w, i){
  if ( ORDINALS[w[i]] && w[i + 1] == 'renversement' ) return {stars: '*'.repeat(ORDINALS[w[i]]), next: i + 2}
  if ( ORDINALS[w[i]] && i + 1 == w.length ) return {partial: true}
  return {stars: '', next: i}
}

// Convention pour les accords (#504) : 'minor' (minuscule = accord
// mineur) → « <degré> mineur » (« deux mineur », « sustonique mineur »)
// donne le degré en minuscules (« ii ») ; sinon « mineur » n'est pas
// accepté après un degré
let convention = 'classic'
export function setChordConvention(conv){ convention = conv == 'minor' ? 'minor' : 'classic' }

// Système des harmonies : 'figured' (basse chiffrée) → les harmonies
// dites sont des chiffrages (« quarte et sixte » → « 46 », « sixte
// sensible » → « +6 », « quarte tierce » → « 4 3 »)
let harmonySystem = 'degrees'
export function setHarmonySystem(sys){ harmonySystem = sys == 'figured' ? 'figured' : 'degrees' }

const FIGURE_WORDS = {
    seconde: '2', tierce: '3', quarte: '4', quinte: '5', sixte: '6', septième: '7', octave: '8'
  , neuvième: '9', dixième: '10', onzième: '11', douzième: '12', treizième: '13'
}
const FIGURE_ACC = {dièse: '#', bémol: 'b', bécarre: 'c'}
const FIGURED_WORDS = [...Object.keys(FIGURE_WORDS), ...Object.keys(FIGURE_ACC), 'et', 'sensible', 'diminuée', 'diminué', 'de', 'dominante', 'triton']

// Chiffre dit en w[i] (altération, intervalle, qualificatifs) : {text,
// next}, {partial} ou null
function readFigure(w, i){
  let acc = ''
  if ( FIGURE_ACC[w[i]] ) {
    acc = FIGURE_ACC[w[i]]
    // (altération seule : tierce altérée)
    if ( !FIGURE_WORDS[w[i + 1]] && w[i + 1] != 'triton' ) return {text: acc, next: i + 1}
    ++i
  }
  if ( w[i] == 'triton' ) return {text: acc + '+4', next: i + 1}
  const fig = FIGURE_WORDS[w[i]]
  if ( !fig ) return null
  let j = i + 1
  // (« sixte dièse » : altération dite après l'intervalle)
  if ( !acc && FIGURE_ACC[w[j]] && !FIGURE_WORDS[w[j + 1]] && w[j + 1] != 'triton' ) acc = FIGURE_ACC[w[j++]]
  let text = acc + fig
  if ( w[j] == 'sensible' ) { text = '+' + text ; ++j }
  else if ( ['diminuée', 'diminué'].includes(w[j]) ) { text += '/' ; ++j }
  else if ( w[j] == 'de' ) {
    if ( j + 1 == w.length ) return {partial: true}
    if ( w[j + 1] == 'dominante' ) { text += '+' ; j += 2 }
  }
  return {text, next: j}
}

// Chiffrage à partir de w[i] : chiffres liés par « et » superposés,
// successions séparées par une espace ; {content, next}, {partial} ou null
function readFigured(w, i){
  const cols = []
  let col = '', j = i
  for (;;) {
    const f = readFigure(w, j)
    if ( !f ) break
    if ( f.partial ) return f
    col += f.text ; j = f.next
    if ( w[j] == 'et' ) {
      if ( j + 1 == w.length ) return {partial: true}
      if ( readFigure(w, j + 1) ) { ++j ; continue }
    }
    cols.push(col) ; col = ''
  }
  if ( !cols.length ) return null
  return {content: cols.join(' '), next: j}
}

// Degré +roman+ suivi, en w[j], de « mineur » (convention minuscules) et
// d'un renversement : {content, next}, {partial} ou null
function minorDegree(roman, w, j){
  if ( convention != 'minor' ) return null
  if ( w[j] != 'mineur' ) return null
  const inv = readInversion(w, j + 1)
  if ( inv.partial ) return inv
  return {content: roman.toLowerCase() + inv.stars, next: inv.next}
}

// Harmonie à partir de w[i] : {content, next}, {partial} ou null
function readHarmony(w, i){
  if ( harmonySystem == 'figured' ) return readFigured(w, i)
  if ( matchAt(w, i, ['napolitaine']) ) return {content: 'N', next: i + 1}
  // Convention minuscules : « un mineur » … « sept mineur » (#504)
  if ( convention == 'minor' && ROMAN_OF[w[i]] ) {
    if ( i + 1 == w.length ) return {partial: true}
    const md = minorDegree(ROMAN_OF[w[i]], w, i + 1)
    if ( md ) return md
  }
  if ( matchAt(w, i, ['sixte', 'augmentée']) || matchAt(w, i, ['sixte', 'augmenté']) ) return {content: 'VI6+', next: i + 2}
  // Dominantes secondaires : « cinq de cinq », « sept de deux »…
  if ( ['cinq', 'sept'].includes(w[i]) ) {
    if ( i + 1 == w.length || (w[i + 1] == 'de' && i + 2 == w.length) ) return {partial: true}
    const target = w[i + 1] == 'de' && ['deux', 'quatre', 'cinq', 'six'].includes(w[i + 2]) && ROMAN_OF[w[i + 2]]
    if ( !target ) return null
    const inv = readInversion(w, i + 3)
    if ( inv.partial ) return inv
    return {content: `${ROMAN_OF[w[i]]}${inv.stars}/${target}`, next: inv.next}
  }
  const deg = DEGREES.find(([ws]) => matchAt(w, i, ws))
  if ( !deg ) {
    if ( ['sus', 'sous', 'sub'].includes(w[i]) && i + 1 == w.length ) return {partial: true}
    return null
  }
  let j = i + deg[0].length
  // Convention minuscules : « sustonique mineur » → « ii » (#504)
  const md = minorDegree(deg[1], w, j)
  if ( md ) return md
  if ( matchAt(w, j, ['quarte', 'et', 'sixte']) ) return {content: `${deg[1]}46`, next: j + 3}
  if ( w[j] == 'quarte' && (j + 1 == w.length || (w[j + 1] == 'et' && j + 2 == w.length)) ) return {partial: true}
  const inv = readInversion(w, j)
  if ( inv.partial ) return inv
  return {content: deg[1] + inv.stars, next: inv.next}
}

/* --- Types et sous-types --- */

// Types nommés (« accord », « type accord »…)
const TYPES = [
    [['accord'], 'acc'], [['harmonie'], 'har'], [['modulation'], 'mod'], [['emprunt'], 'emp']
  , [['cadence'], 'cad'], [['cadre'], 'bbx'], [['note'], 'not'], [['forme'], 'frm'], [['motif'], 'mot']
  , [['degré'], 'deg'], [['segment'], 'seg'], [['image'], 'img'], [['texte'], 'txt'], [['pédale'], 'ped']
  , [['cercle'], 'cir'], [['mise', 'en', 'page'], 'lay'], [['extrait'], 'ext']
    // Note de texte (#483) : « note de texte [lettre | numéro] »
  , [['note', 'de', 'texte'], 'ntx']
]

// Sous-types dits après leur type : type → [[mots], sous-type]
const SUBTYPES = {
  cad: [
      [['parfaite'], 'par'], [['imparfaite'], 'imp'], [['demi', 'cadence'], 'dem'], [['demi'], 'dem']
    , [['italienne'], 'ita'], [['rompue'], 'rom'], [['plagale'], 'pla'], [['fauréenne'], 'fau']
  ],
  bbx: [[['cellule'], 'cel'], [['texte'], 'bxt'], [['simple'], 'box']],
  not: [
      [['de', 'passage', 'chromatique'], 'pc'], [['passage', 'chromatique'], 'pc']
    , [['de', 'passage'], 'np'], [['passage'], 'np']
    , [['double', 'appogiature', 'chromatique'], 'dac'], [['double', 'appogiature'], 'da']
    , [['appogiature', 'chromatique'], 'ac'], [['appogiature'], 'ap']
    , [['double', 'broderie', 'chromatique'], 'dc'], [['double', 'broderie'], 'db']
    , [['broderie', 'chromatique'], 'bc'], [['broderie'], 'br']
    , [['retard'], 're'], [['échappée'], 'ec'], [['anticipation'], 'at'], [['naturelle'], 'in'], [['anacrouse'], 'an'], [['différence'], 'df']
  ],
  frm: [
      [['fin', 'de', 'partie'], 'fparz'], [['fin', 'partie'], 'fparz']
    , [['fin', 'de', 'section'], 'fsecz'], [['fin', 'section'], 'fsecz']
    , [['fin', 'de', 'segment'], 'fsegz'], [['fin', 'segment'], 'fsegz']
    , [['partie'], 'fpar'], [['section'], 'fsec'], [['segment'], 'fseg']
  ],
  txt: [
      [['gros'], 'size1'], [['grand'], 'size1'], [['moyen'], 'size2'], [['petit'], 'size3'], [['mini'], 'size4']
    , [['numéro', 'de', 'mesure'], 'mes'], [['long'], 'long'], [['index'], 'idx'], [['marge'], 'idx']
  ],
  lay: [[['saut', 'de', 'page'], 'pag'], [['délimitation'], 'del'], [['titre'], 'tit']],
  ntx: [[['lettre'], 'l'], [['numéro'], 'n']],
}

// Sous-types directs (sans leur type, cf. manuel) : [[mots], type, sous-type]
const DIRECT = [
    ...SUBTYPES.frm.filter(([ws]) => ws[ws.length - 1] != 'segment' || ws[0] == 'fin').map(([ws, s]) => [ws, 'frm', s])
  , ...SUBTYPES.not.filter(([ws]) => !['retard', 'naturelle', 'différence', 'passage'].includes(ws[0])).map(([ws, s]) => [ws[0] == 'de' ? ['note', ...ws] : ws, 'not', s])
  , [['retard'], 'not', 're'], [['note', 'naturelle'], 'not', 'in']
  , [['demi', 'cadence'], 'cad', 'dem']
  , [['saut', 'de', 'page'], 'lay', 'pag'], [['délimitation'], 'lay', 'del']
    // Textes : « petit texte », « grand texte », « texte moyen »…
  , ...[['grand', 'size1'], ['gros', 'size1'], ['moyen', 'size2'], ['petit', 'size3'], ['mini', 'size4']]
      .flatMap(([w, s]) => [[[w, 'texte'], 'txt', s], [['texte', w], 'txt', s]])
].sort((a, b) => b[0].length - a[0].length)

const longest = (list, w, i) => list.filter(([ws]) => matchAt(w, i, ws)).sort((a, b) => b[0].length - a[0].length)[0]
// Début (incomplet) d'une des suites de mots de +list+ à partir de w[i]
const startsOne = (list, w, i) => {
  const rest = w.slice(i)
  return rest.length > 0 && list.some(([ws]) => ws.length > rest.length && rest.every((x, k) => ws[k] == x))
}

// Forme : version cadre des sous-types (cf. Constants, FORME_CADRE_BORNE)
const FRAME_OF = {fpar: 'prt', fparz: 'prtz', fsec: 'sec', fsecz: 'secz'}

/* --- Emplacements dans la mesure --- */

const PLACES = [
    [['trois', 'quarts'], 'trois-quarts'], [['trois', 'quart'], 'trois-quarts']
  , [['début'], 'debut'], [['fin'], 'fin'], [['milieu'], 'milieu'], [['quart'], 'quart']
]

/**
 * Marque à partir de w[i] : {mark, next}, {partial} ou null
 */
function readMark(w, i){
  if ( w[i] == 'type' ) {
    if ( i + 1 == w.length ) return {partial: true}
    ++i
  }
  // Accord seul (marque accord)
  if ( NOTE_WORDS.includes(w[i]) ) {
    const c = readChord(w, i)
    if ( !c ) return null
    return c.partial ? c : {mark: {type: 'acc', content: c.content}, next: c.next}
  }
  // Sous-type direct
  const direct = longest(DIRECT, w, i)
  if ( direct ) return {mark: {type: direct[1], subtype: direct[2]}, next: i + direct[0].length}
  // Harmonie seule
  const h = readHarmony(w, i)
  if ( h ) return h.partial ? h : {mark: {type: 'har', content: h.content}, next: h.next}
  // Type nommé [sous-type] [valeur]
  const tp = longest(TYPES, w, i)
  if ( !tp ) {
    if ( startsOne(TYPES, w, i) || startsOne(DIRECT, w, i) ) return {partial: true}
    return null
  }
  const type = tp[1]
  let j = i + tp[0].length
  const mark = {type}
  // (types dont la valeur ou le sous-type peut être dit ensuite : la
  // suite est attendue ; motif, image, cercle : rien)
  if ( j == w.length ) return {mark, next: j, open: !['mot', 'img', 'cir'].includes(type)}
  switch(type){
    case 'acc': case 'mod': case 'emp': {
      // (« modulation en ré mineur »)
      if ( type != 'acc' && w[j] == 'en' ) {
        if ( ++j == w.length ) return {partial: true}
      }
      const c = readChord(w, j)
      if ( !c ) return null
      if ( c.partial ) return c
      return {mark: {type, content: c.content}, next: c.next}
    }
    case 'har': {
      const hh = readHarmony(w, j)
      if ( !hh ) return null
      return hh.partial ? hh : {mark: {type, content: hh.content}, next: hh.next}
    }
    case 'deg': case 'ped': case 'ext': {
      const n = readNumber(w, j)
      return n ? {mark: {type, content: String(n.value)}, next: n.next} : {mark, next: j}
    }
  }
  const subs = SUBTYPES[type]
  if ( subs ) {
    const s = longest(subs, w, j)
    if ( s ) return {mark: {type, subtype: s[1]}, next: j + s[0].length}
    if ( startsOne(subs, w, j) ) return {partial: true}
  }
  return {mark, next: j}
}

/**
 * Commande dite +txt+ → commande, 'partial' ou null (cf. en-tête)
 */
export function parseCommand(txt){
  const w = wordsOf(txt)
  if ( !w.length ) return null
  // Supprimer, annuler, annuler la commande
  if ( w[0] == 'supprimer' ) return w.length == 1 ? {kind: 'delete'} : null
  if ( w[0] == 'annuler' ) {
    if ( w.length == 1 ) return {kind: 'undo'}
    if ( w[1] != 'la' ) return null
    if ( w.length == 2 ) return 'partial'
    return w.length == 3 && w[2] == 'commande' ? {kind: 'cancel'} : null
  }
  // Diviser la fenêtre
  if ( matchAt(w, 0, ['diviser', 'la', 'fenêtre']) ) return w.length == 3 ? {kind: 'split'} : null
  if ( w[0] == 'diviser' ) return (w.length == 1 || (w.length == 2 && w[1] == 'la')) ? 'partial' : null
  // Aller [à la] mesure <n>
  if ( w[0] == 'aller' ) {
    let i = 1
    if ( w[i] == 'à' ) ++i
    if ( w[i] == 'la' ) ++i
    if ( i == w.length ) return 'partial'
    if ( w[i] != 'mesure' ) return null
    if ( i + 1 == w.length ) return 'partial'
    const n = readNumber(w, i + 1)
    return n && n.next == w.length ? {kind: 'goto', measure: n.value} : null
  }
  // [Mesure <n> [<emplacement>]] <marque>
  let i = 0, at = null
  if ( w[0] == 'mesure' ) {
    if ( w.length == 1 ) return 'partial'
    const n = readNumber(w, 1)
    if ( !n ) return null
    i = n.next
    at = {measure: n.value, place: 'debut'}
    // (« fin de partie » : sous-type, pas l'emplacement « fin »)
    const p = longest(PLACES, w, i)
    if ( p && !longest(DIRECT, w, i) ) { at.place = p[1] ; i += p[0].length }
    if ( i == w.length ) return 'partial'
  }
  const r = readMark(w, i)
  if ( !r ) return null
  if ( r.partial ) return 'partial'
  if ( r.next != w.length ) return null
  const cmd = {kind: 'mark', ...r.mark, at}
  // Marque qui peut encore être complétée (« accord » puis « fa »)
  r.open && (cmd.open = true)
  // Forme : toujours la version cadre (début et fin de partie, de section)
  if ( cmd.type == 'frm' && FRAME_OF[cmd.subtype] ) cmd.subtype = FRAME_OF[cmd.subtype]
  return cmd
}

export const COMMAND_WORDS = [...new Set([
    ...NOTE_WORDS, ...CHORD_TAIL, ...HARMONY_WORDS, ...FIGURED_WORDS, ...NUMBER_WORDS
  , ...TYPES.flatMap(([ws]) => ws), ...Object.values(SUBTYPES).flat().flatMap(([ws]) => ws)
  , ...DIRECT.flatMap(([ws]) => ws), ...PLACES.flatMap(([ws]) => ws)
  , 'type', 'en', 'diviser', 'la', 'fenêtre', 'aller', 'à', 'mesure', 'supprimer', 'annuler', 'commande'
  , ...ALIASES.flatMap(([ws]) => ws)
])].filter(x => !MISSING.includes(x))

/* --- Grammaire de la reconnaissance : phrases --- */

/**
 * Nombre +n+ (1 à 999) en toutes lettres, mots séparés : 97 → « quatre
 * vingt dix sept »
 */
export function spellNumber(n){
  const U = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
  const T = {2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante'}
  const below100 = n => {
    if ( n <= 16 ) return U[n]
    if ( n < 20 ) return `dix ${U[n - 10]}`
    const t = Math.floor(n / 10), u = n % 10
    if ( t == 7 && u == 1 ) return 'soixante et onze'
    if ( t == 7 || t == 9 ) return `${t == 7 ? 'soixante' : 'quatre vingt'} ${below100(10 + u)}`
    const base = t == 8 ? 'quatre vingt' : T[t]
    if ( u == 0 ) return t == 8 ? 'quatre vingts' : base
    return u == 1 && t != 8 ? `${base} et un` : `${base} ${U[u]}`
  }
  const c = Math.floor(n / 100), r = n % 100
  const head = c == 0 ? '' : c == 1 ? 'cent' : `${U[c]} cent${r ? '' : 's'}`
  return [head, r ? below100(r) : ''].filter(Boolean).join(' ')
}

/**
 * Phrases de la grammaire (modèle de langue de la reconnaissance, qui
 * apprend quels mots se suivent) : toutes les marques, mesures 1 à
 * +maxMeasure+, et les enchainements « mesure <n> [<emplacement>]
 * <marque> »
 */
export function commandPhrases(maxMeasure = 400){
  const P = new Set()
  const add = s => P.add(s)
  // (mot absent du vocabulaire : une phrase par suite de remplacement)
  const aliased = s => {
    const w = s.split(' ')
    const i = w.findIndex(x => MISSING.includes(x))
    if ( i < 0 ) return [s]
    return ALIASES.filter(([, m]) => m == w[i]).flatMap(([ws]) => aliased([...w.slice(0, i), ...ws, ...w.slice(i + 1)].join(' ')))
  }
  const marks = []
  // Accords
  const QUAL = ['', 'mineur', 'majeur', 'septième', 'mineur septième', 'septième majeure', 'majeur sept', 'septième diminuée', 'sept diminué'
    , 'demi diminué', 'quinte diminuée', 'augmenté', 'sixte', 'sixte augmentée', 'sus quatre', 'sus deux', 'sus six'
    , 'neuvième', 'mineur neuvième', 'onzième', 'treizième']
  const chords = []
  NOTE_WORDS.forEach(n => ['', ' dièse', ' bémol'].forEach(a => QUAL.forEach(q => chords.push(`${n}${a}${q ? ' ' + q : ''}`))))
  chords.forEach(c => { marks.push(c) ; add(`${c} sur pédale`) ; add(`${c} entre parenthèses`) })
  NOTE_WORDS.forEach(n => NOTE_WORDS.forEach(b => ['', ' dièse', ' bémol'].forEach(a => add(`${n} septième sur ${b}${a}`))))
  NOTE_WORDS.forEach(n => { marks.push(`accord ${n}`, `modulation en ${n}`, `emprunt en ${n}`, `modulation ${n}`, `emprunt ${n}`) })
  // Harmonies
  const INV = ['', ...Object.keys(ORDINALS).map(o => ` ${o} renversement`)]
  DEGREES.forEach(([ws]) => {
    const d = ws.join(' ')
    INV.forEach(i => marks.push(`${d}${i}`))
    marks.push(`${d} quarte et sixte`, `harmonie ${d}`)
  })
  ;['cinq', 'sept'].forEach(a => ['deux', 'quatre', 'cinq', 'six'].forEach(b => INV.forEach(i => marks.push(`${a} de ${b}${i}`))))
  marks.push('napolitaine', 'sixte augmentée', 'harmonie napolitaine', 'harmonie cinq de cinq')
  // Harmonies en basse chiffrée (seulement dans ce système : sinon,
  // phrases sans commande, qui troublent la reconnaissance)
  harmonySystem == 'figured' && ['quinte', 'sixte', 'quarte et sixte', 'septième', 'septième de dominante', 'sixte et quinte diminuée'
  , 'sixte sensible', 'triton', 'sixte et quinte', 'quarte et tierce', 'seconde', 'neuvième', 'neuvième de dominante'
  , 'quarte tierce', 'neuvième octave', 'septième sixte', 'dièse', 'bémol', 'bécarre', 'sixte dièse', 'dièse sixte'
  , 'bémol septième', 'quinte diminuée', 'quarte sensible', 'onzième', 'treizième'].forEach(f => marks.push(f, `harmonie ${f}`))
  // Types, sous-types
  TYPES.forEach(([ws, type]) => {
    const tp = ws.join(' ')
    marks.push(tp, `type ${tp}`)
    ;(SUBTYPES[type] || []).forEach(([ss]) => marks.push(`${tp} ${ss.join(' ')}`))
  })
  DIRECT.forEach(([ws]) => marks.push(ws.join(' ')))
  for ( let n = 1 ; n <= 7 ; ++n ) marks.push(`degré ${spellNumber(n)}`, `pédale ${spellNumber(n)}`)
  marks.forEach(add)
  // Mesures
  const firsts = [...new Set(marks.map(m => m.split(' ')[0]))]
  const places = PLACES.map(([ws]) => ws.join(' '))
  const lasts = new Set()
  for ( let n = 1 ; n <= maxMeasure ; ++n ) {
    const s = spellNumber(n)
    add(`aller à la mesure ${s}`) ; add(`aller mesure ${s}`) ; add(`mesure ${s}`)
    lasts.add(s.split(' ').pop())
  }
  // (enchainements : fin d'un nombre → emplacement ou marque)
  lasts.forEach(l => { places.forEach(p => add(`${l} ${p}`)) ; firsts.forEach(f => add(`${l} ${f}`)) })
  places.forEach(p => firsts.forEach(f => add(`${p} ${f}`)))
  add('diviser la fenêtre') ; add('supprimer') ; add('annuler') ; add('annuler la commande')
  return [...new Set([...P].flatMap(aliased))]
}

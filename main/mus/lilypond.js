/**
 * Traduction d'une ligne de code Mus en code LilyPond et composition du
 * fichier LilyPond complet (portage de ScoreImage/lib/required/
 * Lilypond.rb et lib/modules/grace_notes_module.rb).
 *
 * Un objet Lilypond par traduction (fichier .mus ou code), qui garde,
 * comme la classe Ruby, l'état d'une image à l'autre (indicateur des
 * mains au piano, tempo) ; reset() à chaque image (petites notes).
 */
import fs from 'node:fs'
import path from 'node:path'
import { rt, strip, splitWords, gsub, indexOf, nilIfEmpty, re } from './ruby.js'
import { ERREUR } from './errors.js'
import { System } from './system.js'
import {
  REG_REAL, REG_NOTE_WITH_DUREE_AND_REST, REG_GRACE_INNER, REG_TRILLE_WITH_TERM,
  REG_TRILL_START, REG_LONG_TRILL_START, REG_TRILL_END, REG_DOIGTE, REG_SUBSTITUTION_DOIGTE
} from './regexps.js'

const LILYPOND_VERSION = '2.24.0'
const LANG = 'fr'

export const CLE_TO_CLE_LILY = {
  'F': 'bass', 'F3': 'varbaritone',
  'G': 'treble', 'G1': 'french',
  'UT1': 'soprano', 'UT2': 'mezzosoprano',
  'UT3': 'alto', 'UT4': 'tenor', 'UT5': 'baritone'
}

export const REG_TUNE = /(?<note>[a-g])(?<alte>es|is|d|b|#)?(?<mode>[m\-])?/i
const REG_PUR_TUNE_IN = /[a-g](es|is)?/
const REG_PUR_TUNE = re(['^', REG_PUR_TUNE_IN, '$'])
const REG_KEY_LL = re(['\\\\key ', REG_PUR_TUNE_IN, ' \\\\(major|minor)'])
const REG_DOUBLE_KEYS = re(['(?<premier>', REG_KEY_LL, ')([\\t\\n ]+)(?<deuxieme>', REG_KEY_LL, ')'])
const REG_RIGHT_AND_LEFT_HAND = / \\(?<lrmark>(md|rh|mg|lh)t?) /

const OVERRIDE_PROXIMITY = '\\override SpacingSpanner.common-shortest-duration = #(ly:make-moment 1/%s)'
const NUMBER_BAR_PER = 'barNumberVisibility = #(every-nth-bar-number-visible %s)'
const NUMBER_BAR_ALL = 'barNumberVisibility = #all-bar-numbers-visible'
const OVERRIDE_BARNUM_DIR = '\\override BarNumber.direction = #%s'
const FIRST_MEASURE_NUMBER = 'currentBarNumber = #%s'
const OVERRIDE_BARNUM_VISIBILITY = '\\override BarNumber.break-visibility = ##(#%s #%s #%s)'

// Formatage « à la Ruby » : '%s' remplacés dans l'ordre
const fmt = (str, ...args) => { let i = 0 ; return str.replace(/%s/g, () => rubyToS(args[i++])) }
// Object#to_s
export const rubyToS = v => v === undefined || v === null ? '' : (typeof v == 'object' && v.from !== undefined ? `${v.from}..${v.to}` : String(v))

// Tonalité : '\key d \major' (format :with_key) ou 'd' (:only_note)
export function formateTune(str, format = 'with_key'){
  const vals = strip(str).match(REG_TUNE)
  const note = vals.groups.note.toLowerCase()
  const alte = ['b', 'es'].includes(vals.groups.alte) ? 'es' : (['d', 'is', '#'].includes(vals.groups.alte) ? 'is' : '')
  const mode = ['m', '-'].includes(vals.groups.mode) ? 'minor' : 'major'
  return format == 'with_key' ? `\\key ${note}${alte} \\${mode}` : `${note}${alte}`
}

// « x » d'un rythme (#540) : note sans hauteur, seul ou suivi de sa durée
// (suivi de tout sauf une lettre : durée, point, articulation « _. »…)
const RHYTHM_X     = /(?:^|[\s{(\[~<])x(?![a-zA-Z])/
const RHYTHM_X_ALL = /(?<avant>^|[\s{(\[~<])x(?![a-zA-Z])/g

export class Lilypond {

  constructor({chiffragePath} = {}){
    this.chiffragePath = chiffragePath
    this.rlHand = false
  }

  // À chaque nouvelle image (cf. reset_graces_options)
  reset(){ this.graces = {} }

  get options(){ return this._options }

  // Options (Hash) : système de portées, clés en symboles et en chaînes
  rationnaliseOptions(options){
    options.setSym('isystem', System.parse(options.str('staves_names'), options.str('staves_keys')))
    this._options = options.toSym()
  }
  opt(name){ return this._options.sym(name) }

  /* --- TRADUCTION D'UNE LIGNE --- */

  translate(str, options){
    this.rationnaliseOptions(options)
    str = ` ${str} `
    str = this.translateShortcuts(str)
    str = this.translateOctaves(str)
    str = ` ${strip(str)} ` ; str = this.translateArmure(str)
    str = ` ${strip(str)} ` ; str = this.translateKeys(str)
    str = ` ${strip(str)} ` ; str = this.translatePercents(str)
    str = ` ${strip(str)} ` ; str = this.translateNuplets(str)
    str = ` ${strip(str)} ` ; str = this.translateTrilles(str)
    str = ` ${strip(str)} ` ; str = this.translateGraces(str)
    str = ` ${strip(str)} ` ; str = this.translateStaffChange(str)
    str = ` ${strip(str)} ` ; str = this.translateParenthesis(str)
    str = ` ${strip(str)} ` ; str = this.translateChangmtMain(str)
    str = ` ${strip(str)} ` ; str = this.ensureParenthesis(str)
    return str
  }

  translateShortcuts(str){
    str = gsub(str, /(?<mark>tie|slur|stem)(Off|OFF)/, g => `${g.mark}Neutral`)
    if ( rt(this.opt('no_fingers')) ) {
      str = gsub(str, REG_DOIGTE, '')
    } else {
      str = gsub(str, REG_SUBSTITUTION_DOIGTE, g => `${g.pos}\\finger \\markup \\tied-lyric "${g.doigt1}~${g.doigt2}"`)
    }
    return str
  }

  translateOctaves(str){
    return gsub(str, / \\(\-?(8|15|0))ve /, (g, all, n) => ' \\ottava #' + ({'8': '1', '15': '2', '-8': '-1', '-15': '-2', '0': '0'})[n[0]] + ' ')
  }

  translateArmure(str){
    if ( !/(tune|key)/.test(str) ) return str
    return gsub(str, re(['\\\\(?<mark>tune|key) (?<key>', REG_TUNE, ') '], 'i'), g => {
      const k = g.key
      const barres = (g.mark == 'key' && REG_PUR_TUNE.test(k)) ? ' ' : ' \\bar "||" '
      return barres + formateTune(k) + ' '
    })
  }

  translateKeys(str){
    return gsub(str, /\\clef? ((?:F|G|UT)[1-5]?) /, (g, all, n) => `\\clef "${rubyToS(CLE_TO_CLE_LILY[n[0]])}" `)
  }

  translatePercents(str){
    return gsub(str, /\{ (.+?) \}x([0-9]+) /, (g, all, n) => `\\repeat percent ${n[1]} { ${n[0]} } `)
  }

  translateNuplets(str){
    return gsub(str, /([357])\{(.+?)\}/, (g, all, n) => {
      const notes = strip(n[1]), deno = Number(n[0])
      return `\\tuplet ${deno}/${deno - 1} { ${notes} }`
    })
  }

  translateTrilles(str){
    str = gsub(str, /(?<pos>[\^_]?\\)(?<what>start|stop)Tr /, g => `${g.pos}${g.what}TrillSpan `)
    if ( !REG_TRILL_START.test(str) ) return str
    if ( REG_LONG_TRILL_START.test(str) ) {
      let offsetIn = -1, offsetOut = -1
      try {
        while ( (offsetIn = indexOf(str, REG_LONG_TRILL_START, offsetIn + 1)) !== null ) {
          if ( offsetIn < offsetOut ) throw new Error(ERREUR[1700])
          offsetOut = indexOf(str, REG_TRILL_END, offsetOut + 1)
          if ( offsetOut === null ) throw new Error(ERREUR[1700])
        }
      } catch(e) {
        let s = str
        if ( s.length > 300 ) {
          let o = (offsetIn ?? 0) - 10
          if ( o < 0 ) o = 0
          s = s.slice(o, o + 101)
        }
        throw new Error(`${e.message} in ’${s}’`)
      }
    }
    str = gsub(str, REG_TRILLE_WITH_TERM, g => {
      const seq = ['\\afterGrace ']
      const notesdep = splitWords(g.notesdep)
      const noteDepart = notesdep.shift()
      const noteTrilled = notesdep.length > 0 ? notesdep[0] : null
      if ( noteTrilled ) seq.push('\\pitchedTrill ')
      seq.push(noteDepart)
      seq.push(`${g.pos ?? ''}\\startTrillSpan `)
      if ( noteTrilled ) seq.push(noteTrilled + ' ')
      seq.push(g.internotes)
      const gnotes = splitWords(g.gnotes)
      seq.push('{ ')
      seq.push(gnotes.shift() ?? '')
      if ( gnotes.length > 0 ) seq.push('[ ' + gnotes.join(' ') + ']')
      seq.push('\\stopTrillSpan }')
      return seq.join('')
    })
    str = gsub(str, /\\(?<position>[\^_])?tr\((?<sujet>.*?)\) /, g => {
      const n = splitWords(g.sujet)
      const pos = g.position ?? ''
      if ( n.length == 1 ) return n[0] + ' ' + pos + '\\trill '
      return '\\pitchedTrill ' + (n[0] ?? '') + '\\startTrillSpan ' + (n[1] ?? '') + '\\stopTrillSpan '
    })
    str = gsub(str, /\\([\^_])?tr\((.*?)\)\-/, (g, all, n) => `${n[1]} ${n[0] ?? ''}\\startTrillSpan`)
    str = gsub(str, /\\\-tr/, '\\stopTrillSpan')
    str = gsub(str, /\\([\^_])?tr\((.*?)\)/, (g, all, n) => `${n[1]} ${n[0] ?? ''}\\trill`)
    return str
  }

  /* --- Petites notes (grace_notes_module) --- */

  graceTypeOf(inner){
    if ( inner.endsWith('/-') ) return 'acciaccatura'
    if ( inner.endsWith('/') ) return 'slashed'
    if ( inner.endsWith('-') ) return 'appoggiatura'
    return 'grace_note'
  }
  memo(key, fn){ return key in this.graces ? this.graces[key] : (this.graces[key] = fn()) }
  get noGraces(){ return this.memo('no_graces', () => this.opt('no_graces')) }
  noGraceNoteType(type){ return rt(this.noGraces) && String(this.noGraces).includes(type) }
  get noAppoggiatura(){ return this.memo('a', () => this.noGraceNoteType('a')) }
  get noAcciaccatura(){ return this.memo('c', () => this.noGraceNoteType('c')) }
  get noSlashedGrace(){ return this.memo('s', () => this.noGraceNoteType('s')) }
  get noGraceNotes(){ return this.memo('g', () => this.noGraceNoteType('g')) }
  get noGraceInParenthesis(){ return this.memo('p', () => this.noGraceNoteType('p')) }
  get grOutOfParenthesis(){ return this.memo('out', () => !this.noGraceInParenthesis) }
  get noGrace(){ return this.memo('none', () => rt(this.opt('no_grace'))) }

  translateGraces(str){
    if ( this.noGraceInParenthesis ) {
      const reParen = re(['\\\\\\(', REG_GRACE_INNER, '\\\\\\)'])
      if ( this.noGrace ) {
        str = gsub(str, reParen, '')
      } else {
        str = gsub(str, reParen, (g, tout) => {
          switch(this.graceTypeOf(g.inner)){
            case 'acciaccatura': return this.noAcciaccatura ? '' : tout
            case 'slashed':      return this.noSlashedGrace ? '' : tout
            case 'appoggiatura': return this.noAppoggiatura ? '' : tout
            case 'grace_note':   return this.noGraceNotes ? '' : tout
          }
        })
      }
    }
    return gsub(str, REG_GRACE_INNER, g => {
      if ( this.noGrace ) return ''
      const note = g.inner
      const onlyNotes = splitWords(note.replace(/[\/\-]{1,2}$/, ''))
      const firstNote = onlyNotes.shift()
      const allNotes = onlyNotes.length > 0 ? '{ ' + firstNote + ' ' + onlyNotes.join(' ') + ' }' : (firstNote ?? '')
      let seq
      switch(this.graceTypeOf(note)){
        case 'acciaccatura': seq = this.noAcciaccatura && this.grOutOfParenthesis ? null : '\\acciaccatura' ; break
        case 'slashed':      seq = this.noSlashedGrace && this.grOutOfParenthesis ? null : '\\slashedGrace' ; break
        case 'appoggiatura': seq = this.noAppoggiatura && this.grOutOfParenthesis ? null : '\\appoggiatura' ; break
        case 'grace_note':   seq = this.noGraceNotes && this.grOutOfParenthesis ? null : '\\grace' ; break
      }
      return seq === null ? '' : seq + ' ' + allNotes
    })
  }

  translateStaffChange(str){
    str = gsub(str, /(Phaut|\\up)\b/, '\\change Staff = "haute"')
    return gsub(str, /(Pbas|\\down)\b/, '\\change Staff = "basse"')
  }

  translateParenthesis(str){
    return gsub(str, re(['(?<taille>', REG_REAL, ')?\\\\\\((?<padding>', REG_REAL, ')?(?<inner>.+?)\\\\\\)']), g => {
      const inner = g.inner
      const taille = ` \\once \\override Parentheses.font-size = #${nilIfEmpty(g.taille) ?? '1'} `
      const padding = g.padding === undefined ? '' : ` \\once \\override Parentheses.padding = #${g.padding} `
      return `${padding} ${taille} \\parenthesize ${inner} `
    })
  }

  translateChangmtMain(str){
    if ( !REG_RIGHT_AND_LEFT_HAND.test(str) ) return str
    this.rlHand = true
    return gsub(str, re([REG_RIGHT_AND_LEFT_HAND, REG_NOTE_WITH_DUREE_AND_REST]), g => {
      const justnote = `${g.note ?? ''}${g.alter ?? ''}${g.octave ?? ''}`
      const restnote = `${g.duration ?? ''}${g.reste ?? ''}`
      const lrmark = g.lrmark
      let mark = /^(mg|lh)/.test(lrmark) ? 'lhMark' : (/^(md|rh)/.test(lrmark) ? 'rhMark' : '')
      if ( lrmark.endsWith('t') ) mark = `${mark}Text`
      return ` \\set fingeringOrientations = #'(left) <${justnote}\\finger \\${mark}>${restnote} `
    })
  }

  ensureParenthesis(str){
    str = gsub(str, /\\parenthesize \\(?<otype>slashedGrace|grace|appoggiatura|acciaccatura) (?<inner>.+?) /, g =>
      `\\once \\override Parentheses.padding = #0.0 \\once \\override Parentheses.font-size = #2.5 \\${g.otype} { \\parenthesize ${g.inner} }`)
    let security = 0
    while ( /<[^>]+Parentheses.font-size[^>]+>/.test(str) ) {
      str = gsub(str, re(['<(?<avant>[^>]+)(?<taille>\\\\once \\\\override Parentheses.font-size = #', REG_REAL, ')(?<apres>[^>]*)>']), g => `${g.taille} <${g.avant}${g.apres}>`)
      if ( ++security > 1000 ) throw new Error(fmt(ERREUR[2000], str))
    }
    security = 0
    while ( /<([^>]+)Parentheses.padding([^>]+)>/.test(str) ) {
      str = gsub(str, re(['<(?<avant>[^>]+)(?<padding>\\\\once \\\\override Parentheses.padding = #', REG_REAL, ')(?<apres>[^>]*)>']), g => `${g.padding} <${g.avant}${g.apres}>`)
      if ( ++security > 1000 ) throw new Error(fmt(ERREUR[2001], str))
    }
    return str
  }

  /* --- COMPOSITION DU FICHIER --- */

  compose(code, options){
    this.rationnaliseOptions(options)
    const sep = '\n% --- %\n'
    return this.beautify(this.header() + sep + this.blocScore(code, options) + sep + this.footer())
  }

  blocScore(code, options){
    const c = []
    this.rlHand && c.push(this.codeForRLHandBracket())
    c.push('\\score {')
    c.push(this.blocLayout())
    c.push(this.body(code, options.sym('system')))
    c.push('} %/fin de score')
    return c.join('\n')
  }

  codeForRLHandBracket(){
    const [md, mg] = LANG == 'fr' ? ['m.d.', 'm.g.'] : ['r.h.', 'l.h.']
    return `
lhMarkText = \\markup {
  \\concat {
    \\override #'(font-encoding . latin1) \\italic "${mg} "
    \\path #0.1 #'((moveto 0 -0.5)(rlineto 0 2.5)(rlineto 0.5 0))
  }
}
rhMarkText = \\markup {
  \\concat {
    \\override #'(font-encoding . latin1) \\italic "${md} "
    \\path #0.1 #'((moveto 0 1)(rlineto 0 -2.5)(rlineto 0.5 0))
  }
}
lhMark = \\markup {
  \\path #0.1 #'((moveto -1 0)(rlineto 0 3.5)(rlineto 0.5 0))
}
rhMark = \\markup {
  \\path #0.1 #'((moveto -1 0)(rlineto 0 -3.5)(rlineto 0.5 0))
}

`
  }

  // Mise en forme (indentation) du code final
  beautify(code){
    const ary = []
    let indent = 0
    const istr = () => '  '.repeat(Math.max(0, indent))
    let nextIndent = false
    for ( let line of code.split('\n') ) {
      line = strip(line)
      if ( line === '' ) continue
      if ( line.endsWith('<<') || line.endsWith('{') ) {
        nextIndent = true
      } else if ( line == '>>' ) {
        indent -= 1
      } else if ( line.endsWith('}') ) {
        const open = (line.match(/\{/g) || []).length, clos = (line.match(/\}/g) || []).length
        if ( clos > open ) indent -= 1
      }
      ary.push(istr() + line)
      if ( nextIndent ) { indent += 1 ; nextIndent = false }
    }
    // (Ruby : "  " * n, n négatif → erreur ; ici, jamais négatif)
    return gsub(ary.join('\n'), REG_DOUBLE_KEYS, g => g.deuxieme)
  }

  body(code, system){
    // Rythme (#540) : option --rythme, ou lignes faites seulement de « x »
    // (et de silences) ; une portée rythmique par ligne
    if ( this.isRhythm(code) ) return this.systemForRhythm(code)
    if ( system === 1 ) system = 'solo'
    if ( system === 'piano' ) {
      const names = this.opt('staves_names')
      const first = names === undefined || names === null ? '' : (typeof names == 'string' ? names[0] ?? '' : names[0])
      return this.systemForPiano(code, {name: String(first).toLowerCase() == 'piano'})
    }
    if ( system === 'solo' ) return this.systemForSolo(code, this._options.dup())
    if ( system === 'quatuor' ) return this.systemForQuatuor(code)
    if ( typeof system == 'number' ) return this.systemForXStaves(code)
    throw new Error(`La valeur '${system}' pour 'system' est intraitable… (inconnue)`)
  }

  /**
   * Code de rythme (#540) : option --rythme, ou chaque ligne faite de
   * « x » (avec durée, points, liaisons, ligatures), de silences et de
   * barres, avec au moins un « x »
   */
  isRhythm(code){
    if ( rt(this.opt('rythme')) ) return true
    const lines = (Array.isArray(code) ? code : [code]).map(c => rubyToS(c)).filter(c => strip(c) !== '')
    if ( !lines.length ) return false
    const word = w => {
      // (articulations : « _. », « ^> », « -- »…)
      w = w.replace(/[\[\](){}~]/g, '').replace(/[_^-](?:[.>^+!_\-]|"[^"]*")/g, '')
      return w === '' || /^\|+$/.test(w) || /^"[^"]*"$/.test(w) || /^\d+\.*$/.test(w) || /^\\[a-zA-Z]+$/.test(w) || /^\d+\/\d+$/.test(w) || /^[xrs](\d+\.*)?(\*\d+(\/\d+)?)?$/.test(w)
    }
    return lines.every(l => strip(l).split(/\s+/).every(word)) && lines.some(l => RHYTHM_X.test(l))
  }

  systemForRhythm(code){
    const lines = (Array.isArray(code) ? code : [code]).map(c => rubyToS(c)).filter(c => strip(c) !== '')
    const staff = line => `\\new RhythmicStaff {
  ${this.optionNoTime()}
  ${this.optionNumMesure()}
  ${gsub(line, RHYTHM_X_ALL, g => g.avant + 'c')}
}
`
    return `<<
${lines.map(staff).join('')}>>
`
  }

  systemForSolo(code, params){
    return `\\new Staff ${this.markWithStaff(params)}<<
${this.markinTransposition()}\\relative c' {
  ${this.optionNoTime()}
  ${this.optionNoStem()}
  \\clef "treble"
  ${this.optionTonalite()}
  ${this.optionNumMesure()}
  ${code[0]}
}
>>
`
  }

  systemForPiano(code, params){
    const p = new Map()
    if ( params.name ) p.set('name', 'PIANO')
    return `\\new PianoStaff ${this.markWithStaff(p)}<<
  \\new Staff = "haute" \\with {
    \\consists Span_arpeggio_engraver
  }
  {
    % enforce creation of all contexts at this point of time
    \\clef "treble"
    ${this.markinTransposition()}\\relative c' {
      ${this.optionNoTime()}
      ${this.optionNoStem()}
      ${this.optionTonalite()}
      ${this.optionNumMesure()}
      ${code[0]}
    }
  }
  \\new Staff = "basse" \\with {
    \\consists Span_arpeggio_engraver
  }
  {
    \\clef bass
    ${this.markinTransposition()}\\relative c {
      ${this.optionNoTime()}
      ${this.optionNoStem()}
      ${this.optionTonalite()}
      ${rubyToS(code[1])}
    }
  }
>>
`
  }

  systemForXStaves(code){
    const isystem = this.opt('isystem')
    const c = [isystem.startMark]
    code.forEach((codePortee, idx) => {
      const staff = isystem.staves[idx]
      if ( staff.inGroup && staff.firstStaff ) c.push(staff.group.startMark)
      c.push(this.staffFor(codePortee, new Map([['name', staff.finalName], ['key', staff.key]])))
      if ( staff.inGroup && staff.lastStaff ) c.push(staff.group.endMark)
    })
    c.push(isystem.endMark)
    return c.join('\n')
  }

  systemForQuatuor(code){
    return `  \\new StaffGroup <<
    ${this.staffFor(code[0], new Map([['name', 'Violon 1']]))}
    ${this.staffFor(code[1], new Map([['name', 'Violon 2']]))}
    ${this.staffFor(code[2], new Map([['name', 'Alto'], ['key', 'alto']]))}
    ${this.staffFor(code[3], new Map([['name', 'Cello'], ['key', 'bass']]))}
  >>
`
  }

  staffFor(code, params){
    const key = params.get('key')
    const relative = key == 'F' ? '' : (typeof key == 'string' && /^UT/.test(key) ? "'" : "''")
    const staffCle = rt(key) ? `\\clef ${rubyToS(CLE_TO_CLE_LILY[key])}\n` : ''
    return `\\new Staff ${this.markWithStaff(params)} {
  ${this.markinTransposition()}\\relative c${relative} {
    ${staffCle}
    ${this.optionNoTime()}
    ${this.optionNoStem()}
    ${this.optionTonalite()}
    ${this.optionNumMesure()}
    ${rubyToS(code)}
  }
}
`
  }

  // +params+ : Map (ou RHash) ; params[:name]
  markWithStaff(params){
    const name = params instanceof Map ? params.get('name') : params.sym('name')
    const withs = []
    if ( this.opt('merge_rests') !== false ) withs.push('\\consists Merge_rests_engraver')
    if ( this.opt('dont_connect_arpeggios') !== false ) withs.push('\\consists Span_arpeggio_engraver')
    if ( rt(name) ) withs.push(`instrumentName = ${rubyToS(name)}`)
    return withs.length ? `\\with { ${withs.join('\n')} } ` : ''
  }

  header(){
    const chiffrage = this.opt('chiffrage') === true && this.chiffragePath ? fs.readFileSync(this.chiffragePath, 'utf8') : ''
    return `\\version "${LILYPOND_VERSION}"

#(set-default-paper-size ${this.optionPageFormat()})
${this.optionGlobalStaffSize() ?? ''}


${chiffrage}

\\paper{
  indent=0\\mm
  oddFooterMarkup=##f
  oddHeaderMarkup=##f
  bookTitleMarkup = ##f
  scoreTitleMarkup = ##f

  ${this.optionPageNumbers()}
  ${this.optionVspaceBetweenSystems()}
  ${this.optionsSystemCountPerPage() ?? ''}
}

`
  }

  blocLayout(){
    return `\\layout {
  \\context {
    % On utilise context pour utiliser des context
    ${this.optionStavesVspace()}
    ${this.layoutContextScore()}
  }

}
`
  }

  layoutContextScore(){
    const o = this._options
    const lines = []
    if ( this.opt('barres') === false ) lines.push('\\hide BarLine')
    if ( rt(this.opt('proximity')) ) lines.push(fmt(OVERRIDE_PROXIMITY, this.opt('proximity')))
    if ( this.opt('mesures') === false || this.opt('mesure') === false ) {
      lines.push('\\omit BarNumber')
    } else {
      if ( rt(this.opt('number_per_5')) ) o.setSym('number_per', 5)
      if ( rt(this.opt('first_measure')) && !rt(this.opt('mesure')) ) lines.push(NUMBER_BAR_ALL)
      if ( rt(this.opt('measure_number_under_staff')) ) lines.push(fmt(OVERRIDE_BARNUM_DIR, 'DOWN'))
      if ( rt(this.opt('mesure')) ) lines.push(fmt(FIRST_MEASURE_NUMBER, this.opt('mesure')))
      if ( rt(this.opt('number_per')) ) {
        lines.push(fmt(NUMBER_BAR_PER, this.opt('number_per')))
        lines.push(fmt(OVERRIDE_BARNUM_VISIBILITY, 'f', 't', 't'))
      } else if ( rt(this.opt('first_measure')) ) {
        const cours = rt(this.opt('number_per')) ? 't' : 'f'
        lines.push(fmt(OVERRIDE_BARNUM_VISIBILITY, 'f', cours, 't'))
      }
    }
    return lines.length ? '\\Score' + '\n' + lines.join('\n') : ''
  }

  optionsSystemCountPerPage(){
    const n = rt(this.opt('system_count')) ? this.opt('system_count') : this.opt('system_count_per_page')
    return rt(n) ? `max-systems-per-page = #${rubyToS(n)}` : null
  }

  optionGlobalStaffSize(){
    const s = this.opt('staff_size')
    if ( rt(s) && parseInt(rubyToS(s), 10) > 0 ) return `#(set-global-staff-size ${rubyToS(s)})`
    return null
  }

  footer(){ return '\n' }

  optionPageNumbers(){
    const p = this.opt('page_numbers')
    if ( p === false ) return 'print-page-number = ##f'
    if ( rt(p) ) return `print-page-number = ##t\npage-number-type = #'${rubyToS(p)}`
    return ''
  }

  optionVspaceBetweenSystems(){
    const v = this.opt('systems_vspace')
    if ( !rt(v) ) return ''
    return `system-system-spacing = #'(
  (basic-distance . ${rubyToS(v)})
  (minimum-distance . ${rubyToS(v)})
  (padding . 1)
  (stretchability . 10))
`
  }

  optionStavesVspace(){
    const v = this.opt('staves_vspace')
    if ( !rt(v) ) return ''
    return `\\Staff
\\override VerticalAxisGroup
  .staff-staff-spacing.basic-distance = ${rubyToS(v)}
`
  }

  optionPageFormat(){
    const o = this._options
    if ( !rt(o.sym('page')) ) o.setSym('page', `"a0" 'landscape`)
    let page = rubyToS(o.sym('page'))
    if ( !page.startsWith('"') ) { page = `"${page}"` ; o.setSym('page', page) }
    return page.toLowerCase()
  }

  optionNumMesure(){ return rt(this.opt('mesure')) ? '\\bar "" % pour que le premier numéro de mesure s\'affiche\n' : '' }

  optionNoTime(){
    const t = this.opt('time')
    if ( t === true ) return ''
    if ( t === undefined || t === null || t === false ) return '\\omit Staff.TimeSignature'
    return '\\time ' + rubyToS(t)
  }
  optionNoStem(){ return rt(this.opt('no_stem')) ? '\\override Voice.Stem.transparent = ##t' : '' }
  optionTonalite(){ return rt(this.opt('key')) ? rubyToS(this.opt('formated_key')) : '' }
  markinTransposition(){ return rt(this.opt('transpose')) ? `\\transpose ${rubyToS(this.opt('transpose'))} ` : '' }
}

/**
 * Bloc de code Mus (un paragraphe) : options, définition de variable,
 * image, commande (portage de ScoreImage/lib/required/BlockCode.rb et
 * BlockCode_mus_code_module.rb)
 */
import { rt, strip, splitWords, splitStr, gsub, indexOf, rindex, reEscape, re } from './ruby.js'
import { formateTune, rubyToS } from './lilypond.js'
import { transposedTune } from './transposition.js'
import { REG_REPETITION_ASTERISK, REG_MARK_OCTAVE_NOT_ABS, REG_NOTE_DUREE_SIMPLE } from './regexps.js'

const REG_SEQUENCE_IMAGES = /\b([a-zA-Z]+)([0-9]+?)<\->([0-9]+?)\b/
const REG_DEFINITION = /^[a-zA-Z0-9_\/\-]+\=\=?$/
const REG_3_VOIX = /<< (.+?) \/\/ (.+?) \/\/ (.+?) >>/
const REG_2_VOIX = /<< (.+?) \/\/ (.+?) >>/
const REG_REPETITIONS = /\% (?<segment>.+?) \%(?<iterations>[0-9]+)/
const REG_ARP2CHORD = /\\tieWait(?:(?<tie>[UD])(?<stem>[UD])?)?/
const REG_SUSPEND_REST_MERGE = /\\(?<not>not_)?merge_rests?/
const DOWN_OR_UP = {D: 'Down', U: 'Up'}
const ORNEMENTS = /(?<ornement>reverseturn|slashturn|haydnturn|turn|prall|mordent)/
const REG_ORNEMENTS_WITH_ALTE = re(['\\\\', ORNEMENTS, '(?<alte_sup>[#bn])'])
const REG_ORNEMENTS_WITH_DBLE_ALTE = re([REG_NOTE_DUREE_SIMPLE, '(?<position>[_\\^])?\\\\', ORNEMENTS, '(?<alte_sup>[#bn])?\\/(?<alte_inf>[#bn])'])
const REG_FIN_REPETITION_WITH_ALT = /\:\|([0-9]+)/
const REG_END_LAST_ALT = /(\|\||\|\.|\|\:)/
const DEGRES = 'abcdefg'
const NOTE_WITH_ALT_FROM_C = {
  0: {0: 'c', 1: 'cis'},
  1: {1: 'des', 2: 'd', 3: 'dis'},
  2: {3: 'ees', 4: 'e', 5: 'eis'},
  3: {4: 'fes', 5: 'f', 6: 'fis'},
  4: {6: 'ges', 7: 'g', 8: 'gis'},
  5: {8: 'aes', 9: 'a', 10: 'ais'},
  6: {10: 'bes', 11: 'b', 12: 'bis'},
}
const TABLE_DEMITONS_DIESES = ['c', 'cis', 'd', 'dis', 'e', 'f', 'fis', 'g', 'gis', 'a', 'ais', 'b']
const TABLE_DEMITONS_BEMOLS = ['c', 'des', 'd', 'ees', 'e', 'f', 'ges', 'g', 'aes', 'a', 'bes', 'b']
const ALTE_SIGN = {'#': '\\sharp', 'b': '\\flat', 'n': '\\natural'}

export class BlockCode {

  // +options+ : RHash des options courantes (copiée)
  constructor(rawCode, options){
    this.rawCode = rawCode
    this.options = options.dup()
    this.definitionName = null
    this.imageName = null
  }

  get isDefinition(){ return this.definitionName !== null }
  get isGlobal(){ return this.isDefinition && this.isGlobalDefinition }
  get onlyOptions(){ return this.linesCode.length == 0 }
  get start(){ return !!this.mustStart }
  get stop(){ return !!this.mustStop }

  parse(){
    this.linesCode = []
    const lines = splitStr(this.rawCode, '\n')
    if ( lines.length && REG_DEFINITION.test(lines[0]) ) {
      this.isGlobalDefinition = true
      const line1 = lines.shift()
      this.definitionName = line1.endsWith('==') ? line1.slice(0, -2) : line1.slice(0, -1)
    }
    for ( let line of lines ) {
      line = strip(line)
      if ( line.startsWith('->') ) {
        this.imageName = strip(line.slice(2))
      } else if ( line.startsWith('--') ) {
        this.traiteAsOption(line.slice(2))
      } else if ( /^[A-Z]{3,}$/.test(splitWords(line)[0] ?? '') ) {
        this.traiteAsCommande(line)
      } else {
        this.linesCode.push(line)
      }
    }
    const o = this.options
    // Table d'analyse (#425) : sans nom d'image ni système à plusieurs
    // portées déclaré (--piano, --quatuor, --staves, --staves_names,
    // --staves_keys), plusieurs lignes = une seule portée, passage à la
    // ligne forcé (\break) à chaque retour à la ligne. (ScoreImage :
    // lignes suivantes ignorées ; avec un nom d'image, une portée par
    // ligne, gardé)
    const multiStaves = rt(this.imageName) || ['piano', 'quatuor', 'staves', 'staves_names', 'staves_keys'].some(k => rt(o.str(k)) || rt(o.sym(k)))
    if ( !this.isDefinition && !multiStaves && this.linesCode.length > 1 ) {
      this.linesCode = [this.linesCode.join(' \\break ')]
    }
    if ( this.linesCode.length == 1 ) {
      if ( rt(o.str('piano')) ) {
        this.linesCode.push(this.linesCode[0])
      } else if ( rt(o.sym('staves_keys')) ) {
        const nb = splitStr(rubyToS(o.sym('staves_keys')), ',').length
        for ( let i = 0 ; i < nb - 1 ; ++i ) this.linesCode.push(this.linesCode[0])
      }
    }
    if ( rt(this.imageName) && this.linesCode.length > 1 && !rt(o.sym('staves_keys')) ) {
      o.setStr('staves_keys', Array(this.linesCode.length).fill('G').join(','))
    }
    this.linesCode = this.linesCode.map((line, idx) => this.traiteAsCodeMscore(line, idx))
  }

  traiteAsOption(optLine){
    const o = splitWords(optLine)
    let opt = o.shift()
    const setting = o.length == 0 ? null : o.join(' ')
    let val = ['OFF', 'Off', 'off'].includes(setting) ? false : (setting === null ? true : setting)
    switch(opt){
      case 'page': val = `"${rubyToS(val)}"` ; break
      case 'tune': case 'key':
        opt = 'key'
        if ( val !== false ) {
          this.options.setSym('formated_key', formateTune(rubyToS(val)))
          val = formateTune(rubyToS(val), 'only_note')
        }
        break
      case 'proximity':
        if ( rt(val) && typeof val == 'string' && val.includes('-') ) {
          const [from, to] = val.split('-').map(i => parseInt(i, 10) || 0)
          val = {from, to}
        }
        break
    }
    this.options.setStr(opt, val).setSym(opt, val)
  }

  traiteAsCommande(line){
    const commande = splitWords(line)[0]
    if ( commande == 'START' ) this.mustStart = true
    else if ( commande == 'STOP' ) this.mustStop = true
    else throw new Error(`Je ne connais pas la commande "${line}"`)
  }

  /* --- Définitions (variables) --- */

  traiteDefinitionsIn(str, lineIdx){
    const definitions = new Map([...this.options.sym('definitions_locales'), ...this.options.sym('definitions_globales')])
    str = ` ${str} `
    if ( str.includes('<->') ) {
      str = gsub(str, REG_SEQUENCE_IMAGES, (g, all, n) => {
        const prefix = n[0], start = parseInt(n[1], 10), stop = parseInt(n[2], 10)
        const names = []
        for ( let i = start ; i <= stop ; ++i ) definitions.has(`${prefix}${i}`) && names.push(`${prefix}${i}`)
        return names.join(' ')
      })
    }
    definitions.forEach((blocode, search) => {
      if ( !new RegExp(search).test(str) ) return
      const remp = blocode.linesCode[lineIdx] ?? blocode.linesCode[0]
      if ( typeof remp != 'string' ) {
        if ( remp === undefined || remp === null ) throw new Error(`La définition de "${search}" devrait définir la ligne ${lineIdx + 1}`)
        throw new Error(`La définition de "${search}" n'est pas conforme…`)
      }
      str = this.remplaceVariable(str, search, remp)
    })
    return strip(str)
  }

  remplaceVariable(str, v, remp){
    const reg = new RegExp(` ${reEscape(v)}(?<mark_hauteur>[,']+)?(?:\\*(?<nombre_fois>[0-9]+))? `, 'g')
    for ( let i = 0 ; i < 2 ; ++i ) {
      str = gsub(str, reg, g => {
        let nbFois = parseInt(g.nombre_fois ?? '0', 10) || 0
        if ( nbFois < 1 ) nbFois = 1
        const hauteur = `'${g.mark_hauteur ?? ''}`.replace(/(',|,')/g, '')
        return ` \\relative c${hauteur} { ${remp} } `.repeat(nbFois)
      })
    }
    return str
  }

  /* --- Code de la musique (BlockCode_mus_code_module) --- */

  traiteAsCodeMscore(line, idx){
    line = this.traiteDefinitionsIn(line, idx)
    line = this.replaceMultiVoices(line)
    line = this.traiteArpegeToChord(line)
    line = this.traiteSuspendRestsMerging(line)
    line = this.replaceRepetitionCode(line)
    line = this.traiteReprisesAvecAlternatives(line)
    line = this.traiteOrnementsWithAlterations(line)
    line = this.translateBarres(line)
    line = this.traiteTranspositions(line)
    line = this.traiteDiversRemplacements(line)
    return line
  }

  traiteDiversRemplacements(line){
    line = ` ${line} `
    ;[
      ['conArp', '\\set Staff.connectArpeggios = ##t'],
      ['arp', 'arpeggio'],
      ['mergeNotes', 'mergeDifferentlyHeadedOn \\mergeDifferentlyDottedOn'],
      ['subdiv', '\\set subdivideBeams = ##t'],
      ['subdivOFF', '\\set subdivideBeams = ##f'],
    ].forEach(([search, remp]) => {
      // (Ruby : remplacement '\<remp> ', où « \\ » devient « \ »)
      const repl = `\\${remp} `.replace(/\\\\/g, '\\')
      line = line.split(`\\${search} `).join(repl)
    })
    return line.slice(1, -1)
  }

  traiteArpegeToChord(line){
    if ( !line.includes('tieWait') ) return line
    return gsub(line, REG_ARP2CHORD, g => {
      let tie = g.tie, stem = g.stem
      if ( tie && !stem ) stem = tie == 'D' ? 'U' : 'D'
      tie = DOWN_OR_UP[tie] ; stem = DOWN_OR_UP[stem]
      return `\\set tieWaitForNote = ##t${tie ? ` \\tie${tie}` : ''}${stem ? ` \\stem${stem}` : ''}`
    })
  }

  traiteSuspendRestsMerging(line){
    if ( !/not_merge_rest/.test(line) ) return line
    return gsub(line, REG_SUSPEND_REST_MERGE, g => `\\set Merge_rests_engraver.suspendRestMerging = ##${g.not === undefined ? 'f' : 't'}`)
  }

  traiteTranspositions(line){
    return gsub(line, /\\trans ([a-gs]{1,3})/, (g, all, n) => {
      const instTune = n[0]
      let diffDegres = 2 - DEGRES.indexOf(instTune[0])
      diffDegres = ((7 - diffDegres) % 7 + 7) % 7
      let instTons = TABLE_DEMITONS_DIESES.indexOf(instTune)
      if ( instTons < 0 ) instTons = TABLE_DEMITONS_BEMOLS.indexOf(instTune)
      const counterNote = instTons < 0 ? undefined : NOTE_WITH_ALT_FROM_C[diffDegres][instTons]
      if ( !counterNote ) throw new Error(`Impossible de trouver la contrenote pour l’instrument tranpositeur ${instTune}.`)
      const pieceTune = rt(this.options.sym('key')) ? this.options.sym('key') : 'c'
      const transTune = transposedTune(instTune, pieceTune)
      return `\\key ${rubyToS(transTune)} \\transpose ${counterNote} c'`
    })
  }

  replaceMultiVoices(line){
    line = gsub(line, REG_3_VOIX, (g, all, n) => `<< { ${n[0]} } \\\\ { ${n[1]} } \\\\ { ${n[2]} } >>`)
    return gsub(line, REG_2_VOIX, (g, all, n) => `<< { ${n[0]} } \\\\ { ${n[1]} } >>`)
  }

  replaceRepetitionCode(line){
    line = gsub(line, REG_REPETITION_ASTERISK, g => {
      const fois = parseInt(g.fois, 10)
      const premiere = `${g.note ?? ''}${g.alter ?? ''}${g.octave ?? ''}${g.duration ?? ''}`
      const autres = `${g.note ?? ''}${g.alter ?? ''}`
      return [premiere, ...Array(Math.max(0, fois - 1)).fill(autres)].join(' ')
    })
    line = gsub(line, REG_REPETITIONS, g => {
      const segment = g.segment
      const iterations = parseInt(g.iterations, 10)
      const notesMaybe = splitWords(strip(segment))
      const firstNote = notesMaybe.shift() ?? ''
      let segments
      if ( REG_MARK_OCTAVE_NOT_ABS.test(firstNote) ) {
        const firstNoteN = gsub(firstNote, REG_MARK_OCTAVE_NOT_ABS, (gg, a, nn) => nn[0])
        const segmentN = `${firstNoteN} ${notesMaybe.join(' ')}`
        segments = [segment, ...Array(Math.max(0, iterations - 1)).fill(segmentN)]
      } else {
        segments = Array(Math.max(0, iterations)).fill(segment)
      }
      return segments.join(' ')
    })
    return line
  }

  traiteOrnementsWithAlterations(line){
    line = this.traiteOrnementsWithDblAlterations(line)
    return gsub(line, REG_ORNEMENTS_WITH_ALTE, g => {
      let alteSup = g.alte_sup
      if ( alteSup ) alteSup = `^\\markup { \\hspace #0.5 \\center-column { \\teeny ${ALTE_SIGN[alteSup]} } }`
      return `\\${g.ornement}${alteSup ?? ''}`
    })
  }

  traiteOrnementsWithDblAlterations(line){
    return gsub(line, REG_ORNEMENTS_WITH_DBLE_ALTE, g => {
      const position = g.position ?? '^'
      const alteInfRaw = g.alte_inf
      const hspaceSup = alteInfRaw == '#' ? '0.7' : '0.8'
      const hspaceInf = alteInfRaw == '#' ? '0.5' : '0.6'
      const baselineSkip = alteInfRaw == 'b' ? '2.4' : '2.1'
      const alteSup = ALTE_SIGN[g.alte_sup] ? ` \\teeny ${ALTE_SIGN[g.alte_sup]}` : ''
      const alteInf = ALTE_SIGN[alteInfRaw] ? ` \\teeny ${ALTE_SIGN[alteInfRaw]}` : ''
      const posup = position == '^'
      const ornementation = `${position}\\markup \\override #'(baseline-skip . ${baselineSkip}) \\halign #-${posup ? hspaceSup : hspaceInf} \\center-column {${alteSup} \\musicglyph "scripts.${g.ornement}"${alteInf} }`
      return `${g.note ?? ''}${g.alter ?? ''}${g.octave ?? ''}${ornementation}`
    })
  }

  traiteReprisesAvecAlternatives(line){
    while ( true ) {
      if ( !/\|1/.test(line) ) break
      const offsetEndReprise = indexOf(line, REG_FIN_REPETITION_WITH_ALT)
      if ( offsetEndReprise === null ) throw new Error(`La ligne ${line} est malformatée. Elle devrait contenir une fin de répétition avec alternative : ’:|<x>’.`)
      let offset = indexOf(line, REG_END_LAST_ALT, offsetEndReprise)
      // (Ruby : line[0...nil] → erreur si aucune fin)
      if ( offset === null ) throw new Error(`La ligne ${line} est malformatée.`)
      let seg = strip(line.slice(0, offset))
      let nextSeg = strip(line.slice(offset) ?? '')
      if ( nextSeg.startsWith('||') ) nextSeg = nextSeg.slice(2)
      offset = rindex(seg, '|:') ?? 0
      const previousSeg = offset > 0 ? seg.slice(0, offset) : ''
      seg = seg.slice(offset)
      const segs = seg.split(/(\:?\|)([0-9,]+)/)
      while ( segs.length && segs[segs.length - 1] === '' ) segs.pop()
      let notesRepeat = segs.shift()
      if ( notesRepeat.startsWith('|:') ) notesRepeat = notesRepeat.slice(2)
      const last = segs[segs.length - 1]
      if ( last !== undefined && re([REG_END_LAST_ALT, '$']).test(last) ) {
        const two = last.slice(-2)
        if ( ['|.', '|:'].includes(two) ) nextSeg = `${two} ${nextSeg}`
        segs[segs.length - 1] = last.slice(0, -2)
      }
      const triplets = []
      for ( let i = 0 ; i < segs.length ; i += 3 ) triplets.push(segs.slice(i, i + 3))
      const alternatives = triplets.map(t => `\\volta ${t[1]} { ${strip(t[2])} }`).join(' ')
      const segFormated = `\\repeat volta ${triplets.length} { ${notesRepeat} \\alternative { ${alternatives} } }`
      line = `${previousSeg} ${segFormated} ${nextSeg}`
    }
    return line
  }

  translateBarres(line){
    line = line.split(':|:').join('_DOUBLE_BARRES_REPRISE_')
    line = line.split('|:').join('\\bar ".|:"')
    line = line.split(':|').join('_BARRES_REPRISE_FIN_')
    line = line.split('|.').join('\\bar "|."')
    line = line.split('||').join('\\bar "||"')
    line = line.split('_DOUBLE_BARRES_REPRISE_').join('\\bar ":|.|:"')
    return line.split('_BARRES_REPRISE_FIN_').join('\\bar ":|."')
  }
}

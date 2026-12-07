/**
 * Langage Mus → LilyPond (portage JavaScript de l'application
 * ScoreImage, cf. main/mus/README.md). Aucune dépendance à Electron.
 *
 *    musToLilypond(code, {folder, affixe}) → [{image, ly}]
 *
 * +folder+ : dossier où chercher les fichiers inclus (INCLUDE) ;
 * +affixe+ : affixe des images sans nom (« <affixe>-score-001 »), sinon
 * « score-<horodatage> ».
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { RHash, strip, splitStr, rt } from './ruby.js'
import { BlockCode } from './blockcode.js'
import { Lilypond } from './lilypond.js'
import { MusError } from './errors.js'
import { addAnacrouse } from './anacrouse.js'
import { musAlterations } from './alterations.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const LIBMUS_FOLDER = path.join(HERE, 'libmus')
const CHIFFRAGE_PATH = path.join(HERE, 'ly_modules', 'chiffrage.ly')
const INCLUDE_CODE = /^INCLUDE(?<include_path>.+)$/gm

// Fichier à inclure (INCLUDE) : tel quel, relatif au dossier, puis dans
// la bibliothèque libmus ; avec ou sans « .mus »
function firstCandidateFor(rel, folder){
  const withMus = rel.endsWith('.mus') ? null : `${rel}.mus`
  const candidates = [rel]
  withMus && candidates.push(withMus)
  if ( folder ) {
    const inFolder = path.resolve(folder, rel)
    candidates.push(inFolder)
    withMus && candidates.push(`${inFolder}.mus`)
  }
  candidates.push(path.join(LIBMUS_FOLDER, rel))
  withMus && candidates.push(path.join(LIBMUS_FOLDER, withMus))
  return candidates.find(p => path.isAbsolute(p) && fs.existsSync(p) && fs.statSync(p).isFile()) || null
}

// Code initial, inclusions faites
function iniCode(expression, folder){
  return strip(expression.replace(INCLUDE_CODE, (all, p) => {
    const ini = strip(p)
    const found = firstCandidateFor(ini, folder)
    if ( !found ) throw new MusError(`Le fichier à inclure (INCLUDE ${ini}) est introuvable dans aucun endroit.`)
    return fs.readFileSync(found, 'utf8')
  }).replace(/\r?\n/g, '\n'))
}

/**
 * Découpe du code en blocs (paragraphes) : options, définitions, images
 * @return la liste des blocs d'image (BlockCode)
 */
export function parse(expression, {folder} = {}){
  let code = iniCode(expression, folder)
  code = code.replace(/^#(.*)$/gm, '')
  // Altérations « - » et « + » (Table d'analyse, #423)
  code = musAlterations(code)
  if ( code.includes('fn_') && /fn_[a-zA-Z0-9_]+\(/.test(code) ) {
    throw new MusError('Les fonctions « fn_… » (modules Ruby de ScoreImage) ne sont pas prises en charge.')
  }
  code = code.replace(/^\-\>/gm, '\n->')
  code = code.replace(/^([ \u00A0\t])+$/gm, '')
  code = strip(code.replace(/\n\n\n+/g, '\n\n'))
  code = code.split('’').join('\'')

  let options = new RHash([[':definitions_globales', new Map()], [':definitions_locales', new Map()]])
  let allBlocks = []
  for ( const paragraphe of splitStr(code, '\n\n') ) {
    const block = new BlockCode(paragraphe, options)
    block.parse()
    options = block.options
    ;['mesure', 'proximity'].forEach(k => options.delete(':' + k))
    if ( block.start ) allBlocks = []
    if ( block.stop ) break
    if ( block.isDefinition ) {
      options.sym(block.isGlobal ? 'definitions_globales' : 'definitions_locales').set(block.definitionName, block)
    } else if ( block.onlyOptions ) {
      // (options déjà enregistrées)
    } else if ( isContinuation(block, allBlocks[allBlocks.length - 1]) ) {
      // Bloc de notes seules après un bloc sans nom (ligne vide entre
      // les deux) : même image, passage à la ligne forcé (#425)
      const prev = allBlocks[allBlocks.length - 1]
      prev.linesCode = prev.linesCode.map((l, i) => `${l} \\break ${block.linesCode[i]}`)
    } else {
      allBlocks.push(block)
    }
  }
  return allBlocks
}

/**
 * Table d'analyse (#425, décision de Phil) : plusieurs images seulement
 * avec plusieurs noms d'image (->). +block+ (notes seules : ni nom
 * d'image, ni option, ni commande) après le bloc d'image +prev+, au même
 * nombre de portées → il le continue (même image, passage à la ligne)
 */
function isContinuation(block, prev){
  if ( !prev || rt(block.imageName) ) return false
  if ( block.linesCode.length != prev.linesCode.length ) return false
  return splitStr(block.rawCode, '\n').every(l => { l = strip(l) ; return l && !l.startsWith('--') && !l.startsWith('->') && !/^[A-Z]{3,}\b/.test(l) })
}

// Options de numérotation des mesures (#426)
const MEASURE_OPTIONS = ['mesures', 'mesure', 'first_measure', 'number_per', 'number_per_5', 'measure_number_under_staff']

// Système de portées d'un bloc (cf. Output#systeme)
function systemOf(block){
  const o = block.options
  if ( rt(o.str('piano')) ) return 'piano'
  if ( rt(o.str('quatuor')) ) return 'quatuor'
  if ( rt(o.str('staves')) ) return parseInt(String(o.str('staves')), 10) || 0
  if ( rt(o.str('staves_names')) ) return splitStr(String(o.str('staves_names')), ',').length
  if ( rt(o.str('staves_keys')) ) return splitStr(String(o.str('staves_keys')), ',').length
  return 'solo'
}

/**
 * Code Mus → code LilyPond de chaque image : [{image, ly, options}]
 */
// +scoreImage+ : sans les valeurs par défaut propres à Table d'analyse
// (tests de référence)
export function musToLilypond(expression, {folder, affixe, scoreImage = false} = {}){
  const blocks = parse(expression, {folder})
  const lily = new Lilypond({chiffragePath: CHIFFRAGE_PATH})
  let index = 0
  const stamp = Math.round(Date.now() / 1000)
  return blocks.map(block => {
    lily.reset()
    // Table d'analyse (#426) : numéros de mesure seulement sur demande
    // (--mesures, --mesure N, --first_measure, --number_per…)
    if ( !scoreImage && !MEASURE_OPTIONS.some(k => [block.options.sym(k), block.options.str(k)].some(v => v !== undefined && v !== null)) ) {
      block.options.setStr('mesures', false).setSym('mesures', false)
    }
    let codes = block.linesCode.map(line => lily.translate(line, block.options))
    const options = block.options.dup().setSym('system', systemOf(block))
    // Anacrouse marquée par la première barre (Table d'analyse seulement)
    const system = systemOf(block)
    codes = addAnacrouse(codes, {time: lily.opt('time'), solo: system === 'solo' || system === 1})
    let ly = lily.compose(codes, options)
    // Passage à la ligne forcé (\break) : lignes à leur largeur
    // naturelle, jamais étirées sur la largeur de la page (#422)
    ;/\\break\b/.test(codes.join(' ')) && (ly = ly.replace(/\\paper\s*\{/, m => `${m}\n  ragged-right = ##t`))
    // (sans nom : jamais deux images du même nom)
    const image = block.imageName || (affixe ? `${affixe}-score-${String(++index).padStart(3, '0')}` : (blocks.length > 1 ? `score-${stamp}-${++index}` : `score-${stamp}`))
    return {image, ly, keep: rt(block.options.str('keep')), onlyNew: rt(block.options.str('only_new'))}
  })
}

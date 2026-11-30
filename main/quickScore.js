/**
 * Partition rapide (boite à outils, #328) : code Mus → code LilyPond
 * (main/mus, portage de ScoreImage) → image SVG rognée par LilyPond
 * (-dcrop), dans le dossier « images » de l'analyse.
 *
 * Seule dépendance externe : LilyPond, cherché à l'endroit enregistré
 * (préférence d'application lilypond_command), dans le PATH puis aux
 * endroits d'installation habituels (macOS, Windows, Linux).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { AppPrefs } from './AppPrefs.js'
import { musToLilypond } from './mus/index.js'

const EXE = process.platform == 'win32' ? 'lilypond.exe' : 'lilypond'

// Endroits d'installation habituels de LilyPond
function usualPlaces(){
  const home = os.homedir()
  switch(process.platform){
    case 'darwin': return [
        '/opt/homebrew/bin/lilypond', '/usr/local/bin/lilypond', '/opt/local/bin/lilypond'
      , '/Applications/LilyPond.app/Contents/Resources/bin/lilypond'
      , path.join(home, 'Applications', 'LilyPond.app', 'Contents', 'Resources', 'bin', 'lilypond')
    ]
    case 'win32': {
      const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env['LOCALAPPDATA'], 'C:\\'].filter(Boolean)
      const places = []
      roots.forEach(root => {
        places.push(path.join(root, 'LilyPond', 'bin', EXE), path.join(root, 'LilyPond', 'usr', 'bin', EXE))
        // Archive décompressée : lilypond-2.24.x\bin\lilypond.exe
        try {
          fs.readdirSync(root).filter(n => /^lilypond/i.test(n)).forEach(n => places.push(path.join(root, n, 'bin', EXE)))
        } catch(err) {}
      })
      return places
    }
    default: return ['/usr/bin/lilypond', '/usr/local/bin/lilypond', path.join(home, 'bin', 'lilypond')]
  }
}

const isFile = p => { try { return fs.statSync(p).isFile() } catch(err) { return false } }

/**
 * Chemin de LilyPond, ou null s'il est introuvable
 */
let missingForTests = false
export function setLilypondMissingForTests(on){ missingForTests = on }

export function findLilypond(){
  if ( missingForTests ) return null
  const pref = AppPrefs.get('lilypond_command')
  if ( pref && isFile(pref) ) return pref
  const fromPath = String(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(d => path.join(d, EXE))
  return [...fromPath, ...usualPlaces()].find(isFile) || null
}

function run(cmd, args, cwd){
  return new Promise(resolve => {
    execFile(cmd, args, {cwd, timeout: 120000, windowsHide: true}, (err, stdout, stderr) => {
      resolve({err, output: String(stdout || '') + String(stderr || '')})
    })
  })
}

// Nom d'image utilisable comme nom de fichier
const safeName = n => String(n).replace(/[\/\\:*?"<>|]/g, '-').trim() || 'score'

/**
 * Images de la partition rapide pour le code Mus +code+, dans le dossier
 * images de l'analyse +analyse+
 * @return {ok: true, images: [noms]} ou {ok: false, error, lilypond_missing?}
 */
export async function buildQuickScore(analyse, code, {keepName} = {}){
  const lilypond = findLilypond()
  if ( !lilypond ) return {ok: false, lilypond_missing: true}
  let scores
  try {
    scores = musToLilypond(code, {folder: analyse.path})
  } catch(err) {
    return {ok: false, error: err.message}
  }
  if ( !scores.length ) return {ok: false, error: 'no_score'}
  // Code d'une image reconstruite (#330) : même nom (seule image, ou
  // aucune de ce nom : la première)
  if ( keepName && (scores.length == 1 || !scores.some(s => safeName(s.image) == keepName)) ) scores[0].image = keepName
  fs.mkdirSync(analyse.imagesFolder, {recursive: true})
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tba-mus-'))
  const images = [], sizes = []
  try {
    for ( const score of scores ) {
      const name = safeName(score.image)
      const final = path.join(analyse.imagesFolder, `${name}.svg`)
      if ( score.onlyNew && fs.existsSync(final) ) { images.push(`${name}.svg`) ; sizes.push(svgSizeMm(final)) ; continue }
      const ly = path.join(work, `${name}.ly`)
      fs.writeFileSync(ly, score.ly)
      const {output} = await run(lilypond, ['--loglevel=ERROR', '-dbackend=svg', '-dno-point-and-click', '-dcrop', '-o', name, `${name}.ly`], work)
      const cropped = path.join(work, `${name}.cropped.svg`)
      // Erreur de LilyPond, même avec une image (note inconnue ignorée…)
      if ( !fs.existsSync(cropped) || /\berror:/.test(output) ) return {ok: false, error: output.trim() || 'lilypond'}
      fs.copyFileSync(cropped, final)
      score.keep && fs.copyFileSync(ly, path.join(analyse.imagesFolder, `${name}.ly`))
      images.push(`${name}.svg`)
      sizes.push(svgSizeMm(final))
    }
  } finally {
    fs.rmSync(work, {recursive: true, force: true})
  }
  return {ok: true, images, sizes}
}

// Taille (mm) d'une image SVG produite par LilyPond : {width, height}
function svgSizeMm(file){
  const head = fs.readFileSync(file, 'utf8').slice(0, 600)
  const mm = attr => { const m = head.match(new RegExp(`${attr}="([0-9.]+)mm"`)) ; return m ? parseFloat(m[1]) : null }
  return {width: mm('width'), height: mm('height')}
}

/**
 * Aperçu de la partition rapide (#333) : images SVG du code Mus +code+,
 * produites dans un dossier temporaire (rien dans le dossier de
 * l'analyse +analyse+, qui sert seulement aux INCLUDE)
 * @return {ok: true, svgs: [code SVG]} ou {ok: false, error?, lilypond_missing?}
 */
export async function previewQuickScore(analyse, code){
  const lilypond = findLilypond()
  if ( !lilypond ) return {ok: false, lilypond_missing: true}
  let scores
  try {
    scores = musToLilypond(code, {folder: analyse ? analyse.path : os.tmpdir()})
  } catch(err) {
    return {ok: false, error: err.message}
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tba-mus-preview-'))
  const svgs = []
  try {
    for ( const [i, score] of scores.entries() ) {
      const name = `apercu-${i}`
      fs.writeFileSync(path.join(work, `${name}.ly`), score.ly)
      const {output} = await run(lilypond, ['--loglevel=ERROR', '-dbackend=svg', '-dno-point-and-click', '-dcrop', '-o', name, `${name}.ly`], work)
      const cropped = path.join(work, `${name}.cropped.svg`)
      // Erreur de LilyPond, même avec une image (note inconnue ignorée…)
      if ( !fs.existsSync(cropped) || /\berror:/.test(output) ) return {ok: false, error: output.trim() || 'lilypond'}
      svgs.push(fs.readFileSync(cropped, 'utf8'))
    }
  } finally {
    fs.rmSync(work, {recursive: true, force: true})
  }
  return {ok: true, svgs}
}

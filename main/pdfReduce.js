/**
 * Réduction de la taille du PDF exporté (#367) : Ghostscript, s'il est
 * présent sur l'ordinateur, recompresse les images (partition) à 200 ppi,
 * JPEG qualité 75. Sans Ghostscript : rien.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'

const EXES = process.platform == 'win32' ? ['gswin64c.exe', 'gswin32c.exe'] : ['gs']
const RESOLUTION = 200
const JPEG_QUALITY = 75

// Endroits d'installation habituels de Ghostscript
function usualPlaces(){
  switch(process.platform){
    case 'darwin': return ['/opt/homebrew/bin/gs', '/usr/local/bin/gs', '/opt/local/bin/gs']
    case 'win32': {
      const places = []
      ;[process.env['ProgramFiles'], process.env['ProgramFiles(x86)']].filter(Boolean).forEach(root => {
        const gsRoot = path.join(root, 'gs')
        try {
          fs.readdirSync(gsRoot).sort().reverse().forEach(v => EXES.forEach(exe => places.push(path.join(gsRoot, v, 'bin', exe))))
        } catch(err) {}
      })
      return places
    }
    default: return ['/usr/bin/gs', '/usr/local/bin/gs']
  }
}

const isFile = p => { try { return fs.statSync(p).isFile() } catch(err) { return false } }

let missingForTests = false
export function setGhostscriptMissingForTests(on){ missingForTests = on }

/**
 * Chemin de Ghostscript, ou null s'il est introuvable
 */
export function findGhostscript(){
  if ( missingForTests ) return null
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean)
  const fromPath = dirs.flatMap(d => EXES.map(exe => path.join(d, exe)))
  return [...fromPath, ...usualPlaces()].find(isFile) || null
}

/**
 * Réduit le PDF +pdfPath+ (remplacé par sa version réduite, seulement si
 * elle est plus petite)
 * @return true si le PDF a été réduit
 */
export async function reducePdf(pdfPath){
  const gs = findGhostscript()
  if ( !gs ) return false
  const tmp = path.join(os.tmpdir(), `score-analyse-reduce-${process.pid}-${Date.now()}.pdf`)
  const images = kind => [
      `-dDownsample${kind}Images=true`
    , `-d${kind}ImageDownsampleType=/Bicubic`
    , `-d${kind}ImageResolution=${RESOLUTION}`
    , `-d${kind}ImageDownsampleThreshold=1.0`
    , `-dAutoFilter${kind}Images=false`
    , `-d${kind}ImageFilter=/DCTEncode`
  ]
  const args = [
      '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-sDEVICE=pdfwrite'
    // Images en RVB : profil ICC gardé, Aperçu (macOS) n'affiche plus
    // les images recompressées (export vide)
    , '-sColorConversionStrategy=RGB'
    , ...images('Color'), ...images('Gray')
    , `-dJPEGQ=${JPEG_QUALITY}`
    , `-sOutputFile=${tmp}`, pdfPath
  ]
  try {
    const err = await new Promise(resolve => execFile(gs, args, {timeout: 600000, windowsHide: true}, e => resolve(e)))
    if ( err || !isFile(tmp) ) return false
    if ( fs.statSync(tmp).size >= fs.statSync(pdfPath).size ) return false
    fs.copyFileSync(tmp, pdfPath)
    return true
  } finally {
    fs.rmSync(tmp, {force: true})
  }
}

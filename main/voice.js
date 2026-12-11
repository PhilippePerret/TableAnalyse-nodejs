/**
 * Commande vocale (cf. .claude/commande_vocale.md) : modèle de
 * reconnaissance (Vosk, français, ~40 Mo) JAMAIS dans l'installateur,
 * téléchargé à la première activation dans le dossier des données de
 * l'application, puis converti en .tar.gz (format lu par vosk-browser).
 *
 * Aucune dépendance : lecture du zip et écriture du tar en JavaScript
 * (zlib de Node), portable (macOS, Windows, Linux).
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'

// Modèle déposé sur le CloudFlare R2 de Phil (bucket analyse-musicale,
// table-analyse/ ; copie de https://alphacephei.com/vosk/models/), jamais
// dépendant d'un hébergement extérieur. Empreinte vérifiée.
export const MODEL_URL    = 'https://pub-232cc64dc0ba45a99cac609a6da2369e.r2.dev/table-analyse/vosk-model-small-fr-0.22.zip'
export const MODEL_SHA256 = 'cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad'
export const MODEL_FILE = 'vosk-fr.tar.gz'

export const modelPath = folder => path.join(folder, 'voice', MODEL_FILE)
export const hasModel  = folder => fs.existsSync(modelPath(folder))

/**
 * Entrées d'un zip +buf+ (répertoire central) : [{name, data}] (dossiers
 * exclus). Méthodes : 0 (stockée), 8 (deflate).
 */
export function unzipEntries(buf){
  // Fin du répertoire central (EOCD), cherchée depuis la fin
  let eocd = -1
  for ( let i = buf.length - 22 ; i >= Math.max(0, buf.length - 65557) ; --i ) {
    if ( buf.readUInt32LE(i) == 0x06054b50 ) { eocd = i ; break }
  }
  if ( eocd < 0 ) throw new Error('zip : répertoire central introuvable')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const entries = []
  for ( let n = 0 ; n < count ; ++n ) {
    if ( buf.readUInt32LE(p) != 0x02014b50 ) throw new Error('zip : entrée invalide')
    const method = buf.readUInt16LE(p + 10)
    const csize  = buf.readUInt32LE(p + 20)
    const nlen   = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32)
    const local  = buf.readUInt32LE(p + 42)
    const name   = buf.toString('utf8', p + 46, p + 46 + nlen)
    p += 46 + nlen + xlen + clen
    if ( name.endsWith('/') ) continue
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(start, start + csize)
    if ( method == 0 ) entries.push({name, data: raw})
    else if ( method == 8 ) entries.push({name, data: zlib.inflateRawSync(raw)})
    else throw new Error(`zip : méthode ${method} non prise en charge`)
  }
  return entries
}

// En-tête tar (ustar) d'un fichier (+type+ '0') ou d'un dossier ('5')
// +name+ de +size+ octets
function tarHeader(name, size, type = '0'){
  const h = Buffer.alloc(512)
  let prefix = ''
  if ( Buffer.byteLength(name) > 100 ) {
    const cut = name.lastIndexOf('/', 154)
    prefix = name.slice(0, cut) ; name = name.slice(cut + 1)
  }
  h.write(name, 0, 100, 'utf8')
  h.write(type == '5' ? '0000755\0' : '0000644\0', 100) ; h.write('0000000\0', 108) ; h.write('0000000\0', 116)
  h.write(size.toString(8).padStart(11, '0') + '\0', 124)
  h.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0', 136)
  h.write('        ', 148) ; h.write(type, 156)
  h.write('ustar\0', 257) ; h.write('00', 263)
  h.write(prefix, 345, 155, 'utf8')
  let sum = 0
  for ( const b of h ) sum += b
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
  return h
}

/**
 * Entrées [{name, data}] → archive .tar.gz (Buffer). Chaque dossier a
 * son entrée, avant ses fichiers (vosk-browser ne crée pas les dossiers)
 */
export function tarGz(entries){
  const parts = [], dirs = new Set()
  for ( const {name, data} of entries ) {
    const segs = name.split('/').slice(0, -1)
    segs.forEach((s, i) => {
      const d = segs.slice(0, i + 1).join('/') + '/'
      if ( dirs.has(d) ) return
      dirs.add(d) ; parts.push(tarHeader(d, 0, '5'))
    })
    parts.push(tarHeader(name, data.length), data)
    const pad = (512 - data.length % 512) % 512
    pad && parts.push(Buffer.alloc(pad))
  }
  parts.push(Buffer.alloc(1024))
  return zlib.gzipSync(Buffer.concat(parts))
}

/**
 * Modèle présent dans +folder+ (données de l'application), sinon
 * téléchargé (+fetchFn+ : fetch d'Electron ou de Node) et converti.
 * +onProgress+ ({received, total}) pendant le téléchargement.
 * @return chemin du modèle .tar.gz
 */
export async function ensureModel(folder, {fetchFn = fetch, url = MODEL_URL, sha256 = MODEL_SHA256, onProgress} = {}){
  const dest = modelPath(folder)
  if ( fs.existsSync(dest) ) return dest
  fs.mkdirSync(path.dirname(dest), {recursive: true})
  const res = await fetchFn(url)
  if ( !res.ok ) throw new Error(`téléchargement du modèle : ${res.status}`)
  const total = Number(res.headers.get('content-length')) || 0
  const chunks = [] ; let received = 0
  const reader = res.body.getReader()
  for ( ;; ) {
    const {done, value} = await reader.read()
    if ( done ) break
    chunks.push(Buffer.from(value)) ; received += value.length
    onProgress && onProgress({received, total})
  }
  const zip = Buffer.concat(chunks)
  if ( sha256 && crypto.createHash('sha256').update(zip).digest('hex') != sha256 ) {
    throw new Error('modèle téléchargé altéré (empreinte différente)')
  }
  const archive = tarGz(unzipEntries(zip))
  // (écrit d'un coup : jamais de modèle à moitié écrit)
  const tmp = dest + '.part'
  fs.writeFileSync(tmp, archive)
  fs.renameSync(tmp, dest)
  return dest
}

/**
 * Petits équivalents des comportements Ruby dont dépend la traduction
 * du langage Mus (portage de ScoreImage, cf. main/mus/README.md).
 */

// Valeur « vraie » au sens de Ruby (seuls nil et false sont faux)
export const rt = v => v !== undefined && v !== null && v !== false

// String#strip (espaces ASCII et caractère nul seulement)
export const strip = s => String(s).replace(/^[ \t\n\v\f\r\0]+|[ \t\n\v\f\r\0]+$/g, '')

// String#split(' ') : découpe sur les blancs, sans éléments vides
export const splitWords = s => {
  const t = String(s).replace(/^[ \t\n\v\f\r\0]+/, '')
  return t === '' ? [] : t.split(/[ \t\n\v\f\r\0]+/).filter((w, i, a) => !(i == a.length - 1 && w === ''))
}

// String#split(sep) avec une chaîne : éléments vides finaux retirés
export const splitStr = (s, sep) => {
  const a = String(s).split(sep)
  while ( a.length && a[a.length - 1] === '' ) a.pop()
  return a
}

// Regexp.escape
export const reEscape = s => String(s).replace(/[.*+?^${}()|[\]\\\-]/g, '\\$&').replace(/ /g, '\\ ')

// Expression régulière composée de morceaux (chaînes ou RegExp)
export const re = (parts, flags = '') => new RegExp(parts.map(p => p instanceof RegExp ? `(?:${p.source})` : p).join(''), flags)

// gsub : remplace toutes les occurrences, le bloc recevant les groupes
// nommés (g) et la correspondance entière
export function gsub(str, regex, fn){
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g'
  const r = new RegExp(regex.source, flags)
  return String(str).replace(r, (...args) => {
    const last = args[args.length - 1]
    const groups = typeof last == 'object' && last !== null ? last : {}
    const nums = args.slice(1, typeof last == 'object' && last !== null ? -3 : -2)
    return typeof fn == 'function' ? fn(groups, args[0], nums) : fn
  })
}

// String#index(regex, depuis) (null si absent)
export function indexOf(str, regex, from = 0){
  const r = new RegExp(regex.source, regex.flags.replace('g', '') + 'g')
  r.lastIndex = from
  const m = r.exec(str)
  return m ? m.index : null
}

// String#rindex(chaîne)
export const rindex = (str, sub) => { const i = str.lastIndexOf(sub) ; return i < 0 ? null : i }

// String#nil_if_empty (ScoreImage)
export const nilIfEmpty = s => (s === undefined || s === null || strip(s) === '') ? null : s

/**
 * Table d'options à la manière d'un Hash Ruby, qui distingue les clés
 * chaîne ('piano') des clés symbole (':piano'), dans l'ordre d'insertion
 */
export class RHash {
  constructor(entries){ this.m = new Map(entries || []) }
  get(k){ return this.m.get(k) }
  set(k, v){ this.m.set(k, v) ; return this }
  has(k){ return this.m.has(k) }
  delete(k){ this.m.delete(k) }
  dup(){ return new RHash(this.m) }
  // options[:x] et options['x']
  sym(name){ return this.m.get(':' + name) }
  str(name){ return this.m.get(name) }
  setSym(name, v){ this.m.set(':' + name, v) ; return this }
  setStr(name, v){ this.m.set(name, v) ; return this }
  merge(other){ const h = this.dup() ; other.m.forEach((v, k) => h.m.set(k, v)) ; return h }
  // Hash#to_sym de ScoreImage : chaque clé en symbole et en chaîne
  toSym(){
    const h = new RHash()
    this.m.forEach((v, k) => {
      const name = k.startsWith(':') ? k.slice(1) : k
      h.m.set(':' + name, v)
      h.m.set(name, v)
    })
    return h
  }
}

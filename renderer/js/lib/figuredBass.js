/**
 * Harmonies en BASSE CHIFFRÉE (système des harmonies « figured », cf.
 * préférence harmony_system) : lecture du texte saisi et code HTML de
 * son affichage.
 *
 *  - chiffres collés, sans séparateur : « 46 », « 56 », « 9 » ; un « 1 »
 *    se lit toujours avec le chiffre qui suit (« 11 », « 13 ») ;
 *  - ordre de saisie indifférent : chiffres superposés, le plus grand en
 *    haut (« 65 » = « 56 ») ;
 *  - « / » après un chiffre : chiffre barré (« 5/ ») ;
 *  - « + » : sensible, avant (« +6 », « +4 ») ou après le chiffre (« 7+ ») ;
 *    seul : tierce sensible ;
 *  - altérations « # » (dièse), « b » (bémol), « c » (bécarre, « b carré »)
 *    AVANT le chiffre (« #6 ») ; seules : tierce altérée ;
 *  - espace : succession (retards « 4 3 », « 9 8 »).
 *
 * Le texte enregistré n'est jamais transformé.
 */

// Signes des altérations dans la police PhilNote (« + » = dièse, « - » =
// bémol, « = » = bécarre)
const ACC_GLYPH = {'#': '+', 'b': '-', 'c': '='}
const ACCIDENTALS = Object.keys(ACC_GLYPH)

/**
 * Lecture d'une colonne (un accord, sans espace) : liste de chiffres
 * {num, acc, barred, plus, alone} dans l'ordre d'affichage (le plus grand
 * en haut) ; +alone+ : altération ou sensible seule (tierce)
 */
export function parseColumn(str){
  const figs = []
  let acc = null, plus = false
  const flushAlone = () => {
    if ( acc || plus ) figs.push({num: 3, acc, plus, barred: false, alone: true})
    acc = null ; plus = false
  }
  for ( let i = 0 ; i < str.length ; ++i ) {
    const c = str[i]
    if ( /[0-9]/.test(c) ) {
      let n = c
      // (« 1 » : toujours avec le chiffre suivant)
      if ( c == '1' && /[0-9]/.test(str[i + 1] || '') ) n += str[++i]
      figs.push({num: Number(n), text: n, acc, plus, barred: false, alone: false})
      acc = null ; plus = false
    } else if ( ACCIDENTALS.includes(c) ) {
      // (altération précédente sans chiffre : seule)
      acc && figs.push({num: 3, acc, plus: false, barred: false, alone: true})
      acc = c
    } else if ( c == '+' ) {
      // Avant un chiffre (éventuellement altéré) : sur ce chiffre ; sinon
      // sur le chiffre précédent ; sinon seul (tierce)
      const nextDigit = /[0-9]/.test(str[i + 1] || '') || (ACCIDENTALS.includes(str[i + 1]) && /[0-9]/.test(str[i + 2] || ''))
      const last = figs[figs.length - 1]
      if ( nextDigit ) { plus = true }
      else if ( last && !last.plus && !acc ) { last.plusAfter = true }
      else { flushAlone() ; plus = true ; flushAlone() }
    } else if ( c == '/' ) {
      const last = figs[figs.length - 1]
      last && (last.barred = true)
    } else {
      figs.push({num: -1, text: c, other: true})
    }
  }
  flushAlone()
  // « +4b32 » (9e mineure de dominante, 3e renversement, #529) : la tierce
  // altérée entre la quarte et la seconde, dessinée par son altération
  // seule
  if ( figs.some(f => f.num == 4 && !f.alone) && figs.some(f => f.num == 2 && !f.alone) ) {
    figs.forEach(f => { f.num == 3 && f.acc && !f.alone && !f.barred && (f.alone = true) })
  }
  // Chiffre suivi du chiffre supérieur sensible (« 5+6 », « 5+64 »,
  // « 3+4 », « 3+42 », #529) : ordre de la saisie gardé ; sinon le plus
  // grand en haut (chiffres inconnus : en bas, dans l'ordre)
  const keepOrder = [...str.matchAll(/([0-9])\+[#bc]?([0-9])/g)].some(m => Number(m[2]) == Number(m[1]) + 1)
  if ( keepOrder ) return figs.map((f, i) => ({...f, i}))
  return figs.map((f, i) => ({...f, i})).sort((a, b) => (b.num - a.num) || (a.i - b.i))
}

// Colonnes (successions séparées par des espaces)
export function parseFigured(str){
  return String(str || '').trim().split(/\s+/).filter(Boolean).map(parseColumn)
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

// Chiffres un à un (tailles et hauteurs harmonisées, cf. AMark.css)
const digitsHtml = text => [...String(text)].map(c => /[0-9]/.test(c) ? `<span class="fb-d fb-d-${c}">${c}</span>` : esc(c)).join('')

// Code HTML d'un chiffre
function figureHtml(f){
  if ( f.other ) return `<span class="fb-fig">${esc(f.text)}</span>`
  const signs = []
  f.acc && signs.push(`<span class="fb-acc fb-acc-${f.acc}">${ACC_GLYPH[f.acc]}</span>`)
  f.plus && signs.push('<span class="fb-plus">+</span>')
  // (« + » après le chiffre : sensible, sous le chiffre, « 7+ »)
  const below = f.plusAfter ? '<span class="fb-fig fb-plus-below"><span class="fb-plus">+</span></span>' : ''
  // Altération ou sensible seule (tierce)
  if ( f.alone ) return `<span class="fb-fig">${signs.join('')}</span>${below}`
  // Signes devant le chiffre : en marge à gauche, le chiffre restant sur
  // l'axe des autres chiffres de la colonne
  const pre = signs.length ? `<span class="fb-pre">${signs.join('')}</span>` : ''
  const cls = `fb-num fb-num-${f.text}` + (f.barred ? ` fb-barred fb-barred-${f.text}` : '')
  const bar = f.barred ? '<span class="fb-bar"></span>' : ''
  return `<span class="fb-fig"><span class="${cls}">${pre}${digitsHtml(f.text)}${bar}</span></span>${below}`
}

/**
 * Code HTML du chiffrage +str+ : une colonne par accord (succession),
 * chiffres superposés
 */
export function figuredHtml(str){
  const cols = parseFigured(str)
  if ( !cols.length ) return ''
  const offsets = columnOffsets(cols)
  return `<span class="fb">${cols.map((col, k) => `<span class="fb-col">${BLANK_ROW.repeat(offsets[k])}${col.map(figureHtml).join('')}</span>`).join('')}</span>`
}

// Ligne vide (même hauteur qu'une ligne de chiffre)
const BLANK_ROW = '<span class="fb-fig fb-blank" aria-hidden="true"><span class="fb-num"><span class="fb-d fb-d-5">5</span></span></span>'

/**
 * Lignes de départ des colonnes : une colonne plus courte que la
 * précédente place son chiffre sur la ligne de celui qu'il résout
 * (« 64 3 » : le 3 sous le 4, sur la ligne du 4) ; sinon en haut
 */
export function columnOffsets(cols){
  const offsets = [0]
  for ( let k = 1 ; k < cols.length ; ++k ) {
    const prev = cols[k - 1], col = cols[k]
    let off = offsets[k - 1]
    if ( col.length < prev.length ) {
      const row = (f, diff) => prev.findIndex(p => !p.other && !f.other && p.num - f.num == diff)
      let found = null
      for ( const diff of [1, 0, -1] ) {
        for ( let i = 0 ; i < col.length && !found ; ++i ) {
          const r = row(col[i], diff)
          r >= 0 && (found = {i, r})
        }
        if ( found ) break
      }
      found && (off += Math.max(0, found.r - found.i))
    }
    offsets.push(off)
  }
  return offsets
}

/**
 * Valeurs proposées par défaut (suggestions) en basse chiffrée, séparées
 * par des virgules (l'espace sépare les chiffrages d'une succession,
 * « 4 3 ») : accord de trois sons et ses renversements, septième de
 * dominante et ses renversements, autres septièmes, neuvième, retards
 */
export const FIGURED_VALUES = '5, 6, 46, 7+, 5/6, +6, +4, 7, 56, 34, 2, 9, 4 3, 9 8'

// Liste des harmonies proposées (préférence harmony_values) : séparées par
// des virgules en basse chiffrée, par des espaces sinon
export function splitHarmonyValues(str, system){
  return String(str || '').split(system == 'figured' ? /\s*,\s*/ : /\s+/).map(v => v.trim()).filter(Boolean)
}

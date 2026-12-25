// Langage Mus → LilyPond (main/mus, portage de ScoreImage, #328).
// Référence : le code LilyPond produit par ScoreImage (Ruby 2.7.3) pour
// chacun de ses fichiers de test (tests/fixtures/mus/_references_ly.json,
// cf. main/mus/README.md) ; le portage doit produire exactement le même.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { musToLilypond } from '../../main/mus/index.js'

const DIR = path.join(import.meta.dirname, '..', 'fixtures', 'mus')
const REF = JSON.parse(fs.readFileSync(path.join(DIR, '_references_ly.json'), 'utf8'))
// Fichiers de ScoreImage récrits avec les altérations de Table d'analyse
// (« - », « + », #423), dans une copie
import { fromOldAlterations } from '../../main/mus/alterations.js'
const TBA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-tba-'))
fs.cpSync(DIR, TBA_DIR, {recursive: true})
;(function convert(d){
  for ( const n of fs.readdirSync(d) ) {
    const p = path.join(d, n)
    if ( fs.statSync(p).isDirectory() ) convert(p)
    else if ( n.endsWith('.mus') ) fs.writeFileSync(p, fromOldAlterations(fs.readFileSync(p, 'utf8')))
  }
})(TBA_DIR)
process.on('exit', () => fs.rmSync(TBA_DIR, {recursive: true, force: true}))
// Non repris : fonctions « fn_… » (modules Ruby écrits par l'utilisateur)
const NOT_PORTED = ['fonctions/simple_avec_arguments/main.mus']
// Différences voulues avec ScoreImage (testées plus bas) : lignes vides
// sans nouveau nom d'image = même image (#425)
// ; articulations et doigtés par « ^ » et « _ » seulement, « - » collé
// à la note = bémol (#423)
const TBA_DIFFERENT = ['nom_image/sans/main.mus', 'doigt/doigte_simple/main.mus', 'doigt/no_fingers/main.mus', 'doigt/substitution_doigt/main.mus', 'staff/taille/big/main.mus', 'staff/taille/normal/main.mus', 'staff/taille/small/main.mus']
const run = rel => {
  const p = path.join(TBA_DIR, rel)
  return musToLilypond(fs.readFileSync(p, 'utf8'), {folder: path.dirname(p), affixe: 'main', scoreImage: true})
}

test('les 192 fichiers de test de ScoreImage sont présents', () => {
  assert.equal(Object.keys(REF).length, 192)
  Object.keys(REF).forEach(rel => assert.ok(fs.existsSync(path.join(DIR, rel)), rel))
})

for ( const [rel, ref] of Object.entries(REF) ) {
  if ( NOT_PORTED.includes(rel) || TBA_DIFFERENT.includes(rel) ) continue
  test(`${rel} : même code LilyPond que ScoreImage`, () => {
    if ( !ref.ok ) {
      assert.throws(() => run(rel), err => err.message.split('\n')[0] == ref.error.split('\n')[0])
      return
    }
    const res = run(rel)
    assert.deepEqual(res.map(r => r.image), ref.images.map(r => r.image), 'noms des images')
    // (ajout propre à Table d'analyse, #422 : lignes non étirées avec \break)
    const tba = ly => ly.replace('\n  ragged-right = ##t', '')
    res.forEach((r, i) => assert.equal(tba(r.ly), ref.images[i].ly, `image ${r.image}`))
  })
}

test('fonctions « fn_… » : erreur claire', () => {
  assert.throws(() => run(NOT_PORTED[0]), /fn_… » \(modules Ruby de ScoreImage\) ne sont pas prises en charge/)
})

test('INCLUDE : bibliothèque libmus (piano/Alberti)', () => {
  const res = musToLilypond('INCLUDE piano/Alberti\n\n-> essai\nc e g')
  assert.equal(res.length, 1)
  assert.equal(res[0].image, 'essai')
})

test('image sans nom : « score-<horodatage> » ; --keep et --only_new relevés', () => {
  const res = musToLilypond('--keep\n--only_new\nc d e')
  assert.match(res[0].image, /^score-\d+$/)
  assert.equal(res[0].keep, true)
  assert.equal(res[0].onlyNew, true)
})

test('LilyPond (si installé) accepte le code produit, rognage -dcrop', { skip: spawnSync('lilypond', ['--version']).status !== 0 }, () => {
  const tmp = fs.mkdtempSync(path.join(import.meta.dirname, '..', '..', 'node_modules', '.tmp-mus-'))
  try {
    const [r] = musToLilypond('--piano\n--time 3/4\n-> essai\nc4 d e f g a\nc,2. g\'')
    fs.writeFileSync(path.join(tmp, 'essai.ly'), r.ly)
    const res = spawnSync('lilypond', ['--loglevel=ERROR', '-dbackend=svg', '-dno-point-and-click', '-dcrop', '-o', 'essai', 'essai.ly'], {cwd: tmp, encoding: 'utf8'})
    assert.equal(res.status, 0, res.stderr)
    const svg = fs.readFileSync(path.join(tmp, 'essai.cropped.svg'), 'utf8')
    const w = parseFloat(svg.match(/width="([0-9.]+)mm"/)[1])
    assert.ok(w > 10 && w < 150, `rognée (${w} mm)`)
  } finally { fs.rmSync(tmp, {recursive: true, force: true}) }
})


// Plusieurs lignes sans nom d'image ni système à plusieurs portées :
// une portée, passage à la ligne forcé (#425) ; lignes à leur largeur
// naturelle (#422)
test('plusieurs lignes, une portée : \\break à chaque retour à la ligne, rien de perdu (#425, #422)', () => {
  const [r] = musToLilypond("r2 a-''4 a- | g( f e- d-) | c2 r2\nf4 f e-( d- c b-) | a-2 r2\nc''4 c | b-( a- g f) | c2")
  assert.equal((r.ly.match(/\\new Staff/g) || []).length, 1, 'une seule portée')
  assert.ok(r.ly.includes('c2 r2 \\break f4 f ees( des c bes) | aes2 r2 \\break c\'\'4 c'), 'les trois lignes, \\break entre elles')
  assert.match(r.ly, /\\paper\{\n  ragged-right = ##t/, 'lignes non étirées')
  // Sans retour à la ligne : rien d'ajouté
  assert.doesNotMatch(musToLilypond('c d e f')[0].ly, /ragged-right/, 'une ligne : pas de ragged-right')
  // \break écrit : lignes non étirées
  assert.match(musToLilypond('c d e f \\break g a b c')[0].ly, /ragged-right = ##t/, '\\break écrit')
  // Nom d'image (une portée par ligne) et piano : inchangés
  assert.equal((musToLilypond('-> trio\nc d\ne f')[0].ly.match(/\\new Staff/g) || []).length, 2, 'nom d’image : une portée par ligne')
  assert.doesNotMatch(musToLilypond('--piano\nc d\ne f')[0].ly, /\\break/, 'piano : pas de \\break')
})

test('\\break : image à sa largeur naturelle (LilyPond, #422)', { skip: spawnSync('lilypond', ['--version']).status !== 0 }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-break-'))
  try {
    const [r] = musToLilypond('c4 d e f | g1 \\break c4 d e f | g1')
    fs.writeFileSync(path.join(tmp, 'b.ly'), r.ly)
    const res = spawnSync('lilypond', ['--loglevel=ERROR', '-dbackend=svg', '-dno-point-and-click', '-dcrop', '-o', 'b', 'b.ly'], {cwd: tmp, encoding: 'utf8'})
    assert.equal(res.status, 0, res.stderr)
    const w = parseFloat(fs.readFileSync(path.join(tmp, 'b.cropped.svg'), 'utf8').match(/width="([0-9.]+)mm"/)[1])
    assert.ok(w < 80, `largeur naturelle (${w} mm)`)
  } finally { fs.rmSync(tmp, {recursive: true, force: true}) }
})

// Plusieurs images seulement avec plusieurs noms d'image (#425)
test('ligne vide sans nouveau nom d’image : même image, passage à la ligne (#425)', () => {
  const r1 = musToLilypond("r2 a-''4 a- | c2 r2\n\nf4 f e- d- | a-2 r2\n\nc''4 c | c2")
  assert.equal(r1.length, 1, 'sans nom : une image')
  assert.ok(r1[0].ly.includes("c2 r2 \\break f4 f ees des | aes2 r2 \\break c''4 c | c2"), 'morceaux joints par \\break')
  assert.match(r1[0].ly, /ragged-right = ##t/, 'lignes non étirées')
  const r2 = musToLilypond('-> un\nc d e f\n\ng a b c')
  assert.deepEqual(r2.map(r => r.image), ['un'], 'un nom : une image')
  assert.ok(r2[0].ly.includes('c d e f \\break g a b c'), 'même image')
  const r3 = musToLilypond('-> un\nc d e f\n\n-> deux\ng a b c')
  assert.deepEqual(r3.map(r => r.image), ['un', 'deux'], 'deux noms : deux images')
  const r4 = musToLilypond('--piano\nc d e f\nc,1\n\ng a b c\ng,1')
  assert.equal(r4.length, 1, 'piano : une image')
  assert.equal((r4[0].ly.match(/\\break/g) || []).length, 2, 'piano : \\break dans chaque portée')
  // Fichier de test de ScoreImage « nom_image/sans » (trois images là-bas)
  const p = path.join(TBA_DIR, 'nom_image/sans/main.mus')
  assert.equal(musToLilypond(fs.readFileSync(p, 'utf8'), {affixe: 'main'}).length, 1, 'nom_image/sans : une image')
})

// Altérations « - » et « + » (#423, décisions de Phil)
test('altérations : « - », « -- », « + », « ++ » collés à la note ; tonalités « B- », « F+m »', () => {
  const ly = code => musToLilypond(code)[0].ly
  const notes = code => ly(code).match(/\\clef "treble"\n\s*(.*)\n/)[1].trim()
  assert.equal(notes("c- d-- e+ f++ g-'4 a-,8. b+16"), "ces deses eis fisis ges'4 aes,8. bis16")
  assert.equal(notes('<c e- g->4 c-( d-) c-~ c-'), '<c ees ges>4 ces( des) ces~ ces')
  assert.equal(notes('c-. d4-1'), 'ces. d4-1', '« - » collé à la note : bémol (articulations par ^ et _)')
  assert.equal(notes('c^. d4^1 e_1 f4->'), 'c^. d4^1 e_1 f4->', 'articulations et doigtés par ^ et _ ; après la durée, intacts')
  assert.equal(notes('c4^"e- b+" d'), 'c4^"e- b+" d', 'textes intacts')
  assert.match(ly('--tune B-\nc d'), /\\key bes \\major/)
  assert.match(ly('--tune F+m\nc d'), /\\key fis \\minor/)
  assert.match(ly('--tune Am\nc d'), /\\key a \\minor/)
  assert.match(ly('--tune E-\nc d'), /\\key ees \\major/)
  // Bibliothèque (INCLUDE) récrite
  assert.match(musToLilypond('INCLUDE piano/Alberti\n\n--piano\n-> essai\nc e g\nalb_Cm')[0].ly, /ees/)
})

test('anciennes notations : erreur qui dit quoi écrire (#423)', () => {
  const err = code => { try { musToLilypond(code) } catch(e) { return e.message } return null }
  assert.match(err("r2 aes''4"), /« aes ».*écrire « a- »/)
  assert.match(err('c fis'), /écrire « f\+ »/)
  assert.match(err('c ceses'), /écrire « c-- »/)
  assert.match(err('--tune Bb\nc'), /Tonalité « Bb » : écrire « B- »/)
  assert.match(err('--tune F#\nc'), /écrire « F\+ »/)
  assert.match(err('--tune Fd\nc'), /écrire « F\+ »/)
  assert.match(err('--tune bb-\nc'), /écrire « B-m »/)
  // Mots qui ne sont pas des notes
  assert.equal(err('\\clef bass c d'), null, '« bass »')
  const def = 'bes=\nc d\n\nbes e'
  assert.equal(err(def), null, 'variable nommée « bes »')
})

// Numéros de mesure seulement sur demande, barres par défaut (#426)
test('numéros de mesure : seulement sur demande ; barres affichées par défaut (#426)', () => {
  const ly = code => musToLilypond(code)[0].ly
  assert.match(ly('c d e f | g1'), /\\omit BarNumber/, 'par défaut : sans numéros')
  assert.doesNotMatch(ly('--mesures\nc d e f | g1'), /\\omit BarNumber/, '--mesures : numéros')
  assert.match(ly('--mesure 12\nc d e f | g1'), /currentBarNumber = #12/, '--mesure 12')
  assert.doesNotMatch(ly('--mesure 12\nc d e f | g1'), /\\omit BarNumber/, '--mesure 12 : numéros')
  assert.match(ly('--number_per 5\nc d e f | g1'), /every-nth-bar-number-visible 5/, '--number_per')
  assert.match(ly('--mesures OFF\nc d'), /\\omit BarNumber/, '--mesures OFF')
  assert.match(ly('--mesures\n\n-> a\nc d e f'), /^(?![\s\S]*\\omit BarNumber)/, 'option d’un bloc précédent')
  assert.doesNotMatch(ly('c d e f | g1'), /\\hide BarLine/, 'barres par défaut')
  assert.match(ly('--barres OFF\nc d e f | g1'), /\\hide BarLine/, '--barres OFF')
})

// Anacrouse marquée par la première barre (Table d'analyse seulement)
test('anacrouse : notes avant le premier « | » plus courtes qu’une mesure → \\partial', () => {
  const partials = code => musToLilypond(code, {folder: DIR})[0].ly.match(/\\partial \S+/g) || []
  assert.deepEqual(partials('--tune A-\nc4 | f a- c f | a-4.( g16 f e4 f)'), ['\\partial 4'])
  assert.deepEqual(partials('--time 3/4\ng8 a | b4 c d | e2.'), ['\\partial 4'])
  assert.deepEqual(partials('c4. d8 | e1'), ['\\partial 2'])
  assert.deepEqual(partials('c2 r4 | d1'), ['\\partial 2.'])
  assert.deepEqual(partials('--time 6/8\nc8 d e | f4. g'), ['\\partial 4.'])
  assert.deepEqual(partials('--time 3/4\n<c e g>4 | c2.'), ['\\partial 4'])
  assert.deepEqual(partials('c4( d8) e~ | e1'), ['\\partial 2'])
  assert.deepEqual(partials('--piano\nc8 d | e1\nc,4 | c1'), ['\\partial 4', '\\partial 4'], 'piano : les deux portées')
  // Rien d'ajouté
  assert.deepEqual(partials('c d e f | g1'), [], 'mesure complète')
  assert.deepEqual(partials('c d e f g1'), [], 'sans barre')
  assert.deepEqual(partials('\\partial 4 c | f1'), ['\\partial 4'], '\\partial déjà là : rien de plus')
  assert.deepEqual(partials('3{c8 d e} | f1'), [], 'n-olet : durée non lue')
  assert.deepEqual(partials('--piano\nc8 d | e1\nc,8 | c1'), [], 'piano : durées différentes')
  assert.deepEqual(partials('--time C\nc4 | d1'), [], 'métrique non lue')
})

test('anacrouse : LilyPond place la première barre après l’anacrouse, sans avertissement', (t) => {
  if ( spawnSync('lilypond', ['--version']).error ) return t.skip('LilyPond absent')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-anacrouse-'))
  try {
    for ( const code of ['--tune A-\nc4 | f a- c f | a-4.( g16 f e4 f)', '--mesure 1\n--time 3/4\ng8 a | b4 c d | e2.', '--piano\nc8 d | e1\nc,4 | c1'] ) {
      fs.writeFileSync(path.join(dir, 's.ly'), musToLilypond(code, {folder: DIR})[0].ly)
      const out = spawnSync('lilypond', ['-dbackend=svg', '--loglevel=WARN', '-o', 's', 's.ly'], {cwd: dir, encoding: 'utf8'})
      assert.ok(!/barcheck|warning|error/i.test(out.stderr.replace(/warning: ignoring unsupported formats.*\n?/g, '')), `${code} : ${out.stderr}`)
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}) }
})

test('rythme (#540) : lignes de « x » (ou --rythme) → une portée rythmique par ligne', () => {
  const ly = code => musToLilypond(code, {folder: DIR})[0].ly
  const staves = code => (ly(code).match(/\\new RhythmicStaff/g) || []).length
  const multi = ly('-> plusieurs-lignes\nx4 x x x x\nx8 x x x x x x x\nx1')
  assert.equal((multi.match(/\\new RhythmicStaff/g) || []).length, 3, 'trois lignes : trois portées rythmiques')
  assert.ok(!/\\new Staff\b|\\clef|\\relative/.test(multi), 'ni portée ordinaire, ni clé, ni hauteur relative')
  assert.ok(/c4 c c c c\n[\s\S]*c8 c c c c c c c\n[\s\S]*c1\n/.test(multi), '« x » → note sans hauteur propre')
  assert.equal(staves('x4 x8 x x4. x8 | x2 r4 x'), 1, 'une ligne, silences et barres')
  assert.equal(staves('x4 x~ x [x8 x] x4'), 1, 'liaisons, ligatures')
  assert.ok(/s8 \\tuplet 3\/2 \{ c16 c c \} c4_\. c_\. c1/.test(ly('--time 4/4\n--rythme\n-> r\ns8 3{x16 x x} x4_. x_. x1')), 'articulations après « x » (#544)')
  assert.equal(staves('-> a\nx4_. x^> x-- x'), 1, 'articulations : rythme reconnu sans --rythme (#544)')
  assert.equal(staves('--rythme\n-> o\nc4 d e f'), 1, '--rythme : même avec des notes')
  assert.equal(staves('-> n\nc4 d e f'), 0, 'notes : portée ordinaire')
  assert.equal(staves('-> m\nx4 x c d'), 0, 'notes et « x » mêlés : portée ordinaire')
  assert.ok(/\\time 3\/4/.test(ly('--time 3/4\n-> t\nx4 x x | x2.')), 'métrique')
  assert.ok(/\\hide BarLine/.test(ly('--barres OFF\n-> b\nx4 x x x | x1')), '--barres OFF')
})

test('rythme (#540) : LilyPond accepte le code produit', (t) => {
  if ( spawnSync('lilypond', ['--version']).error ) return t.skip('LilyPond absent')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-rythme-'))
  try {
    for ( const code of ['-> r\nx4 x x x x\nx8 x x x x x x x\nx1', 'x4 x8 x x4. x8 | x2 r4 x', '--time 3/4\n-> t\nx4 x x | x2.', '--rythme\n-> o\nc4 d e f', '--time 4/4\n--rythme\n-> r\ns8 3{x16 x x} x4_. x_. x1', '--barres OFF\n--time 4/4\n--rythme\n-> r\ns8 3{x16 x x} x4 x x1', '--barres OFF\nc4 d e f | g1'] ) {
      fs.writeFileSync(path.join(dir, 's.ly'), musToLilypond(code, {folder: DIR})[0].ly)
      const out = spawnSync('lilypond', ['-dbackend=svg', '--loglevel=WARN', '-o', 's', 's.ly'], {cwd: dir, encoding: 'utf8'})
      assert.equal(out.status, 0, `${code} : ${out.stderr}`)
      assert.ok(!/error/i.test(out.stderr), `${code} : ${out.stderr}`)
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}) }
})

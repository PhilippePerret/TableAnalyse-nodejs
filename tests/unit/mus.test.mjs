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
// Non repris : fonctions « fn_… » (modules Ruby écrits par l'utilisateur)
const NOT_PORTED = ['fonctions/simple_avec_arguments/main.mus']
const run = rel => {
  const p = path.join(DIR, rel)
  return musToLilypond(fs.readFileSync(p, 'utf8'), {folder: path.dirname(p), affixe: 'main'})
}

test('les 192 fichiers de test de ScoreImage sont présents', () => {
  assert.equal(Object.keys(REF).length, 192)
  Object.keys(REF).forEach(rel => assert.ok(fs.existsSync(path.join(DIR, rel)), rel))
})

for ( const [rel, ref] of Object.entries(REF) ) {
  if ( NOT_PORTED.includes(rel) ) continue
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
  const [r] = musToLilypond("r2 aes''4 aes | g( f ees des) | c2 r2\nf4 f ees( des c bes) | aes2 r2\nc''4 c | bes( aes g f) | c2")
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

// Anacrouse marquée par la première barre (Table d'analyse seulement)
test('anacrouse : notes avant le premier « | » plus courtes qu’une mesure → \\partial', () => {
  const partials = code => musToLilypond(code, {folder: DIR})[0].ly.match(/\\partial \S+/g) || []
  assert.deepEqual(partials('--tune Ab\nc4 | f aes c f | aes4.( g16 f e4 f)'), ['\\partial 4'])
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
    for ( const code of ['--tune Ab\nc4 | f aes c f | aes4.( g16 f e4 f)', '--mesure 1\n--time 3/4\ng8 a | b4 c d | e2.', '--piano\nc8 d | e1\nc,4 | c1'] ) {
      fs.writeFileSync(path.join(dir, 's.ly'), musToLilypond(code, {folder: DIR})[0].ly)
      const out = spawnSync('lilypond', ['-dbackend=svg', '--loglevel=WARN', '-o', 's', 's.ly'], {cwd: dir, encoding: 'utf8'})
      assert.ok(!/barcheck|warning|error/i.test(out.stderr.replace(/warning: ignoring unsupported formats.*\n?/g, '')), `${code} : ${out.stderr}`)
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}) }
})

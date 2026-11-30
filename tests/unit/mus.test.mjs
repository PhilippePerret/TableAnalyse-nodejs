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
    res.forEach((r, i) => assert.equal(r.ly, ref.images[i].ly, `image ${r.image}`))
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

// Bémols notés « b » (#334) : « ab » = la bémol, seulement sur les notes
test('bémols « b » : ab → aes, abb → aeses, bb → bes (#334)', () => {
  const ly = code => musToLilypond(code, {folder: DIR})[0].ly
  assert.match(ly('c f ab c'), /c f aes c/)
  assert.match(ly("bb4 abb8 eb'2. <c eb g> ab( g16 f) b"), /bes4 aeses8 ees'2\. <c ees g> aes\( g16 f\) b/)
  assert.match(ly('--tune Ab\nc | f ab d f'), /\\key aes \\major[\s\S]*c \| f aes d f/)
  assert.match(ly('c d e f g a b c'), /c d e f g a b c/)
})

// LilyPond : la bémol → le do suivant une octave au-dessus du premier
// (relatif, comme sans altération, #334)
test('c f ab c : second do une octave au-dessus (LilyPond, #334)', (t) => {
  if ( spawnSync('lilypond', ['--version']).error ) return t.skip('LilyPond absent')
  const notes = musToLilypond('c f ab c', {folder: DIR})[0].ly.split('\n').map(l => l.trim()).find(l => /^c f /.test(l))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-334-'))
  try {
    fs.writeFileSync(path.join(dir, 's.ly'), `\\displayLilyMusic \\relative c' { ${notes} }\n`)
    const out = spawnSync('lilypond', ['-dbackend=svg', '-o', 's', 's.ly'], {cwd: dir, encoding: 'utf8'})
    assert.match(out.stdout + out.stderr, /c'4 f'4 aes'4 c''4/)
  } finally { fs.rmSync(dir, {recursive: true, force: true}) }
})

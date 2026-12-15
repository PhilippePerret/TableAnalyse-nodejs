// Fichiers embarqués dans l'application (package.json, build.files) :
// seulement des fichiers qui existent ; ni le manuel Mus de ScoreImage, ni
// l'ancien manuel interne
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const files = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).build.files

test('fichiers nommés (sans motif) : tous présents', () => {
  const plain = files.filter(f => !/[*!]/.test(f))
  assert.deepEqual(plain.filter(f => !fs.existsSync(path.join(ROOT, f))), [])
})

test('ni Manuel.pdf, ni manuel Mus de ScoreImage', () => {
  assert.equal(files.some(f => /Manuel\.pdf|Manuels\/Mus/.test(f)), false)
})

test('ancien manuel interne supprimé', () => {
  for ( const f of ['renderer/js/Manuel.js', 'renderer/js/Manuel_AppData.js', 'renderer/css/Manuel.css'] ) assert.equal(fs.existsSync(path.join(ROOT, f)), false, f)
})

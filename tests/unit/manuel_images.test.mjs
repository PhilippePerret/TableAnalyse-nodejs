// Images du manuel (#408) : toutes les images du manuel HTML existent et
// font partie de l'application installée (le manuel PDF est fait à
// partir du HTML) ; l'ePub contient chacune d'elles
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const ROOT   = path.join(import.meta.dirname, '..', '..')
const MANUEL = path.join(ROOT, 'Manuels', 'Manuel')
const PKG    = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const require = createRequire(import.meta.url)
const { minimatch } = require('minimatch')

const html = fs.readFileSync(path.join(MANUEL, 'Manuel.html'), 'utf8')
const sources = [...new Set([...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]).filter(s => !/^(data:|https?:)/.test(s)))]

// Fichier gardé dans l'application installée (motifs build.files, « ! » :
// exclusion)
const packaged = rel => {
  let keep = false
  for ( const pat of PKG.build.files ) {
    if ( pat.startsWith('!') ) { minimatch(rel, pat.slice(1)) && (keep = false) }
    else if ( minimatch(rel, pat) ) keep = true
  }
  return keep
}

test('manuel HTML : des images', () => {
  assert.ok(sources.length > 50, `images (${sources.length})`)
})

test('manuel HTML : chaque image existe', () => {
  const missing = sources.filter(s => !fs.existsSync(path.join(MANUEL, decodeURI(s))))
  assert.deepEqual(missing, [])
})

test('application installée : images du manuel comprises (PDF, HTML)', () => {
  const out = sources.filter(s => !packaged(path.posix.join('Manuels/Manuel', decodeURI(s))))
  assert.deepEqual(out, [])
  assert.ok(!packaged('Manuels/Manuel/images/README.md'), 'README des images : non')
})

test('ePub : chaque image du manuel incluse', () => {
  const list = execFileSync('unzip', ['-Z1', path.join(MANUEL, 'Manuel.epub')], {encoding: 'utf8'}).split('\n')
  const missing = sources.filter(s => !list.some(e => e.endsWith(decodeURI(s))))
  assert.deepEqual(missing, [])
})

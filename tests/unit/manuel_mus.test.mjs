// Manuel du code MUS en annexe du manuel (#382)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const M = path.join(import.meta.dirname, '..', '..', 'Manuels', 'Manuel')
const read = f => fs.readFileSync(path.join(M, f), 'utf8')

test('annexe « Code MUS » incluse, une seule ancre code-mus', () => {
  assert.match(read('adocs/annexes/_main.adoc'), /include::code-mus\.adoc\[\]/)
  const mus = read('adocs/annexes/code-mus.adoc')
  assert.match(mus, /^\[\[code-mus\]\]\n=== Code MUS ===/)
  assert.doesNotMatch(read('adocs/annexes/annexes.adoc'), /code-mus/)
})

test('lien « Code de l’écriture MUS » dans « Partition MUS »', () => {
  const s = read('adocs/boite-a-outils/partition-mus.adoc')
  assert.match(s, /<<code-mus, Code de l’écriture MUS>>/)
  assert.doesNotMatch(s, /Manuel_code_MUS\.pdf/)
})

test('images dans images/mus/, toutes présentes', () => {
  const refs = [...read('adocs/annexes/code-mus.adoc').matchAll(/image::?(images\/[^\[]+)\[/g)].map(m => m[1])
  assert.ok(refs.length > 100)
  assert.deepEqual(refs.filter(r => !r.startsWith('images/mus/')), [])
  assert.deepEqual(refs.filter(r => !fs.existsSync(path.join(M, r))), [])
})

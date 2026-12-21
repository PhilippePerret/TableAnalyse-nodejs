// Renversements des accords et harmonies (#525, #526) : astérisques sous
// l'accord quand la police ne les dessine pas
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inversionsHtml } from '../../renderer/js/lib/inversions.js'

test('« C7*** », « C7** », « C7* » : astérisques sous le « C », « 7 » gardé (#525)', () => {
  assert.equal(inversionsHtml('C7***'), '<span class="inv-head">C<span class="inv-stars">***</span></span>7')
  assert.equal(inversionsHtml('C7**'), '<span class="inv-head">C<span class="inv-stars">**</span></span>7')
  assert.equal(inversionsHtml('C7*'), '<span class="inv-head">C<span class="inv-stars">*</span></span>7')
  assert.equal(inversionsHtml('V7***'), '<span class="inv-head">V<span class="inv-stars">***</span></span>7')
})

test('« I** » : « I » et ses deux astérisques, jamais quarte et sixte (#526)', () => {
  assert.equal(inversionsHtml('I**'), '<span class="inv-head">I<span class="inv-stars">**</span></span>')
  assert.equal(inversionsHtml('I46'), 'I46')
})

test('accords dessinés par la police : inchangés ; plusieurs accords', () => {
  for ( const s of ['I*', 'IV**', 'V7*', 'V7**', 'I7***', 'VII***', 'I', 'C7'] ) assert.equal(inversionsHtml(s), s)
  assert.equal(inversionsHtml('I* C*'), 'I* <span class="inv-head">C<span class="inv-stars">*</span></span>')
})

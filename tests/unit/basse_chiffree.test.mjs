// Harmonies en basse chiffrée (cf. .claude/basse_chiffree.md,
// renderer/js/lib/figuredBass.js) : lecture du texte saisi, code HTML
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseColumn, parseFigured, figuredHtml, splitHarmonyValues, FIGURED_VALUES } from '../../renderer/js/lib/figuredBass.js'

const nums = col => col.filter(f => !f.alone && !f.other).map(f => f.num)

test('chiffres collés, superposés le plus grand en haut, ordre de saisie indifférent', () => {
  assert.deepEqual(nums(parseColumn('46')), [6, 4])
  assert.deepEqual(nums(parseColumn('64')), [6, 4])
  assert.deepEqual(nums(parseColumn('753')), [7, 5, 3])
  assert.deepEqual(nums(parseColumn('357')), [7, 5, 3])
  assert.equal(figuredHtml('46'), figuredHtml('64'))
})

test('« 1 » toujours avec le chiffre suivant (10, 11, 13)', () => {
  assert.deepEqual(nums(parseColumn('11')), [11])
  assert.deepEqual(nums(parseColumn('13')), [13])
  assert.deepEqual(nums(parseColumn('10')), [10])
  assert.deepEqual(nums(parseColumn('136')), [13, 6])
})

test('« / » après un chiffre : barré', () => {
  const c = parseColumn('65/')
  assert.equal(c.find(f => f.num == 5).barred, true)
  assert.equal(c.find(f => f.num == 6).barred, false)
  assert.equal(parseColumn('7/')[0].barred, true)
  assert.match(figuredHtml('5/'), /fb-barred-5/)
  assert.match(figuredHtml('7/'), /fb-barred-7/)
})

test('« + » : avant le chiffre (sur lui), après (sous lui), seul (tierce)', () => {
  assert.equal(parseColumn('+6')[0].plus, true)
  assert.equal(parseColumn('7+')[0].plusAfter, true)
  assert.match(figuredHtml('7+'), /fb-plus-below/)
  const alone = parseColumn('+')
  assert.equal(alone.length, 1)
  assert.equal(alone[0].alone, true)
  // (« +4 » : le + en marge, le 4 sur l'axe)
  assert.match(figuredHtml('+4'), /<span class="fb-pre"><span class="fb-plus">\+<\/span><\/span>/)
})

test('altérations avant le chiffre (#, b, c) ; seules : tierce altérée', () => {
  assert.equal(parseColumn('#6')[0].acc, '#')
  assert.equal(parseColumn('b7')[0].acc, 'b')
  assert.equal(parseColumn('c6')[0].acc, 'c')
  assert.equal(parseColumn('6#4').find(f => f.num == 4).acc, '#')
  const b = parseColumn('b')[0]
  assert.equal(b.alone, true) ; assert.equal(b.acc, 'b')
  // (glyphes PhilNote : + dièse, - bémol, = bécarre)
  assert.match(figuredHtml('#6'), /fb-acc-#">\+</)
  assert.match(figuredHtml('b7'), /fb-acc-b">-</)
  assert.match(figuredHtml('c6'), /fb-acc-c">=</)
})

test('espace : succession (retards)', () => {
  assert.equal(parseFigured('4 3').length, 2)
  assert.equal(parseFigured('94 83').length, 2)
  assert.deepEqual(parseFigured('94 83').map(nums), [[9, 4], [8, 3]])
})

test('chiffres un à un (tailles harmonisées), texte jamais transformé', () => {
  assert.match(figuredHtml('10'), /<span class="fb-d fb-d-1">1<\/span><span class="fb-d fb-d-0">0<\/span>/)
  assert.equal(figuredHtml(''), '')
})

test('valeurs proposées : séparées par des virgules en basse chiffrée', () => {
  assert.deepEqual(splitHarmonyValues('5, 6, 4 3', 'figured'), ['5', '6', '4 3'])
  assert.deepEqual(splitHarmonyValues('I V7', 'degrees'), ['I', 'V7'])
  assert.ok(splitHarmonyValues(FIGURED_VALUES, 'figured').includes('7+'))
})

test('commande vocale : phrases de la basse chiffrée seulement dans ce système', async () => {
  const { commandPhrases, parseCommand, setHarmonySystem } = await import('../../renderer/js/lib/voiceCommands.js')
  setHarmonySystem('degrees')
  assert.ok(!commandPhrases().includes('harmonie quarte et sixte'), 'romain : absentes')
  setHarmonySystem('figured')
  try {
    const phrases = commandPhrases()
    assert.ok(phrases.includes('harmonie quarte et sixte'), 'basse chiffrée : présentes')
    const figured = ['quarte et sixte', 'septième de dominante', 'sixte et quinte diminuée', 'sixte sensible', 'quarte et tierce', 'neuvième de dominante', 'quarte tierce', 'bémol septième', 'quarte sensible']
    const bad = figured.map(f => `harmonie ${f}`).filter(p => !phrases.includes(p) || !parseCommand(p))
    assert.deepEqual(bad, [], 'toutes présentes et comprises')
    assert.equal(parseCommand('harmonie quarte et sixte').content, '46')
  } finally { setHarmonySystem('degrees') }
})

test('succession : chiffre résolvant sur la ligne du chiffre résolu (« 64 3 »)', async () => {
  const { columnOffsets } = await import('../../renderer/js/lib/figuredBass.js')
  assert.deepEqual(columnOffsets(parseFigured('64 3')), [0, 1])
  assert.deepEqual(columnOffsets(parseFigured('765 4')), [0, 2])
  assert.deepEqual(columnOffsets(parseFigured('94 83')), [0, 0])
  assert.deepEqual(columnOffsets(parseFigured('4 3')), [0, 0])
  assert.match(figuredHtml('64 3'), /<span class="fb-col"><span class="fb-fig fb-blank"/)
})

// Chiffrages par intervalles (#529)
const show = s => parseColumn(s).map(f => (f.acc || '') + (f.plus ? '+' : '') + (f.alone ? '' : f.text) + (f.barred ? '/' : '') + (f.plusAfter ? '+' : ''))
test('septièmes mineures et demi-diminuées : altération seule sous le chiffre (#529)', () => {
  assert.deepEqual(show('b7b'), ['b7', 'b'])
  assert.deepEqual(show('6b5'), ['6', 'b5'])
  assert.deepEqual(show('b643'), ['b6', '4', '3'])
  assert.deepEqual(show('b42'), ['b4', '2'])
  assert.deepEqual(show('b7b5b'), ['b7', 'b5', 'b'])
  assert.deepEqual(show('6b5b'), ['6', 'b5', 'b'])
  assert.deepEqual(show('b64b3'), ['b6', '4', 'b3'])
  assert.deepEqual(show('b6b42'), ['b6', 'b4', '2'])
})

test('neuvièmes : chiffre suivi du chiffre supérieur sensible, ordre de la saisie (#529)', () => {
  assert.deepEqual(show('5+64'), ['5', '+6', '4'])
  assert.deepEqual(show('3+42'), ['3', '+4', '2'])
  assert.deepEqual(show('5+6'), ['5', '+6'])
  assert.deepEqual(show('3+4'), ['3', '+4'])
  assert.deepEqual(show('4+2'), ['4', '+2'])
  assert.deepEqual(show('965/'), ['9', '6', '5/'])
  assert.deepEqual(show('b97+'), ['b9', '7+'])
  assert.deepEqual(show('7/65/'), ['7/', '6', '5/'])
  assert.deepEqual(show('+65/4'), ['+6', '5/', '4'])
  assert.deepEqual(show('+432'), ['+4', '3', '2'])
  assert.deepEqual(show('75/'), ['7', '5/'])
  assert.deepEqual(show('+4b'), ['+4', 'b'])
  assert.deepEqual(show('+2'), ['+2'])
  // (autres : le plus grand en haut, inchangé)
  assert.deepEqual(show('6+4'), ['6', '+4'])
  assert.deepEqual(show('5/+6'), ['+6', '5/'])
  assert.deepEqual(show('56'), ['6', '5'])
})

test('« +4b32 » : +4, bémol seul, 2 (#529)', () => {
  assert.deepEqual(show('+4b32'), ['+4', 'b', '2'])
  assert.match(figuredHtml('+4b32'), /fb-acc-b/)
  // (« 6b3 » : tierce bémolisée avec son chiffre, inchangé)
  assert.deepEqual(show('6b3'), ['6', 'b3'])
})

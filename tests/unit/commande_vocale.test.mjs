// Commande vocale (cf. .claude/commande_vocale.md) : phrases → accords
// (conventions de l'application), commandes de type, clés d'apprentissage
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chordFromWords, markFromWords, typeCommand, phraseKey, VOICE_WORDS } from '../../renderer/js/lib/voiceChords.js'

test('accords dits → chiffrage de l’application', () => {
  const cases = {
      'fa septième': 'F7', 'do': 'C', 'la mineur': 'Am', 'si bémol': 'B-', 'fa dièse mineur': 'F+m'
    , 'sol septième majeure': 'G7M', 'ré majeur sept': 'D7M', 'si septième diminuée': 'B7-'
    , 'si quinte diminuée': 'B5-', 'ré demi diminué': 'Dm75-', 'ré mineur septième': 'Dm7'
    , 'la bémol neuvième': 'A-9', 'do sur mi': 'C/e', 'do septième sur si bémol': 'C7/b-'
    , 'Fa Septième': 'F7'
    // (manuel, « Natures des accords »)
    // (homophones : « diminué »/« diminuée », « sept »/« septième »)
    , 'mi septième diminuée': 'E7-', 'mi septième diminué': 'E7-', 'mi sept diminué': 'E7-', 'mi sept diminuée': 'E7-'
    , 'si quinte diminué': 'B5-', 'do sixte augmenté': 'C6+'
    , 'do sixte augmentée': 'C6+', 'do sus quatre': 'C+4', 'do sus deux': 'C+2', 'do sus six': 'C+6'
    , 'fa septième sur pédale': 'F7/p', 'sol entre parenthèses': '(G)', 'do sur mi entre parenthèses': '(C/e)'
  }
  for ( const [said, chord] of Object.entries(cases) ) assert.equal(chordFromWords(said), chord, said)
})

test('phrases qui ne sont pas des accords → null', () => {
  for ( const said of ['', 'septième', 'fa machin', 'do sur', 'type accord', 'bonjour', 'mi diminué'] ) assert.equal(chordFromWords(said), null, said)
})

test('« type … » : commande de type', () => {
  assert.equal(typeCommand('type accord'), 'acc')
  assert.equal(typeCommand('Type texte'), 'txt')
  assert.equal(typeCommand('type machin'), null)
  assert.equal(typeCommand('fa septième'), null)
})

test('clé d’apprentissage et mots de la grammaire', () => {
  assert.equal(phraseKey('  Fa   Septième '), 'fa septième')
  for ( const w of ['do', 'ré', 'dièse', 'bémol', 'mineur', 'septième', 'sur', 'type', 'accord', 'texte'] ) assert.ok(VOICE_WORDS.includes(w), w)
  assert.equal(new Set(VOICE_WORDS).size, VOICE_WORDS.length, 'sans doublon')
})

// Modèle : zip téléchargé → .tar.gz (format de vosk-browser)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { unzipEntries, tarGz, ensureModel, modelPath, hasModel, MODEL_URL } from '../../main/voice.js'

function makeZip(){
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-zip-'))
  const root = path.join(tmp, 'vosk-model-small-fr-0.22')
  fs.mkdirSync(path.join(root, 'am'), {recursive: true})
  fs.mkdirSync(path.join(root, 'conf'), {recursive: true})
  fs.writeFileSync(path.join(root, 'am', 'final.mdl'), Buffer.alloc(70000, 7))
  fs.writeFileSync(path.join(root, 'conf', 'model.conf'), '--min-active=200\n'.repeat(50))
  const long = path.join(root, 'graph', 'un-dossier-au-nom-tres-long-pour-depasser-les-cent-caracteres-du-nom-tar')
  fs.mkdirSync(long, {recursive: true})
  fs.writeFileSync(path.join(long, 'fichier-au-nom-long-lui-aussi.txt'), 'long')
  const r = spawnSync('zip', ['-qr', 'm.zip', 'vosk-model-small-fr-0.22'], {cwd: tmp})
  return {tmp, zip: r.status === 0 ? fs.readFileSync(path.join(tmp, 'm.zip')) : null}
}

test('zip → .tar.gz : mêmes fichiers, mêmes contenus', {skip: spawnSync('zip', ['-v']).status !== 0}, () => {
  const {tmp, zip} = makeZip()
  try {
    const entries = unzipEntries(zip)
    assert.ok(entries.some(e => e.name == 'vosk-model-small-fr-0.22/am/final.mdl' && e.data.length == 70000), 'fichier compressé lu')
    fs.writeFileSync(path.join(tmp, 'm.tar.gz'), tarGz(entries))
    const out = path.join(tmp, 'out') ; fs.mkdirSync(out)
    const r = spawnSync('tar', ['-xzf', path.join(tmp, 'm.tar.gz'), '-C', out], {encoding: 'utf8'})
    assert.equal(r.status, 0, r.stderr)
    for ( const e of entries ) assert.ok(fs.readFileSync(path.join(out, e.name)).equals(e.data), e.name)
    // Dossiers dans l'archive, avant leurs fichiers (vosk-browser)
    const list = spawnSync('tar', ['-tzf', path.join(tmp, 'm.tar.gz')], {encoding: 'utf8'}).stdout.trim().split('\n')
    assert.ok(list.includes('vosk-model-small-fr-0.22/am/'), 'entrée du dossier')
    assert.ok(list.indexOf('vosk-model-small-fr-0.22/am/') < list.indexOf('vosk-model-small-fr-0.22/am/final.mdl'), 'dossier avant fichier')
  } finally { fs.rmSync(tmp, {recursive: true, force: true}) }
})

test('modèle téléchargé une seule fois, converti, progression', {skip: spawnSync('zip', ['-v']).status !== 0}, async () => {
  const {tmp, zip} = makeZip()
  const data = path.join(tmp, 'userData')
  try {
    let calls = 0, last = null
    const fetchFn = async () => { ++calls ; return new Response(zip, {headers: {'content-length': String(zip.length)}}) }
    assert.equal(hasModel(data), false)
    const p = await ensureModel(data, {fetchFn, sha256: null, onProgress: pr => last = pr})
    assert.equal(p, modelPath(data))
    assert.ok(hasModel(data), 'modèle présent')
    assert.deepEqual(last, {received: zip.length, total: zip.length}, 'progression jusqu’au bout')
    await ensureModel(data, {fetchFn})
    assert.equal(calls, 1, 'pas de second téléchargement')
    // Empreinte différente : refusé, aucun modèle
    const other = path.join(tmp, 'other')
    await assert.rejects(ensureModel(other, {fetchFn}), /empreinte/)
    assert.equal(hasModel(other), false, 'empreinte différente : aucun modèle')
    const { createHash } = await import('node:crypto')
    await ensureModel(other, {fetchFn, sha256: createHash('sha256').update(zip).digest('hex')})
    assert.ok(hasModel(other), 'bonne empreinte : modèle')
    const bad = path.join(tmp, 'bad')
    await assert.rejects(ensureModel(bad, {fetchFn: async () => new Response('x', {status: 404})}), /404/)
    assert.equal(hasModel(bad), false, 'échec : aucun modèle')
  } finally { fs.rmSync(tmp, {recursive: true, force: true}) }
})

test('modèle : sur le R2 de Phil, jamais chez un tiers', () => {
  assert.match(MODEL_URL, /^https:\/\/pub-[0-9a-f]+\.r2\.dev\/table-analyse\//)
})

test('marque dite : accord par défaut, « modulation en … », « emprunt en … »', () => {
  assert.deepEqual(markFromWords('fa septième'), {type: 'acc', content: 'F7'})
  assert.deepEqual(markFromWords('modulation en ré mineur'), {type: 'mod', content: 'Dm'})
  assert.deepEqual(markFromWords('emprunt en si bémol'), {type: 'emp', content: 'B-'})
  assert.equal(markFromWords('modulation ré'), null, 'sans « en »')
  assert.equal(markFromWords('modulation en'), null, 'sans tonalité')
  assert.equal(markFromWords('bonjour'), null)
})

/* --- Commandes (manuel, « Commande vocale ») --- */
import { parseCommand, readNumber, spellNumber, wordsOf, commandPhrases, COMMAND_WORDS, ALIASES, setChordConvention } from '../../renderer/js/lib/voiceCommands.js'

const brief = c => c && c !== 'partial' ? [c.kind, c.type, c.subtype, c.content, c.at && `${c.at.measure}:${c.at.place}`, c.measure].filter(x => x !== undefined && x !== null).join(' ') : c

test('commande : accords stricts → marque accord', () => {
  assert.equal(brief(parseCommand('fa septième')), 'mark acc F7')
  assert.equal(brief(parseCommand('si bémol demi diminué')), 'mark acc B-m75-')
  assert.equal(brief(parseCommand('accord ré mineur')), 'mark acc Dm')
  assert.equal(brief(parseCommand('modulation en ré mineur')), 'mark mod Dm')
  assert.equal(brief(parseCommand('emprunt en sol')), 'mark emp G')
})

test('commande : harmonies strictes', () => {
  const cases = {
      'tonique': 'I', 'tonique quarte et sixte': 'I46', 'tonique premier renversement': 'I*'
    , 'dominante deuxième renversement': 'V**', 'dominante second renversement': 'V**', 'sous dominante troisième renversement': 'IV***'
    , 'sus tonique': 'II', 'médiante': 'III', 'sus dominante': 'VI', 'sub tonique': 'VII'
    , 'cinq de cinq': 'V/V', 'sept de deux': 'VII/II', 'cinq de quatre premier renversement': 'V*/IV', 'sept de six': 'VII/VI'
    , 'napolitaine': 'N', 'sixte augmentée': 'VI6+', 'harmonie dominante': 'V'
  }
  for ( const [said, h] of Object.entries(cases) ) assert.equal(brief(parseCommand(said)), `mark har ${h}`, said)
})

// Convention pour les accords « minuscule = accord mineur » (#504)
test('commande : « <degré> mineur » en convention minuscules', () => {
  try {
    setChordConvention('minor')
    const cases = {
        'un mineur': 'i', 'deux mineur': 'ii', 'trois mineur': 'iii', 'quatre mineur': 'iv', 'cinq mineur': 'v', 'six mineur': 'vi', 'sept mineur': 'vii'
      , 'sus tonique mineur': 'ii', 'sustonique mineur': 'ii', 'médiante mineur': 'iii', 'sus dominante mineur': 'vi'
      , 'deux mineur premier renversement': 'ii*', 'six mineur deuxième renversement': 'vi**'
      , 'harmonie deux mineur': 'ii'
      // (le reste inchangé)
      , 'sus tonique': 'II', 'dominante': 'V', 'cinq de cinq': 'V/V', 'sept de deux': 'VII/II', 'tonique quarte et sixte': 'I46'
    }
    for ( const [said, h] of Object.entries(cases) ) assert.equal(brief(parseCommand(said)), `mark har ${h}`, said)
    // « deux » seul : « mineur » peut suivre
    assert.equal(parseCommand('deux'), 'partial')
    assert.equal(parseCommand('deux mineur premier'), 'partial')
  } finally { setChordConvention('classic') }
  // Convention habituelle : « mineur » refusé après un degré, rien changé
  assert.equal(parseCommand('deux mineur'), null)
  assert.equal(parseCommand('sus tonique mineur'), null)
  assert.equal(brief(parseCommand('sus tonique')), 'mark har II')
})

test('commande : types, sous-types, sous-types directs', () => {
  const cases = {
      'partie': 'mark frm prt', 'fin de partie': 'mark frm prtz', 'fin partie': 'mark frm prtz', 'section': 'mark frm sec'
    , 'fin de section': 'mark frm secz', 'fin de segment': 'mark frm fsegz', 'note de passage': 'mark not np', 'note de passage chromatique': 'mark not pc'
    , 'appogiature': 'mark not ap', 'appogiature chromatique': 'mark not ac', 'broderie chromatique': 'mark not bc'
    , 'double broderie': 'mark not db', 'retard': 'mark not re', 'note passage': 'mark not np'
    , 'cadence parfaite': 'mark cad par', 'demi cadence': 'mark cad dem', 'cadence plagale': 'mark cad pla'
    , 'texte gros': 'mark txt size1', 'petit texte': 'mark txt size3', 'grand texte': 'mark txt size1'
    , 'texte moyen': 'mark txt size2', 'texte mini': 'mark txt size4', 'gros texte': 'mark txt size1', 'mini texte': 'mark txt size4', 'type texte': 'mark txt', 'motif': 'mark mot', 'pédale cinq': 'mark ped 5'
    , 'degré trois': 'mark deg 3', 'cercle': 'mark cir', 'forme section': 'mark frm sec', 'mise en page saut de page': 'mark lay pag'
  }
  for ( const [said, m] of Object.entries(cases) ) assert.equal(brief(parseCommand(said)), m, said)
  // Type sans valeur : complété (« accord » puis « fa ») ou demandé
  assert.equal(parseCommand('accord').open, true)
  assert.equal(parseCommand('harmonie').open, true)
  // (« motif » n'attend rien : marque créée, ouverte en édition)
  assert.equal(parseCommand('motif').open, undefined)
  assert.equal(parseCommand('type texte').open, true, 'sous-type attendu')
  assert.equal(parseCommand('cadence').open, true, 'sous-type attendu')
  assert.equal(parseCommand('cercle').open, undefined)
  assert.equal(parseCommand('fa').open, undefined)
})

test('commande : note de texte, lettre ou numéro (#483)', () => {
  assert.equal(brief(parseCommand('note de texte lettre')), 'mark ntx l')
  assert.equal(brief(parseCommand('note de texte numéro')), 'mark ntx n')
  assert.equal(brief(parseCommand('mesure douze note de texte lettre')), 'mark ntx l 12:debut')
  assert.equal(parseCommand('note de texte').open, true, 'sous-type attendu')
  assert.equal(parseCommand('note de'), 'partial', '« note de » : suite attendue')
  assert.equal(brief(parseCommand('note de passage')), 'mark not np', 'note de passage inchangée')
  const phrases = commandPhrases(10)
  for ( const p of ['note de texte', 'note de texte lettre', 'note de texte numéro'] ) assert.ok(phrases.includes(p), p)
})

test('commande : mesure, emplacement, autres commandes', () => {
  assert.equal(brief(parseCommand('mesure vingt trois fin de partie')), 'mark frm prtz 23:debut')
  assert.equal(brief(parseCommand('Mesure 12, milieu, note de passage chromatique')), 'mark not pc 12:milieu')
  assert.equal(brief(parseCommand('mesure quatre vingt dix sept trois quarts tonique')), 'mark har I 97:trois-quarts')
  assert.equal(brief(parseCommand('mesure douze fin fa')), 'mark acc F 12:fin')
  assert.equal(brief(parseCommand('mesure cent quart accord do')), 'mark acc C 100:quart')
  assert.equal(brief(parseCommand('aller à la mesure cent douze')), 'goto 112')
  assert.equal(brief(parseCommand('aller mesure trois')), 'goto 3')
  assert.equal(brief(parseCommand('diviser la fenêtre')), 'split')
  assert.equal(brief(parseCommand('supprimer')), 'delete')
  assert.equal(brief(parseCommand('annuler')), 'undo')
  assert.equal(brief(parseCommand('annuler la commande')), 'cancel')
  assert.equal(parseCommand('annuler la'), 'partial')
  assert.equal(parseCommand('supprimer tout'), null)
})

test('commande : début de commande (la suite peut venir) ou inconnue', () => {
  for ( const said of ['mesure', 'mesure douze', 'mesure douze fin', 'aller', 'aller à la mesure', 'diviser la', 'sous', 'cinq de', 'do sur', 'note de', 'fin', 'modulation en', 'type'] ) {
    assert.equal(parseCommand(said), 'partial', said)
  }
  for ( const said of ['', 'bonjour', 'fa machin', 'diviser le monde', 'aller au lit', 'tonique tonique', 'tonique renversement', 'sensible'] ) assert.equal(parseCommand(said), null, said)
})

test('nombres dits ↔ écrits (1 à 999)', () => {
  for ( let n = 1 ; n <= 999 ; ++n ) assert.equal(readNumber(wordsOf(spellNumber(n)), 0).value, n, spellNumber(n))
  assert.equal(spellNumber(71), 'soixante et onze')
  assert.equal(spellNumber(80), 'quatre vingts')
  assert.equal(readNumber(wordsOf('vingt-trois'), 0).value, 23)
  assert.equal(readNumber(['12'], 0).value, 12)
})

test('mots absents du modèle : suites de remplacement', () => {
  assert.deepEqual(wordsOf('cadence plat gale'), ['cadence', 'plagale'])
  assert.deepEqual(wordsOf('apo ja ture chromatique'), ['appogiature', 'chromatique'])
  assert.deepEqual(wordsOf('anna cruz'), ['anacrouse'])
  assert.deepEqual(wordsOf('médian'), ['médiante'])
  assert.deepEqual(wordsOf('cadence fauré haine'), ['cadence', 'fauréenne'])
  for ( const [, w] of ALIASES ) assert.ok(!COMMAND_WORDS.includes(w), `${w} : hors grammaire`)
})

test('grammaire : phrases des commandes, mots connus seulement', () => {
  const phrases = commandPhrases()
  const words = new Set(phrases.flatMap(p => p.split(' ')))
  for ( const w of words ) assert.ok(COMMAND_WORDS.includes(w), w)
  for ( const p of ['fa septième', 'tonique quarte et sixte', 'mesure vingt trois', 'aller à la mesure douze', 'diviser la fenêtre', 'cadence plat gale', 'fin de partie'] ) {
    assert.ok(phrases.includes(p), p)
  }
  // Phrases de plus de deux mots : toutes des commandes (ou débuts)
  const bad = phrases.filter(p => p.split(' ').length > 2 && !/^(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|vingts|trente|quarante|cinquante|soixante|cent|cents|début|fin|milieu|quart|quarts) /.test(p) && !parseCommand(p))
  assert.deepEqual(bad, [])
})

test('micro qui ne transmet rien : signalé une fois au bout de 3 s de son nul ; le moindre son arrête la surveillance', async () => {
  const { silenceWatch } = await import('../../renderer/js/lib/voiceSilence.js')
  const zero = new Float32Array(1000), son = Float32Array.from({length: 1000}, (_, i) => i == 500 ? 0.001 : 0)
  let w = silenceWatch(1000, 3)
  assert.equal(w(zero), false) ; assert.equal(w(zero), false) ; assert.equal(w(zero), true, '3 s de son nul')
  assert.equal(w(zero), false, 'une seule fois')
  w.reset() ; w(zero) ; w(zero)
  assert.equal(w(zero), true, 'relancée (micro rouvert)')
  w = silenceWatch(1000, 3)
  w(zero) ; w(son)
  for ( let i = 0 ; i < 10 ; ++i ) assert.equal(w(zero), false, 'micro qui transmet : jamais signalé')
})

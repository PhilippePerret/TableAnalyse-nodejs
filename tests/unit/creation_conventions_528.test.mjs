// Création d'une analyse : conventions choisies écrites dans ses
// préférences (#528)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeConventions } from '../../main/conventions.js'
import { dumpYAML } from '../../main/yaml.js'
import { loadYAML } from '../../main/yaml.js'

test('conventions : notation et convention verrouillées, chiffrage propre à l’analyse', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-528-'))
  try {
    const file = path.join(folder, 'preferences.yaml')
    fs.writeFileSync(file, dumpYAML({_locked: ['lock_systems'], lock_systems: true}))
    writeConventions(file, {notation_input: 'it', notation_display: 'us', chord_convention: 'minor', harmony_system: 'figured'})
    const prefs = loadYAML(file, {})
    assert.equal(prefs.notation_input, 'it')
    assert.equal(prefs.notation_display, 'us')
    assert.equal(prefs.chord_convention, 'minor')
    assert.equal(prefs.harmony_system, 'figured')
    assert.deepEqual([...prefs._locked].sort(), ['chord_convention', 'lock_systems', 'notation_display', 'notation_input'])
    assert.equal(prefs.lock_systems, true, 'autres réglages gardés')
  } finally { fs.rmSync(folder, {recursive: true, force: true}) }
})


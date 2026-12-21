import { loadYAML, writeYAML } from './yaml.js'

// Conventions de l'analyse (#528) : saisie et affichage des notes,
// convention majuscules / minuscules (verrouillées pour l'analyse),
// chiffrage des accords (réglage de l'analyse)
const CONVENTION_KEYS = ['notation_input', 'notation_display', 'chord_convention', 'harmony_system']
const ANALYSE_KEYS = ['harmony_system']
export function writeConventions(prefsPath, conventions){
  const prefs = loadYAML(prefsPath, {}) || {}
  const locked = new Set(prefs._locked || [])
  CONVENTION_KEYS.forEach(k => {
    if ( !conventions[k] ) return
    prefs[k] = String(conventions[k])
    ANALYSE_KEYS.includes(k) || locked.add(k)
  })
  prefs._locked = [...locked]
  writeYAML(prefsPath, prefs)
}

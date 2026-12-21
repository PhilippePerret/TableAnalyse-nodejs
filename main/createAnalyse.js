/**
 * Création d'une nouvelle analyse.
 */
import fs from 'node:fs'
import path from 'node:path'
import { Analyse, MEASURES_FILE, isSystemImage } from './Analyse.js'
import { APP_FOLDER, ASSETS_FOLDER } from './paths.js'
import { t } from './i18n.js'
import { writeConventions } from './conventions.js'

/**
 * Erreur (message) du dossier +folder+ et du nom +id+ du dossier d'une
 * nouvelle analyse, ou null s'ils conviennent.
 * +useExisting+ : le dossier +id+ existant (qui n'est pas une analyse)
 * devient le dossier de l'analyse (#432)
 */
export function newAnalyseError(folder, id, useExisting = false){
  if ( !folder ) return t('errors.creation.folder_required')
  if ( path.resolve(folder) == APP_FOLDER ) return t('errors.creation.folder_is_app')
  if ( !fs.existsSync(folder) ) return t('errors.creation.folder_not_found', {folder})
  id = id || ''
  if ( id == '' || id.replace(/[a-zA-Z0-9_\-]/g, '') != '' ) return t('errors.creation.invalid_id', {id})
  if ( fs.existsSync(path.join(folder, id)) && !(useExisting && canUseExistingFolder(folder, id)) ) return t('errors.creation.already_exists', {id, folder})
  return null
}

/**
 * true si le dossier +id+ existe dans +folder+ et peut devenir le
 * dossier de la nouvelle analyse : dossier qui n'est pas déjà une
 * analyse (#432)
 */
export function canUseExistingFolder(folder, id){
  const p = path.join(folder, id || '')
  try {
    return !!id && fs.statSync(p).isDirectory() && !Analyse.isConform(p)
  } catch(err) {
    return false
  }
}

function checkData(data){
  const error = newAnalyseError(data.folder, data.analyse_id, !!data.use_existing)
  if ( error ) throw new Error(error)
}

/**
 * Copie les images de systèmes du dossier +source+ (if any) dans le
 * dossier des systèmes de l'analyse, ainsi que les numéros de mesure
 * produits par la découpe.
 */
function copySystems(source, systemsFolder){
  if ( !source || !fs.existsSync(source) ) return
  fs.readdirSync(source).filter(name => isSystemImage(name) || name == MEASURES_FILE).forEach(name => {
    fs.copyFileSync(path.join(source, name), path.join(systemsFolder, name))
  })
}

/**
 * @return {Analyse} la nouvelle analyse
 */
export function createAnalyse(data, appVersion){
  checkData(data)
  const analysePath = path.join(data.folder, data.analyse_id)
  const analyse = initAnalyse(analysePath, data, appVersion)
  // Partition du morceau (PDF), gardée dans le dossier de l'analyse (sauf
  // si elle s'y trouve déjà, #432)
  const scoreDest = data.score && path.join(analysePath, path.basename(data.score))
  scoreDest && path.resolve(data.score) != path.resolve(scoreDest) && fs.copyFileSync(data.score, scoreDest)
  return analyse
}

/**
 * Analyse créée dans le dossier +folder+ lui-même, qui contient déjà sa
 * partition (PDF) ou ses images de systèmes (#230)
 * @return {Analyse}
 */
export function createAnalyseHere(folder, appVersion){
  return initAnalyse(folder, {folder: path.dirname(folder), analyse_id: path.basename(folder)}, appVersion)
}

function initAnalyse(analysePath, data, appVersion){
  const analyse = new Analyse(analysePath)
  fs.mkdirSync(analyse.systemsFolder, {recursive: true})
  copySystems(data.systems_source, analyse.systemsFolder)

  fs.existsSync(analyse.preferencesPath) || fs.copyFileSync(path.join(ASSETS_FOLDER, 'models', 'preferences.yaml'), analyse.preferencesPath)
  // Conventions choisies à la création (#528) : propres à l'analyse
  // (chiffrage des accords) ou fixées pour elle (cadenas)
  data.conventions && writeConventions(analyse.preferencesPath, data.conventions)

  const now = Math.round(Date.now() / 1000)
  // (dossier qui avait déjà des infos : elles sont gardées)
  const previous = fs.existsSync(analyse.infosPath) ? analyse.infos : {}
  analyse.infos = Object.assign({
      piece_title:    data.piece_title   || ''
    , composer:       data.composer      || ''
    , analyse_title:  data.analyse_title || ''
    , analyse_id:     data.analyse_id
    , folder:         data.folder
    , analyst:        data.analyst       || ''
    , systems:        analyse.layoutSystems()
    , created_at:     now
    , updated_at:     now
    , app_version:    appVersion
  }, previous, {systems: analyse.layoutSystems(), updated_at: now})
  analyse.saveInfos()

  if ( !fs.existsSync(analyse.tagsPath) ) {
    analyse.tags = []
    analyse.saveTags()
  }
  return analyse
}


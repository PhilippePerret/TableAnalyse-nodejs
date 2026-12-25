/**
 * ScoreAnalyse — processus principal Electron.
 *
 * Lancement :  npm start [-- <dossier analyse>]
 *
 * Analyse ouverte au démarrage (ordre de précédence) :
 *   1. le dossier d'analyse passé en argument,
 *   2. la dernière analyse ouverte,
 *   3. aucune (utiliser le menu Analyse).
 */
import fs from 'node:fs'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { AsyncLocalStorage } from 'node:async_hooks'
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, screen, shell, systemPreferences, WebContentsView } from 'electron'
import { Analyse, isSystemImage } from './Analyse.js'
import { AppPrefs } from './AppPrefs.js'
import { createAnalyse, createAnalyseHere, newAnalyseError, canUseExistingFolder } from './createAnalyse.js'
import { exportToHtml } from './exportHtml.js'
import { exportToPdf, exportToSvg } from './exportPdfSvg.js'
import { findGhostscript, setGhostscriptMissingForTests } from './pdfReduce.js'
import { buildQuickScore, previewQuickScore, setLilypondMissingForTests } from './quickScore.js'
import { runCutter } from './cutter/runCutter.js'
import { Partage } from './Partage.js'
import { loadYAML, writeYAML } from './yaml.js'
import { APP_FOLDER, ASSETS_FOLDER, RENDERER_FOLDER } from './paths.js'
import { locale, t, LANGUAGES, currentLang } from './i18n.js'
import { checkVersion, forceLatestVersion, DOWNLOAD_PAGE } from './versionCheck.js'
import { COPYRIGHT } from './copyright.js'
import { ensureModel, hasModel } from './voice.js'

const SMOKE = !!process.env.SA_SMOKE // lancement de contrôle, sans fenêtre visible

const APP_VERSION = (() => {
  try { return fs.readFileSync(path.join(APP_FOLDER, 'VERSION'), 'utf8').trim() } catch(err) { return '' }
})()

const MIME_TYPES = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css'
  , '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png'
  , '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp'
  , '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2'
}

// Nom de l'application (sinon « Electron » en développement). Le
// dossier des données utilisateur (prefs.json) est conservé.
// Lancement de contrôle : dossier temporaire, pour ne jamais toucher aux
// données de l'application (dernière analyse ouverte, etc.)
// (tests : dossier donné par le lanceur, gardé entre les phases d'un test)
const USER_DATA_FOLDER = SMOKE
  ? (process.env.SA_SMOKE_USERDATA ? (fs.mkdirSync(process.env.SA_SMOKE_USERDATA, {recursive: true}), process.env.SA_SMOKE_USERDATA) : fs.mkdtempSync(path.join(os.tmpdir(), 'score-analyse-smoke-')))
  : path.join(app.getPath('appData'), 'ScoreAnalyse')
app.setPath('userData', USER_DATA_FOLDER)
app.setName(t('ui.app.name'))
app.setAboutPanelOptions({applicationName: t('ui.app.name'), applicationVersion: APP_VERSION, copyright: COPYRIGHT})

let testUseExistingAnswer = null  // tests : réponse à « dossier existant » (#432)
// Raccourci affiché de « Scinder la fenêtre » (« ⌘/ » sur tout clavier,
// calculé par le renderer, #252)
let splitAccel  = 'CmdOrCtrl+/'
let titlebarHeight = 29   // hauteur (px de la page) de la bande supérieure de la page (cf. layoutSplit)

/* --- Fenêtres (#515) ---
 * Plusieurs fenêtres, chacune avec son analyse. Tout ce qui est propre à
 * une fenêtre est dans son contexte (WinContext) ; W() donne le contexte
 * de la fenêtre concernée : celle qui envoie la requête (IPC, cf.
 * handle), celle dont vient un évènement (cf. inWin), sinon la dernière
 * active (menus, raccourcis).
 */
class WinContext {
  constructor(){
    this.window       = null
    this.current      = null    // {Analyse} analyse de la fenêtre
    this.editing      = false   // analyse modifiable ici (autres fenêtres sur la même : lecture seule, cf. lockedHere, #534)
    this.closeAllowed = false
    this.closeTimer   = null
    this.justCut      = false   // la partition vient d'être découpée (message au rechargement)
    this.formShown    = false   // menu « Forme > Voir la forme » coché
    this.formEnabled  = false   // menu « Voir la forme » accessible (bornes de forme, #373)
    this.variableNames = {general: [], custom: [], motifs: []} // menu « Outils > Variable »
    this.dynamicMenus = []      // menus « Options », « Marque »… décrits par le renderer (MenusBar.js)
    this.split        = null    // fenêtre scindée : {view, bar, ratio, dragging} (cf. openSplit)
    this.fitZoom      = 1       // zoom qui fait tenir les systèmes dans la fenêtre (cf. window:fitWidth)
    this.userZoom     = 1       // zoom choisi (menu « Fenêtre > Zoom », cf. changeZoom)
    // Nombre de marques sélectionnées (couper, copier) et copiées
    // (coller), cf. renderer MarksClipboard
    this.marksCount   = {cut: 0, copy: 0, paste: 0}
    // Portions de la forme (menu « Forme > Aller à la portion », #354)
    this.formPortions = []
  }
}
const winStore = new AsyncLocalStorage()
const contexts = []
const NO_WINDOW = new WinContext()
let lastFocused = null
const alive = c => c && c.window && !c.window.isDestroyed()
function W(){
  const c = winStore.getStore()
  if ( c ) return c
  if ( alive(lastFocused) ) return lastFocused
  return contexts.find(alive) || NO_WINDOW
}
// +fn+ exécutée dans le contexte de +ctx+
const inWin = (ctx, fn) => (...args) => winStore.run(ctx, () => fn(...args))
// Contexte de la fenêtre dont vient +sender+ (webContents : page de la
// fenêtre ou vue du bas de la fenêtre scindée)
function ctxOfSender(sender){
  return contexts.find(c => alive(c) && (c.window.webContents === sender || (c.split && (c.split.view.webContents === sender || c.split.bar.webContents === sender)))) || null
}
// Contexte d'une autre fenêtre où l'analyse de dossier +folder+ est
// ouverte (celle où elle est modifiable, s'il y en a une)
function ctxWithAnalyse(folder, except){
  const list = ctxsWithAnalyse(folder, except)
  return list.find(c => c.editing) || list[0] || null
}
function ctxsWithAnalyse(folder, except){
  const p = folder && path.resolve(folder)
  return contexts.filter(c => c !== except && alive(c) && c.current && path.resolve(c.current.path) == p)
}
// Analyse de la fenêtre +ctx+ modifiable dans une autre fenêtre : lecture
// seule, rien d'enregistré (#534)
function lockedHere(ctx = W()){
  return !!(ctx && ctx.current && !ctx.editing)
}
// Plus aucune fenêtre où l'analyse +folder+ est modifiable : bouton
// « Débloquer » dans les fenêtres où elle est bloquée (#534)
function offerUnlock(folder){
  if ( !folder ) return
  const list = ctxsWithAnalyse(folder)
  if ( list.some(c => c.editing) ) return
  list.forEach(c => c.window.webContents.send('analyse:unlockable', true))
}
// Analyse de la fenêtre courante débloquée : modifiable ici, rechargée ;
// bouton « Débloquer » retiré des autres fenêtres (#534)
function unlockCurrent(){
  const ctx = W()
  if ( !ctx.current || ctx.editing ) return
  if ( ctxsWithAnalyse(ctx.current.path, ctx).some(c => c.editing) ) return
  ctx.editing = true
  ctxsWithAnalyse(ctx.current.path, ctx).forEach(c => c.window.webContents.send('analyse:unlockable', false))
  ctx.window.webContents.reload()
}
// Requêtes qui écrivent dans le dossier de l'analyse : ignorées dans une
// fenêtre en lecture seule (#534)
const LOCKED_IGNORED = /^(analyse:save|analyse:chooseLogo|analyse:cutScore|history:append|history:save|extract:save)/

protocol.registerSchemesAsPrivileged([{
  scheme: 'sa',
  privileges: {standard: true, secure: true, supportFetchAPI: true, corsEnabled: true}
}])

/* --- Analyse courante --- */

function setCurrent(folder){
  // (analyse déjà ouverte dans une autre fenêtre : lecture seule, #534)
  const wasPartage = inPartage()
  const old = W().current && W().current.path
  const same = folder && old && path.resolve(old) == path.resolve(folder)
  const wasEditing = W().editing
  W().current = folder ? new Analyse(folder) : null
  if ( !same ) {
    W().editing = !!folder && !ctxsWithAnalyse(folder, W()).some(c => c.editing)
    wasEditing && offerUnlock(old)
  }
  if ( W().current ) {
    AppPrefs.set({last_analyse_path: W().current.path})
    addRecentAnalyse(W().current.path)
  }
  wasPartage && Partage.onCurrentChanged(W().current && W().current.path)
  updateMenu()
}

/* --- Analyses récentes (#318) --- */

const MAX_RECENT = 10

// Analyses récentes existantes, la plus récente en premier ; celles qui
// n'existent plus sont retirées de la liste enregistrée
function recentAnalyses(){
  const list = Array.isArray(AppPrefs.get('recent_analyses')) ? AppPrefs.get('recent_analyses') : []
  const existing = list.filter(p => typeof p == 'string' && Analyse.isConform(p))
  existing.length != list.length && AppPrefs.set({recent_analyses: existing})
  return existing
}

function addRecentAnalyse(folder){
  const p = path.resolve(folder)
  AppPrefs.set({recent_analyses: [p, ...recentAnalyses().filter(r => r != p)].slice(0, MAX_RECENT)})
  Menu.getApplicationMenu() && buildMenu()
}

// Analyses épinglées (#511), dans l'ordre d'épinglage ; celles qui
// n'existent plus sont retirées
function pinnedAnalyses(){
  const list = Array.isArray(AppPrefs.get('pinned_analyses')) ? AppPrefs.get('pinned_analyses') : []
  const existing = list.filter(p => typeof p == 'string' && Analyse.isConform(p))
  existing.length != list.length && AppPrefs.set({pinned_analyses: existing})
  return existing
}

function isPinned(folder){
  return !!folder && pinnedAnalyses().includes(path.resolve(folder))
}

// Épingle (+pin+ vrai) ou désépingle l'analyse courante
function pinCurrent(pin){
  if ( !W().current ) return
  const p = path.resolve(W().current.path)
  const others = pinnedAnalyses().filter(r => r != p)
  AppPrefs.set({pinned_analyses: pin ? [...others, p] : others})
  buildMenu()
}

// Ancien chemin épinglé remplacé par le nouveau (dossier renommé)
function movePinned(old, moved){
  const list = Array.isArray(AppPrefs.get('pinned_analyses')) ? AppPrefs.get('pinned_analyses') : []
  const o = path.resolve(old)
  list.includes(o) && AppPrefs.set({pinned_analyses: list.map(p => p == o ? path.resolve(moved) : p)})
}

// Sous-menu « Analyses récentes » (chemins) : les épinglées (#511) en
// haut, puis les récentes ; choisie : ouverte par le renderer, après
// enregistrement de l'analyse courante
function recentItem(){
  const pinned = pinnedAnalyses()
  const list = recentAnalyses().filter(p => !pinned.includes(p))
  const item = {label: t('ui.menu.recent_analyses'), id: 'recentAnalyses'}
  if ( !pinned.length && !list.length ) return Object.assign(item, {enabled: false})
  const entry = (p, pin) => ({label: (pin ? '📌 ' : '') + recentLabel(p), click: () => W().window && W().window.webContents.send('menu:openRecent', p)})
  // (titre « Analyses épinglées » toujours présent, même sans épinglée)
  const submenu = [{label: t('ui.menu.pinned_analyses'), enabled: false}, ...pinned.map(p => entry(p, true))]
  list.length && submenu.push({type: 'separator'}, {label: t('ui.menu.recent_analyses'), enabled: false}, ...list.map(p => entry(p, false)))
  return Object.assign(item, {submenu})
}

// « <nom du dossier>  <dossier parent> », le dossier de l'utilisateur
// remplacé par « ~ »
function recentLabel(p){
  const home = os.homedir()
  let dir = path.dirname(p)
  if ( dir == home || dir.startsWith(home + path.sep) ) dir = '~' + dir.slice(home.length)
  return `${path.basename(p)}  ${dir}`
}

// Fichier de l'analyse courante écrit : envoyé aux spectateurs (partage)
function written(){
  W().current && Partage.changed(W().current.path)
}

function findStartAnalyse(){
  const args = process.argv.slice(app.isPackaged ? 1 : 2)
  for ( const arg of args ) {
    if ( arg.startsWith('-') ) continue
    const folder = path.resolve(arg)
    if ( Analyse.isConform(folder) ) return folder
  }
  const last = AppPrefs.get('last_analyse_path')
  if ( AppPrefs.get('load_last_analyse') && last && Analyse.isConform(last) ) return last
  return null
}

function requireCurrent(){
  if ( !W().current ) throw new Error(t('errors.no_analyse_open'))
  locateCurrent()
  return W().current
}

/**
 * Dossier de l'analyse courante renommé pendant qu'elle est ouverte
 * (#320) : retrouvé à côté, il devient le chemin de l'analyse partout
 * (infos, dernière analyse, analyses récentes, partage, renderer) ;
 * introuvable : erreur
 */
function locateCurrent(){
  if ( !W().current || fs.existsSync(W().current.path) ) return W().current
  const moved = W().current.findMoved()
  if ( !moved ) throw new Error(t('errors.analyse_folder_missing', {path: W().current.path}))
  const old = W().current.path
  W().current.path = moved
  W().current.fixLocation()
  AppPrefs.set({last_analyse_path: moved})
  movePinned(old, moved)
  // (l'ancien chemin a pu déjà être retiré de la liste : disparu)
  addRecentAnalyse(moved)
  Partage.onCurrentMoved(old, moved)
  W().window && W().window.webContents.send('analyse:moved', {path: moved, infos: W().current.infos})
  return W().current
}

/* --- Protocole sa:// ---
 *   sa://app/analyse/<chemin>  → fichier dans le dossier de l'analyse courante
 *   sa://app/assets/<chemin>   → fichier dans le dossier assets
 *   sa://app/<chemin>          → fichier du renderer
 */
function resolveRequestPath(url){
  const pathname = decodeURIComponent(new URL(url).pathname)
  let root, rel
  if ( pathname.startsWith('/analyse/') ) {
    // (fenêtre de la page : d'après le nom d'hôte, cf. freeHost, #515)
    const host = new URL(url).host
    const ctx = contexts.find(c => alive(c) && (c.host == host || c.viewerHost == host))
    if ( !ctx || !ctx.current ) return null
    try { winStore.run(ctx, locateCurrent) } catch(err) {}
    root = ctx.current.path ; rel = pathname.substring('/analyse/'.length)
  } else if ( pathname.startsWith('/assets/') ) {
    root = ASSETS_FOLDER ; rel = pathname.substring('/assets/'.length)
  } else if ( pathname.startsWith('/voice/') ) {
    // Modèle de la commande vocale (données de l'application)
    root = path.join(app.getPath('userData'), 'voice') ; rel = pathname.substring('/voice/'.length)
  } else {
    root = RENDERER_FOLDER ; rel = pathname.substring(1)
  }
  const full = path.resolve(root, rel)
  return full.startsWith(path.resolve(root) + path.sep) ? full : null
}

function registerProtocol(){
  protocol.handle('sa', async (request) => {
    const file = resolveRequestPath(request.url)
    if ( !file ) return new Response('Forbidden', {status: 403})
    try {
      const buffer = await fs.promises.readFile(file)
      const type = MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream'
      return new Response(buffer, {headers: {'content-type': type, 'cache-control': 'no-store'}})
    } catch(err) {
      return new Response('Not found', {status: 404})
    }
  })
}

/* --- Fenêtre --- */

// Nom d'hôte des pages d'une fenêtre (sa://<hôte>/…) : il dit à quelle
// fenêtre, donc à quelle analyse, s'adresse une requête du protocole
// (cf. resolveRequestPath). Première fenêtre : « app » (données de la
// page — position des panneaux… — inchangées) ; les suivantes : app2…
function freeHost(){
  for ( let n = 1 ; ; ++n ) {
    const h = n == 1 ? 'app' : `app${n}`
    if ( !contexts.some(c => alive(c) && c.host == h) ) return h
  }
}

/**
 * Nouvelle fenêtre (« Analyse > Nouvelle table d'analyse », #515), avec
 * l'analyse de dossier +folder+ (ou aucune)
 */
function createWindow(folder){
  const ctx = new WinContext()
  ctx.host = freeHost()
  ctx.viewerHost = ctx.host == 'app' ? 'viewer' : ctx.host.replace('app', 'viewer')
  contexts.push(ctx)
  winStore.run(ctx, () => buildWindow(ctx, folder))
  return ctx
}
function buildWindow(ctx, folder){
  setCurrent(folder)
  // (nouvelle fenêtre : un peu décalée de la fenêtre active)
  const other = contexts.find(c => c !== ctx && alive(c))
  const pos = other ? (([x, y]) => ({x: x + 30, y: y + 30}))(other.window.getPosition()) : {}
  W().window = new BrowserWindow({
      ...pos,
      width:  1400
    , height: 1000
    , show:   !SMOKE || !!process.env.SA_SMOKE_SHOW
    , title:  t('ui.app.untitled')   // nom de la fenêtre (listes de capture : OBS…)
    // macOS : bande supérieure dessinée par la page (#titlebar), avec les
    // boutons de la fenêtre du système. Windows, Linux : barre de titre
    // du système, sans laquelle la barre des menus n'est pas affichée
    // (boutons centrés dans la bande de 28 px, à la même distance du bord
    // gauche que du bord haut, #523)
    , ...(process.platform == 'darwin' ? {titleBarStyle: 'hidden', trafficLightPosition: {x: 10, y: 8}} : {})
    , icon:   path.join(ASSETS_FOLDER, 'icons', 'icon.png')
    , webPreferences: {
          preload:          path.join(APP_FOLDER, 'main', 'preload.cjs')
        , contextIsolation: true
        , nodeIntegration:  false
        , sandbox:          true
      }
  })
  const win = W().window
  win.loadURL(`sa://${ctx.host}/index.html`)
  // Barre de titre sans titre (le <title> de la page ne s'y affiche pas)
  win.on('page-title-updated', (e) => e.preventDefault())

  win.on('close', inWin(ctx, (e) => {
    if ( W().closeAllowed || SMOKE ) return
    e.preventDefault()
    W().window.webContents.send('app:will-close')
    // Sécurité : si le renderer ne répond pas, on ferme quand même
    clearTimeout(W().closeTimer)
    W().closeTimer = setTimeout(() => { W().closeAllowed = true ; W().window && W().window.close() }, 5000)
  }))
  win.on('closed', () => {
    const folder = ctx.editing && ctx.current && ctx.current.path
    ctx.window = null ; ctx.split = null ; ctx.current = null ; ctx.editing = false
    contexts.splice(contexts.indexOf(ctx), 1)
    // (analyse modifiable ici : « Débloquer » dans les autres fenêtres, #534)
    offerUnlock(folder)
    lastFocused === ctx && (lastFocused = null)
    // (fenêtre cachée de la commande vocale : fermée avec la dernière)
    !contexts.some(alive) && voiceWindow && !voiceWindow.isDestroyed() && voiceWindow.close()
    contexts.some(alive) && buildMenu()
  })
  // Fenêtre active : les menus sont les siens
  win.on('focus', inWin(ctx, () => { lastFocused = ctx ; buildMenu() }))
  lastFocused = ctx
  // Fenêtre scindée : vues replacées ; refermée au rechargement de la
  // page (autre analyse, rechargement…)
  win.on('resize', inWin(ctx, layoutSplit))
  // Spectateur d'un partage : même partie de l'analyse que l'analyste
  win.on('resize', inWin(ctx, () => Partage.applyView()))
  win.webContents.on('did-start-loading', inWin(ctx, () => W().split && closeSplit()))

  if ( SMOKE ) {
    win.webContents.on('console-message', (e) => {
      console.log(`[renderer:${e.level}] ${e.message}  (${e.sourceId}:${e.lineNumber})`)
    })
  }
  // (script, capture et arrêt : première fenêtre seulement, #515)
  if ( SMOKE && ctx.host == 'app' ) {
    // Script de contrôle éventuel, joué dans le renderer après chargement
    if ( process.env.SA_SMOKE_JS ) {
      win.webContents.on('did-finish-load', () => {
        setTimeout(() => {
          win.webContents.executeJavaScript(fs.readFileSync(process.env.SA_SMOKE_JS, 'utf8'))
            .catch(err => console.log('[smoke] ERREUR', err.message))
        }, 1500)
      })
    }
    const duree = Number(process.env.SA_SMOKE) * 1000 || 6000
    // Capture de la fenêtre (PNG) juste avant l'arrêt
    process.env.SA_SMOKE_SHOT && setTimeout(() => {
      win.webContents.capturePage()
        .then(img => fs.writeFileSync(process.env.SA_SMOKE_SHOT, img.toPNG()))
        .catch(err => console.log('[smoke] ERREUR capture', err.message))
      // Fenêtre scindée : vue du bas dans <capture>-bas.png
      ctx.split && ctx.split.view.webContents.capturePage()
        .then(img => fs.writeFileSync(process.env.SA_SMOKE_SHOT.replace(/(\.png)?$/, '-bas.png'), img.toPNG()))
        .catch(err => console.log('[smoke] ERREUR capture', err.message))
    }, duree - 800)
    setTimeout(() => exitSmoke(0), duree)
  }
}

/* --- Zoom --- */

/**
 * Zoom de l'affichage de l'analyse (vue d'édition) : zoom qui fait
 * tenir les systèmes dans la fenêtre × zoom choisi (menu « Fenêtre >
 * Zoom »). La page garde la taille de ses éléments d'interface
 * (--ui-zoom, cf. renderer App.js). La vue de visualisation de la
 * fenêtre scindée garde son propre zoom (VIEWER_ZOOM).
 */
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
function applyZoom(){
  if ( !W().window ) return 1
  if ( spectatorHere() ) return W().window.webContents.getZoomFactor()
  const zoom = W().fitZoom * W().userZoom
  W().window.webContents.setZoomFactor(zoom)
  W().split && W().split.view.webContents.setZoomFactor(W().fitZoom * VIEWER_ZOOM)
  W().window.webContents.send('window:zoom', {zoom, userZoom: W().userZoom})
  layoutSplit()
  return zoom
}
// +sens+ : 1 (augmenter) ou -1 (diminuer)
function changeZoom(sens){
  const i = ZOOM_STEPS.findIndex(z => Math.abs(z - W().userZoom) < 0.001)
  const next = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, (i < 0 ? ZOOM_STEPS.indexOf(1) : i) + sens))]
  if ( next == W().userZoom ) return
  W().userZoom = next
  applyZoom()
  // Gardé avec l'analyse
  W().current && W().current.saveZoom(W().userZoom)
}

/* --- Fenêtre scindée --- */

/**
 * « Scinder la fenêtre » : au-dessus de la page de l'application (vue
 * d'édition, en bas), une vue de visualisation de l'analyse enregistrée
 * (index.html?mirror=1&measure=N, cf. renderer Split.js), séparée par
 * une barre que l'on déplace (splitter.html). Aucune synchronisation :
 * la vue de visualisation se recharge par son bouton « Actualiser ».
 */
const SPLIT_BAR = 6
// Zoom de la vue de visualisation par rapport à la vue d'édition (dézoomée)
const VIEWER_ZOOM = 0.75
// Ouverture (+measure+ : numéro de la mesure à afficher en haut) ou
// fermeture
function toggleSplit(measure){
  W().split ? closeSplit() : openSplit(measure)
}
// Menu « Fenêtre > Scinder la fenêtre » : l'ouverture passe par la page
// (demande du numéro de mesure, cf. Split.toggle)
function menuToggleSplit(){
  W().split ? closeSplit() : (W().window && W().window.webContents.send('menu', 'toggleSplit'))
}
function openSplit(measure){
  if ( !W().current || !W().window ) return
  const webPreferences = {
      preload:          path.join(APP_FOLDER, 'main', 'preload.cjs')
    , contextIsolation: true
    , nodeIntegration:  false
    , sandbox:          true
  }
  const view = new WebContentsView({webPreferences})
  const bar  = new WebContentsView({webPreferences})
  bar.setBackgroundColor('#00000000')
  W().window.contentView.addChildView(view)
  W().window.contentView.addChildView(bar)
  // Le focus reste à la vue d'édition (p.e. pour refermer aussitôt
  // avec le même raccourci)
  const keepFocus = () => W().window && W().window.webContents.focus()
  ;[view, bar].forEach(v => ['focus', 'did-finish-load'].forEach(ev => v.webContents.on(ev, keepFocus)))
  SMOKE && view.webContents.on('console-message', (e) => console.log(`[mirror:${e.level}] ${e.message}  (${e.sourceId}:${e.lineNumber})`))
  // Lancement de contrôle : script joué dans la vue de visualisation
  SMOKE && process.env.SA_SMOKE_MIRROR_JS && view.webContents.on('did-finish-load', () => {
    setTimeout(() => view.webContents.executeJavaScript(fs.readFileSync(process.env.SA_SMOKE_MIRROR_JS, 'utf8')).catch(err => console.log('[smoke] ERREUR', err.message)), 1500)
  })
  view.webContents.setZoomFactor(W().fitZoom * VIEWER_ZOOM)
  // (autre hôte que la vue d'édition : zoom propre, cf. VIEWER_ZOOM)
  view.webContents.loadURL(`sa://${W().viewerHost || 'viewer'}/index.html?mirror=1` + (measure ? `&measure=${Number(measure)}` : ''))
  bar.webContents.loadURL(`sa://${W().host || 'app'}/splitter.html`)
  // Vue d'édition plus grande
  W().split = {view, bar, ratio: 0.48, dragging: false}
  layoutSplit()
  sendSplitState()
  keepFocus()
}
function closeSplit(){
  if ( !W().split ) return
  const {view, bar} = W().split
  W().split = null
  if ( W().window ) {
    W().window.contentView.removeChildView(view)
    W().window.contentView.removeChildView(bar)
  }
  view.webContents.close()
  bar.webContents.close()
  W().window && W().window.webContents.send('split:inset', {inset: 0, zoom: 1})
  sendSplitState()
}
// Vue de visualisation (sous la bande supérieure de la page) et barre
// placées selon split.ratio ; la page réserve en haut la place cachée
function layoutSplit(){
  if ( !W().split || !W().window ) return
  const {width, height} = W().window.getContentBounds()
  const zoom = W().window.webContents.getZoomFactor()
  const band = Math.round(titlebarHeight * zoom)
  const top = Math.round(Math.min(height - 120, Math.max(band + 60, height * W().split.ratio)))
  W().split.view.setBounds({x: 0, y: band, width, height: Math.max(0, top - band)})
  W().split.bar.setBounds(W().split.dragging ? {x: 0, y: 0, width, height} : {x: 0, y: top, width, height: SPLIT_BAR})
  W().window.webContents.send('split:inset', {inset: top + SPLIT_BAR - band, zoom})
}
function sendSplitState(){
  W().window && W().window.webContents.send('split:state', {on: !!W().split})
  buildMenu()
}

// Raccourci géré par le renderer (registerAccelerator: false) : sur
// macOS, le menu y répond quand même, y compris dans un champ de saisie
// (Maj + O tapé dans un champ ouvrait la boite à outils). Clic seul.
function byClick(fn){
  return (item, win, event) => (event && event.triggeredByAccelerator) || fn()
}

// Presse-papier : jamais touché par les tests (lancement de contrôle),
// qui lisent le texte « copié » par test:clipboard
let smokeClipboard = ''
// (copies natives des tests, p.e. menu Édition : presse-papier réel
// remis en l'état en fin de lancement)
let realClipboardAtStart = null
SMOKE && app.whenReady().then(async () => { realClipboardAtStart = await clipboard.readText() })
async function exitSmoke(code = 0){
  // (remis seulement s'il a changé : chaque écriture est vue par les
  // gestionnaires de presse-papier, p.e. Paste.app)
  try {
    if ( clipboard.readText() != (realClipboardAtStart || '') ) {
      await (realClipboardAtStart ? clipboard.writeText(realClipboardAtStart) : clipboard.clear())
    }
  } catch(err) { console.log('[smoke] ERREUR presse-papier', err.message) }
  app.exit(code)
}
/**
 * Couper, copier, coller le texte d'un champ. Lancement de contrôle
 * (tests) : presse-papier simulé (smokeClipboard), le vrai jamais touché
 * (Paste.app et autres gestionnaires de presse-papier)
 */
async function nativeEdit(ope){
  if ( !W().window || !['cut', 'copy', 'paste'].includes(ope) ) return
  const wc = W().window.webContents
  if ( !SMOKE ) return wc[ope]()
  if ( ope == 'paste' ) return smokeClipboard && wc.insertText(smokeClipboard)
  const sel = await wc.executeJavaScript(`(() => { const a = document.activeElement ; return a && 'selectionStart' in a && a.selectionStart != null ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection()) })()`)
  if ( sel ) smokeClipboard = sel
  ope == 'cut' && sel && wc.insertText('')
}
function writeClipboard(text){
  if ( SMOKE ) { smokeClipboard = String(text) ; return }
  clipboard.writeText(String(text))
}

// Fenêtre cachée de la commande vocale (cf. voice:start), coche du menu
let voiceWindow = null
let voiceOn = false
let voiceMic = false

function sendMenuCommand(command){
  W().window && W().window.webContents.send('menu', command)
}

// Pas d'ouverture du Finder en lancement de contrôle
function showInFinder(p, reveal){
  if ( SMOKE ) return
  reveal ? shell.showItemInFolder(p) : shell.openPath(p)
}

// Manuel d'utilisation (HTML ou ePub), ouvert par l'application du système
function openManual(ext){
  // PDF : fabriqué à partir du manuel HTML (#332), cf. manualPdf
  if ( ext == 'pdf' ) {
    return manualPdf().then(file => {
      SMOKE ? openedUrls.push(file) : showInFinder(file)
    }).catch(err => {
      if ( SMOKE ) return openedUrls.push(`introuvable:${err.message}`)
      dialog.showErrorBox(t('ui.menu.help'), err.message)
    })
  }
  const file = path.join(APP_FOLDER, 'Manuels', 'Manuel', `Manuel.${ext}`)
  if ( !fs.existsSync(file) ) {
    if ( SMOKE ) return openedUrls.push(`introuvable:${file}`)
    return dialog.showErrorBox(t('ui.menu.help'), t('errors.manual_not_found', {path: file}))
  }
  SMOKE ? openedUrls.push(file) : showInFinder(file)
}

/**
 * Manuel en PDF (#332) : imprimé (A4) depuis Manuel.html par une fenêtre
 * cachée, gardé dans les données de l'application tant que le manuel
 * HTML ne change pas
 * @return le chemin du PDF
 */
async function manualPdf(){
  const html = path.join(APP_FOLDER, 'Manuels', 'Manuel', 'Manuel.html')
  if ( !fs.existsSync(html) ) throw new Error(t('errors.manual_not_found', {path: html}))
  const st = fs.statSync(html)
  const folder = path.join(app.getPath('userData'), 'manuel')
  const pdf = path.join(folder, 'Manuel_Table_Analyse.pdf')
  // Clé (version, taille et date du manuel HTML) gardée à côté du PDF
  const keyFile = path.join(folder, 'Manuel_Table_Analyse.key')
  const key = `${APP_VERSION}-${st.size}-${Math.round(st.mtimeMs)}`
  if ( fs.existsSync(pdf) && fs.existsSync(keyFile) && fs.readFileSync(keyFile, 'utf8') == key ) return pdf
  fs.mkdirSync(folder, {recursive: true})
  const win = new BrowserWindow({show: false, width: 1000, height: 1400, webPreferences: {offscreen: false}})
  try {
    await win.loadFile(html)
    // (images chargées)
    await win.webContents.executeJavaScript('Promise.all(Array.from(document.images).map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r })))')
    const data = await win.webContents.printToPDF({pageSize: 'A4', printBackground: true, margins: {marginType: 'default'}})
    // (anciens PDF nommés d'après la clé)
    fs.readdirSync(folder).filter(n => /^Manuel-.*\.pdf$/.test(n)).forEach(n => fs.rmSync(path.join(folder, n), {force: true}))
    fs.writeFileSync(pdf, data)
    fs.writeFileSync(keyFile, key)
  } finally {
    win.destroy()
  }
  return pdf
}

// Manuel HTML ouvert dans une fenêtre de l'application, à la section +anchor+
function openManualAt(anchor){
  const file = path.join(APP_FOLDER, 'Manuels', 'Manuel', 'Manuel.html')
  if ( !fs.existsSync(file) ) throw new Error(t('errors.manual_not_found', {path: file}))
  if ( SMOKE ) return openedUrls.push(`${file}#${anchor}`)
  const win = new BrowserWindow({width: 1000, height: 900, title: t('ui.menu.help'), icon: path.join(ASSETS_FOLDER, 'icons', 'icon.png')})
  win.loadFile(file, {hash: anchor})
}

/* --- Version de l'application (#249) --- */

// Préférences de l'application réglées dans le panneau des préférences
// Page de téléchargement de LilyPond (partition rapide, #328)
const LILYPOND_DOWNLOAD = 'https://lilypond.org/download.html'
const APP_PANEL_PREFS = ['auto_update', 'help_format', 'voice_mic_open', 'voice_delay']

// Manuel au format choisi dans les préférences (⌘/Ctrl + Maj + M, #258)
function openManualPref(){
  const ext = ['html', 'pdf', 'epub'].includes(AppPrefs.get('help_format')) ? AppPrefs.get('help_format') : 'html'
  return openManual(ext)
}

// Adresses ouvertes dans le navigateur (lancement de contrôle : aucune)
const openedUrls = []
function openUrl(url){
  if ( SMOKE ) return openedUrls.push(url)
  return shell.openExternal(url)
}

/**
 * Actualisation automatique (préférence) : au lancement, si la version
 * publiée diffère de celle chargée, proposition d'ouvrir la page de
 * téléchargement. Hors connexion : rien.
 */
async function autoCheckVersion(){
  if ( !AppPrefs.get('auto_update') ) return
  let res
  try { res = await checkVersion(APP_VERSION) } catch(err) { return console.warn('[version]', err.message) }
  if ( !res.different ) return
  const T = (k, d) => t(`ui.prefs_version.${k}`, d)
  const {response} = await dialog.showMessageBox(W().window, {
      type: 'info'
    , message: T('dialog_message', res)
    , detail:  T('dialog_detail', res)
    , buttons: [T('update_now'), T('later')]
    , defaultId: 0, cancelId: 1
  })
  response === 0 && openUrl(DOWNLOAD_PAGE)
}

function reloadWindow(){
  W().window && W().window.webContents.reload()
}

/* --- Menu de l'application --- */

/**
 * Choix de la langue (menu « Langue ») : enregistrée, puis l'application
 * est relancée (l'analyse modifiée est enregistrée à la fermeture)
 */
function chooseLanguage(code){
  if ( code == currentLang() ) return
  AppPrefs.set({lang: code})
  app.relaunch()
  app.quit()
}


// Sous-types de forme proposés : bornes, cadres (#280). Jamais aucun :
// le dernier coché le reste
function formMarks(){
  return Object.assign({bounds: true, frames: true}, AppPrefs.get('form_marks'))
}
function setFormMarks(kind, checked){
  const marks = Object.assign(formMarks(), {[kind]: checked})
  if ( !marks.bounds && !marks.frames ) marks[kind] = true
  AppPrefs.set({form_marks: marks})
  buildMenu()
  W().window && W().window.webContents.send('forme:marks', marks)
}

function buildMenu(){
  const isMac = process.platform == 'darwin'
  const template = [
    // Menus du système avec libellés localisés (sinon, langue d'Electron)
    ...(isMac ? [{
        label: app.name
      , submenu: [
            {role: 'about',      label: t('ui.menu.about', {name: app.name})}
          , {type: 'separator'}
          , {role: 'hide',       label: t('ui.menu.hide', {name: app.name})}
          , {role: 'hideOthers', label: t('ui.menu.hide_others')}
          , {role: 'unhide',     label: t('ui.menu.unhide')}
          , {type: 'separator'}
          , {role: 'quit',       label: t('ui.menu.quit', {name: app.name})}
        ]
    }] : []),
    {
      label: t('ui.menu.file'),
      submenu: [
          // Nouvelle fenêtre, avec sa propre analyse (#515)
          {label: t('ui.menu.new_window'),      accelerator: 'CmdOrCtrl+Shift+N', click: () => createWindow(null)}
        , {type: 'separator'}
        , {label: t('ui.menu.new_analyse'),     accelerator: 'CmdOrCtrl+N', click: () => sendMenuCommand('newAnalyse')}
        , {label: t('ui.menu.open_analyse'),    accelerator: 'CmdOrCtrl+O', click: () => sendMenuCommand('openAnalyse')}
        , recentItem()
        // Épinglage de l'analyse courante dans les récentes (#511)
        , {label: t('ui.menu.pin_analyse'),   id: 'pinAnalyse',   enabled: !!W().current && !isPinned(W().current.path), click: () => pinCurrent(true)}
        , {label: t('ui.menu.unpin_analyse'), id: 'unpinAnalyse', enabled: !!W().current && isPinned(W().current.path),  click: () => pinCurrent(false)}
        , {label: t('ui.menu.reload_analyse'),  accelerator: 'CmdOrCtrl+R', click: () => sendMenuCommand('reloadAnalyse')}
        , {label: t('ui.menu.close_analyse'),   id: 'closeAnalyse', accelerator: 'CmdOrCtrl+W', registerAccelerator: false, click: byClick(() => sendMenuCommand('closeAnalyse'))}
        , {type: 'separator'}
        , {label: t('ui.menu.save'),            accelerator: 'CmdOrCtrl+S', click: () => sendMenuCommand('save')}
        , {type: 'separator'}
        , {label: t('ui.menu.infos'),           accelerator: 'CmdOrCtrl+Shift+I', click: () => sendMenuCommand('infosAnalyse')}
        , {label: t('ui.menu.credits'),         click: byClick(() => sendMenuCommand('credits'))}
        , {label: t('ui.menu.history'),         accelerator: 'CmdOrCtrl+J', registerAccelerator: false, click: byClick(() => sendMenuCommand('history'))}
        , {type: 'separator'}
        , {label: t('ui.menu.export'),          accelerator: 'CmdOrCtrl+E', click: () => sendMenuCommand('export')}
        , {label: t('ui.menu.show_in_finder'),  click: () => W().current && showInFinder(W().current.path, true)}
        , {type: 'separator'}
        , {label: t('ui.menu.help'), submenu: [
              {label: t('ui.menu.help_manual'), accelerator: 'CmdOrCtrl+Shift+H', registerAccelerator: false, click: openManualPref}
            , {type: 'separator'}
            , {label: t('ui.menu.help_html'),   click: () => openManual('html')}
            , {label: t('ui.menu.help_pdf'),    click: () => openManual('pdf')}
            , {label: t('ui.menu.help_epub'),   click: () => openManual('epub')}
          ]}
        , {type: 'separator'}
        , {label: t('ui.menu.prefs'),           accelerator: 'CmdOrCtrl+,', click: () => sendMenuCommand('prefs')}
        // Variables personnalisées de l'analyse (#399), ⌘ + Alt + v (#429)
        , {label: t('ui.menu.variables'),       accelerator: 'CmdOrCtrl+Alt+V', registerAccelerator: false, click: byClick(() => sendMenuCommand('variables'))}
        , {label: t('ui.menu.language'),        submenu: Object.entries(LANGUAGES).map(([code, name]) => ({
              label: name, type: 'radio', checked: code == currentLang(), click: () => chooseLanguage(code)
          }))}
        , ...(isMac ? [] : [{type: 'separator'}, {role: 'quit', label: t('ui.menu.quit', {name: app.name})}])
      ]
    },
    {
      // Pas de rôle undo/redo : ⌘Z est géré par l'application
      label: t('ui.menu.edit'),
      submenu: [
          ...['cut', 'copy', 'paste'].map(ope => ({
              label: t(`ui.menu.${ope}`)
            , submenu: [
                  {label: t('ui.menu.edit_text'), click: () => nativeEdit(ope)}
                  // Raccourci : marques gérées par le renderer, au
                  // relâchement ; sur macOS, le menu y répond quand même
                  // (texte des champs de saisie, cf. MarksClipboard)
                , {label: t(W().marksCount[ope] > 1 ? 'ui.menu.edit_marks' : 'ui.menu.edit_mark')
                  , accelerator: `CmdOrCtrl+${{cut: 'X', copy: 'C', paste: 'V'}[ope]}`, registerAccelerator: false
                  , click: (item, win, event) => W().window && W().window.webContents.send(event && event.triggeredByAccelerator ? 'menu:editKey' : 'menu:marks', ope)}
              ]
          }))
        , {role: 'selectAll', label: t('ui.menu.select_all')}
        , ...dynamicSubmenus('edit')
      ]
    },
    ...W().dynamicMenus.filter(m => !m.parent).map(m => ({
        label:   m.label
      , submenu: [...dynamicItems(m), ...dynamicSubmenus(m.id)]
    })),
    {
      label: t('ui.menu.form_menu'),
      submenu: [
          {label: t('ui.menu.goto_measure'),    accelerator: 'Alt+G', click: () => sendMenuCommand('gotoMeasure')}
        , {label: t('ui.menu.goto_portion'),    submenu: portionsSubmenu()}
        , {label: t('ui.menu.show_form'),       type: 'checkbox', checked: W().formShown, enabled: W().formEnabled, click: (item) => {
              W().formShown = item.checked
              sendMenuCommand(W().formShown ? 'showForm' : 'hideForm')
          }}
        , {label: t('ui.menu.form_marks'), submenu: ['bounds', 'frames'].map(kind => ({
              label: t(`ui.menu.form_${kind}`), type: 'checkbox', checked: formMarks()[kind] !== false
            , click: (item) => setFormMarks(kind, item.checked)
          }))}
        , {type: 'separator'}
        , {label: t('ui.menu.build_form'),      click: () => sendMenuCommand('buildForm')}
      ]
    },
    {
      label: t('ui.menu.tools_menu'),
      submenu: [
          // (« Boite à outils » retirée du menu, #481 : panneau gardé,
          // commande « toolsPanel »)
          {label: t('ui.menu.quick_score'),     accelerator: 'CmdOrCtrl+Shift+P', registerAccelerator: false, click: byClick(() => sendMenuCommand('quickScore'))}
        , {label: t('ui.menu.animate'),         accelerator: 'CmdOrCtrl+Shift+A', registerAccelerator: false, click: byClick(() => sendMenuCommand('animate'))}
          // (même sous-menu que « Options > Commande vocale »)
        , {label: t('ui.menu.voice'),           submenu: [
              // (⌘ + Maj + v, #429)
              {label: t(voiceOn ? 'ui.voice_menu.deactivate' : 'ui.voice_menu.activate'), accelerator: 'CmdOrCtrl+Shift+V', registerAccelerator: false, click: byClick(() => sendMenuCommand('voiceToggle'))}
            , {label: t('ui.voice_menu.mic'), type: 'checkbox', checked: voiceMic, enabled: voiceOn, click: () => sendMenuCommand('voiceMic')}
            , {label: t('ui.voice_menu.help'),  click: () => openManualAt('commande-vocale')}
          ]}
        , {label: t('ui.menu.variable'),        submenu: variablesSubmenu()}
        , {label: t('ui.menu.partage'),         submenu: [
              {label: t('ui.menu.partage_invite'), id: 'partageInvite', enabled: !!W().current && !Partage.spectator && !lockedHere(), click: () => sendMenuCommand('partageInvite')}
            , {label: t('ui.menu.partage_stop'),   enabled: !!Partage.sharing, click: () => Partage.stop()}
            , {label: t('ui.menu.partage_takeback'), enabled: !!(Partage.sharing && Partage.sharing.given), click: () => Partage.takeback()}
            , {type: 'separator'}
            , {label: t('ui.menu.partage_ask'),    accelerator: 'CmdOrCtrl+Shift+S', registerAccelerator: false, enabled: !!(Partage.following && Partage.following.ready && !Partage.following.control), click: () => Partage.ask()}
            , {type: 'separator'}
            , {label: t('ui.menu.partage_join'),   click: () => sendMenuCommand('partageJoin')}
          ]}
        , {type: 'separator'}
        , {label: t('ui.menu.cut_score'),       id: 'cutScore',    click: () => sendMenuCommand('cutScore')}
        , {label: t('ui.menu.renumber_measures'), id: 'renumberMeasures', click: () => sendMenuCommand('renumberMeasures')}
        , {label: t('ui.menu.number_score'),    id: 'numberScore', click: () => sendMenuCommand('numberScore')}
        , {type: 'separator'}
        , {label: t('ui.menu.remove_blanks'),   id: 'removeBlanks', click: () => sendMenuCommand('removeBlanks')}
      ]
    },
    {
        role:  'windowMenu'
      , label: t('ui.menu.window')
      , submenu: [
            {role: 'minimize', label: t('ui.menu.minimize')}
          , {role: 'zoom',     label: t('ui.menu.zoom')}
          , {role: 'togglefullscreen', label: t('ui.menu.fullscreen')}
          , {type: 'separator'}
          , {label: t('ui.menu.zoom_menu'), submenu: [
                {label: t('ui.menu.zoom_in'),  id: 'zoomIn', enabled: !!W().current, accelerator: 'CmdOrCtrl+Plus', click: () => changeZoom(1)}
              , {label: t('ui.menu.zoom_out'), id: 'zoomOut', enabled: !!W().current, accelerator: 'CmdOrCtrl+-',    click: () => changeZoom(-1)}
                // (claviers où « + » demande Maj)
              , {label: t('ui.menu.zoom_in'),  id: 'zoomIn2', enabled: !!W().current, accelerator: 'CmdOrCtrl+=', visible: false, click: () => changeZoom(1)}
            ]}
          , {type: 'separator'}
          , {label: t('ui.menu.split_window'), id: 'splitWindow', type: 'checkbox', checked: !!W().split, enabled: !!W().current, accelerator: splitAccel, registerAccelerator: false, click: byClick(menuToggleSplit)}
          , {label: t('ui.menu.refresh_view'), enabled: !!W().split, click: () => W().split && W().split.view.webContents.send('split:refresh')}
          , ...(isMac ? [{type: 'separator'}, {role: 'front', label: t('ui.menu.front')}] : [{role: 'close', label: t('ui.menu.close_window'), accelerator: 'Alt+F4'}])
        ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
  updateMenu()
}

/**
 * Sous-menu « Outils > Variable » : variables des infos de l'analyse,
 * puis celles des motifs. Choisie : `{<variable>}` copié dans le
 * presse-papier (par le renderer, cf. Variables.copy)
 */
function variablesSubmenu(){
  const item = name => ({label: name, click: () => W().window && W().window.webContents.send('menu:variable', name)})
  const {general, custom = [], motifs} = W().variableNames
  // Panneau des variables personnalisées (#399)
  const panel = [{label: t('ui.menu.variables'), accelerator: 'CmdOrCtrl+Alt+V', registerAccelerator: false, click: byClick(() => sendMenuCommand('variables'))}, {type: 'separator'}]
  if ( !general.length && !custom.length && !motifs.length ) return [...panel, {label: t('ui.menu.no_variable'), enabled: false}]
  return [...panel, ...general.map(item), ...[custom, motifs].filter(l => l.length).flatMap(l => [{type: 'separator'}, ...l.map(item)])]
}

/**
 * Sous-menu « Forme > Aller à la portion » : chaque portion, avec son
 * début et sa fin (#354)
 */
function portionsSubmenu(){
  if ( !W().formPortions.length ) return [{label: t('ui.menu.no_portion'), enabled: false}]
  const go = num => () => W().window && W().window.webContents.send('forme:gotoMeasure', num)
  return W().formPortions.map(p => ({label: p.label, submenu: [
      {label: t('ui.menu.portion_start'), click: go(p.first)}
    , {label: t('ui.menu.portion_end'),   click: go(p.last)}
  ]}))
}

// Éléments d'un menu décrit par le renderer (cf. MenusBar.js)
function dynamicItems(m){
  return m.items.map(item => {
    // Sous-menu placé à cet endroit (et non à la fin, cf. dynamicSubmenus)
    if ( item.submenu ) {
      const sub = W().dynamicMenus.find(d => d.id == item.submenu)
      return sub && {label: sub.label, submenu: dynamicItems(sub)}
    }
    return item.type ? item : {
        label:   item.label
      , enabled: item.enabled
      // Raccourci affiché à droite, géré par le renderer
      , ...(item.accelerator ? {accelerator: item.accelerator, registerAccelerator: false} : {})
      , ...(item.checkbox ? {type: 'checkbox', checked: item.checked} : {})
      , click:   byClick(() => W().window && W().window.webContents.send('menu:dynamic', {id: m.id, index: item.index}))
      }
  }).filter(item => item)
}

// Menus du renderer placés en sous-menus de +parent+ (après un séparateur)
function dynamicSubmenus(parent){
  const placed = new Set(W().dynamicMenus.flatMap(m => m.items.filter(i => i.submenu).map(i => i.submenu)))
  const subs = W().dynamicMenus.filter(m => m.parent == parent && !placed.has(m.id))
  if ( !subs.length ) return []
  return [{type: 'separator'}, ...subs.map(m => ({label: m.label, submenu: dynamicItems(m)}))]
}

// Menus inaccessibles sans analyse courante
function updateMenu(){
  const menu = Menu.getApplicationMenu()
  if ( !menu ) return
  ;['closeAnalyse', 'cutScore', 'renumberMeasures', 'numberScore', 'removeBlanks', 'splitWindow', 'zoomIn', 'zoomOut', 'zoomIn2'].forEach(id => {
    const item = menu.getMenuItemById(id)
    if ( item ) item.enabled = !!W().current
  })
  const invite = menu.getMenuItemById('partageInvite')
  if ( invite ) invite.enabled = !!W().current && !Partage.spectator && !lockedHere()
  const pinned = !!W().current && isPinned(W().current.path)
  const pin = menu.getMenuItemById('pinAnalyse')
  if ( pin ) pin.enabled = !!W().current && !pinned
  const unpin = menu.getMenuItemById('unpinAnalyse')
  if ( unpin ) unpin.enabled = pinned
}

/* --- Fenêtres de choix (dernier dossier mémorisé) --- */

async function showOpenDialog(options){
  const last = AppPrefs.get('last_dialog_folder')
  if ( !options.defaultPath && last && fs.existsSync(last) ) options.defaultPath = last
  const res = await dialog.showOpenDialog(W().window, options)
  if ( !res.canceled && res.filePaths.length ) {
    AppPrefs.set({last_dialog_folder: path.dirname(res.filePaths[0])})
  }
  return res
}

/* --- IPC --- */

/**
 * Enregistre un handler qui renvoie toujours {ok, data|error} pour que
 * le renderer puisse afficher l'erreur.
 */
function handle(channel, method){
  ipcMain.handle(channel, async (e, args) => {
    try {
      // (contexte de la fenêtre qui envoie la requête, #515)
      const ctx = ctxOfSender(e.sender)
      if ( LOCKED_IGNORED.test(channel) && lockedHere(ctx || W()) ) return {ok: true, data: null}
      return {ok: true, data: await (ctx ? winStore.run(ctx, () => method(args || {})) : method(args || {}))}
    } catch(err) {
      console.error(`[${channel}]`, err)
      return {ok: false, error: err.message}
    }
  })
}

function registerIpc(){

  // Suite de tests (tests/run.mjs), lancement de contrôle seulement :
  // lecture des fichiers de l'analyse courante, puis résultats écrits
  // dans le fichier SA_TEST et arrêt de l'application
  if ( SMOKE && process.env.SA_TEST ) {
    handle('test:readFile', ({rel}) => {
      const p = path.join(requireCurrent().path, rel)
      return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null
    })
    handle('test:windowTitle', () => W().window && W().window.getTitle())
    // Partition rapide : LilyPond rendu introuvable (#328)
    handle('test:noLilypond', ({on}) => setLilypondMissingForTests(!!on))
    // Commande vocale : modèle (téléchargé une fois par machine, dans un
    // cache du dossier temporaire) copié dans les données de l'application,
    // phrases dites par la voix de synthèse de macOS (fichiers son de
    // contrôle). Ailleurs que sur macOS : {skip: true}
    handle('test:voiceSetup', async ({phrases = []}) => {
      if ( process.platform != 'darwin' ) return {skip: true}
      const cache = path.join(os.tmpdir(), 'tba-voice-cache')
      await ensureModel(cache, {fetchFn: url => net.fetch(url)})
      const dir = path.join(app.getPath('userData'), 'voice')
      fs.mkdirSync(dir, {recursive: true})
      fs.copyFileSync(path.join(cache, 'voice', 'vosk-fr.tar.gz'), path.join(dir, 'vosk-fr.tar.gz'))
      const files = phrases.map((ph, i) => {
        const f = `phrase-${i}.wav`
        execFileSync('say', ['-o', path.join(dir, f), '--data-format=LEI16@16000', ph])
        return f
      })
      return {files}
    })
    handle('test:noGhostscript', ({on}) => setGhostscriptMissingForTests(!!on))
    // Dossier de l'analyse courante renommé (#320), hors de l'application
    handle('test:renameAnalyseFolder', ({name}) => {
      const to = path.join(path.dirname(W().current.path), name)
      fs.renameSync(W().current.path, to)
      return {from: W().current.path, to}
    })
    handle('test:currentPath', () => W().current && W().current.path)
    handle('test:exists', ({path: p}) => fs.existsSync(p))
    handle('test:fileHead', ({path: p, n = 8}) => fs.existsSync(p) ? fs.readFileSync(p).subarray(0, n).toString('latin1') : null)
    handle('test:fileSize', ({path: p}) => fs.existsSync(p) ? fs.statSync(p).size : null)
    handle('test:recentLabel', ({home}) => recentLabel(home ? path.join(os.homedir(), 'Documents', 'Analyses', 'Mon-analyse') : path.join(path.sep, 'Volumes', 'Disque', 'Analyses', 'Mon-analyse')))
    // Analyses récentes (#318) : liste enregistrée remplacée par +set+
    // (puis menu reconstruit, comme au chargement) ; {saved, recent,
    // current, menu : libellés du sous-menu}
    handle('test:recentAnalyses', ({set, pinned}) => {
      set && AppPrefs.set({recent_analyses: set})
      pinned && AppPrefs.set({pinned_analyses: pinned})
      ;(set || pinned) && buildMenu()
      const m = Menu.getApplicationMenu()
      const item = m.getMenuItemById('recentAnalyses')
      return {saved: AppPrefs.get('recent_analyses'), pinned: AppPrefs.get('pinned_analyses'), current: W().current && W().current.path, enabled: item.enabled, menu: item.submenu ? item.submenu.items.map(i => i.type == 'separator' ? '---' : i.label) : null, pinEnabled: m.getMenuItemById('pinAnalyse').enabled, unpinEnabled: m.getMenuItemById('unpinAnalyse').enabled}
    })
    // Clic « réel » (chaîne d'entrée de Chromium : focus, mousedown,
    // mouseup, click) au point (x, y) de la fenêtre
    handle('test:realDrag', async ({x, y, dx, dy, modifiers = []}) => {
      const wc = W().window.webContents
      wc.sendInputEvent({type: 'mouseMove', x, y, modifiers})
      wc.sendInputEvent({type: 'mouseDown', x, y, button: 'left', clickCount: 1, modifiers})
      for ( let i = 1 ; i <= 5 ; ++i ) wc.sendInputEvent({type: 'mouseMove', x: Math.round(x + dx * i / 5), y: Math.round(y + dy * i / 5), button: 'left', modifiers})
      wc.sendInputEvent({type: 'mouseUp', x: x + dx, y: y + dy, button: 'left', clickCount: 1, modifiers})
      await new Promise(r => setTimeout(r, 150))
    })
    // Menu Édition : structure, et clic sur un élément (chemin de libellés)
    const editMenu = () => Menu.getApplicationMenu().items.find(i => i.label == t('ui.menu.edit')).submenu
    const menuTree = m => m.items.map(i => ({label: i.label, role: i.role || null, visible: i.visible, enabled: i.enabled, accelerator: i.accelerator || null, submenu: i.submenu ? menuTree(i.submenu) : null}))
    handle('test:editMenu', () => menuTree(editMenu()))
    // Menu de l'application entier : {label, accelerator, submenu}
    handle('test:appMenuTree', () => menuTree(Menu.getApplicationMenu()))
    handle('test:editMenuClick', ({path: labels, accel}) => {
      let item, menu = editMenu()
      for ( const l of labels ) { item = menu.items.find(i => i.label == l) ; menu = item && item.submenu }
      item.click(accel ? {triggeredByAccelerator: true} : {}, W().window, W().window.webContents)
    })
    // Menu de l'application : élément au chemin de libellés (cliqué si
    // +click+), {label, checked}
    handle('test:appMenu', ({path: labels, click}) => {
      let item, menu = Menu.getApplicationMenu()
      for ( const l of labels ) { item = menu.items.find(i => i.label == l) ; menu = item && item.submenu }
      click && item.click({}, W().window, W().window.webContents)
      return {label: item.label, checked: item.checked, accelerator: item.accelerator}
    })
    // Libellés des éléments du menu de l'application au chemin +path+
    handle('test:appMenuLabels', ({path: labels}) => {
      let item, menu = Menu.getApplicationMenu()
      for ( const l of labels ) { item = menu.items.find(i => i.label == l) ; menu = item && item.submenu }
      return menu.items.map(i => i.label)
    })
    handle('test:realWheel', async ({x, y, dy}) => {
      const wc = W().window.webContents
      wc.sendInputEvent({type: 'mouseMove', x, y})
      for ( let i = 0 ; i < 5 ; ++i ) wc.sendInputEvent({type: 'mouseWheel', x, y, deltaX: 0, deltaY: -dy / 5, canScroll: true})
      await new Promise(r => setTimeout(r, 300))
    })
    // Souris tenue +ms+ millisecondes au même endroit (défilement des
    // valeurs, cf. holdRepeat)
    handle('test:realHold', async ({x, y, ms = 1000}) => {
      const wc = W().window.webContents
      wc.sendInputEvent({type: 'mouseMove', x, y})
      wc.sendInputEvent({type: 'mouseDown', x, y, button: 'left', clickCount: 1})
      await new Promise(r => setTimeout(r, ms))
      wc.sendInputEvent({type: 'mouseUp', x, y, button: 'left', clickCount: 1})
      await new Promise(r => setTimeout(r, 150))
    })
    handle('test:realMove', async ({x, y}) => {
      W().window.webContents.sendInputEvent({type: 'mouseMove', x, y})
      await new Promise(r => setTimeout(r, 100))
    })
    handle('test:realClick', async ({x, y, clickCount = 1, modifiers = []}) => {
      const wc = W().window.webContents
      for ( let n = 1 ; n <= clickCount ; ++n ) {
        wc.sendInputEvent({type: 'mouseMove', x, y, modifiers})
        wc.sendInputEvent({type: 'mouseDown', x, y, button: 'left', clickCount: n, modifiers})
        wc.sendInputEvent({type: 'mouseUp',   x, y, button: 'left', clickCount: n, modifiers})
      }
      await new Promise(r => setTimeout(r, 150))
    })
    // Touche « réelle » (appui puis relâchement), +cmd+ : ⌘ sur macOS,
    // Ctrl ailleurs
    handle('test:realKey', async ({key, cmd = false, modifiers = []}) => {
      const wc = W().window.webContents
      const mods = [...modifiers, ...(cmd ? [process.platform == 'darwin' ? 'meta' : 'control'] : [])]
      wc.sendInputEvent({type: 'keyDown', keyCode: key, modifiers: mods})
      wc.sendInputEvent({type: 'keyUp', keyCode: key, modifiers: mods})
      await new Promise(r => setTimeout(r, 150))
    })
    // Touche « réelle » appuyée seule, puis relâchée seule (touche tenue)
    handle('test:realKeyDown', async ({key, modifiers = []}) => {
      W().window.webContents.sendInputEvent({type: 'keyDown', keyCode: key, modifiers})
      await new Promise(r => setTimeout(r, 50))
    })
    handle('test:realKeyUp', async ({key, modifiers = []}) => {
      W().window.webContents.sendInputEvent({type: 'keyUp', keyCode: key, modifiers})
      await new Promise(r => setTimeout(r, 50))
    })
    // Texte tapé (caractères), dans l'élément qui a le focus
    handle('test:realType', async ({text}) => {
      const wc = W().window.webContents
      for ( const ch of String(text) ) wc.sendInputEvent({type: 'char', keyCode: ch})
      await new Promise(r => setTimeout(r, 150))
    })
    handle('test:pressAndHold', () => process.platform == 'darwin' ? systemPreferences.getUserDefault('ApplePressAndHoldEnabled', 'boolean') : null)
    handle('test:latestVersion', ({version}) => forceLatestVersion(version))
    handle('test:openedUrls', () => openedUrls)
    handle('test:clipboard', () => smokeClipboard)
    handle('test:realClipboard', () => clipboard.readText())
    // Fichier de l'application (+from+) copié dans le dossier de l'analyse
    // (+to+), p.e. une police dans « fonts »
    // Fichier écrit dans le dossier de l'analyse (+rel+ : relatif, « ../ »
    // permis), #477
    handle('test:writeAnalyseFile', ({rel, text}) => {
      const dest = path.resolve(requireCurrent().path, rel)
      fs.mkdirSync(path.dirname(dest), {recursive: true})
      fs.writeFileSync(dest, String(text))
      return dest
    })
    handle('test:copyToAnalyse', ({from, to}) => {
      const dest = path.join(requireCurrent().path, to)
      fs.mkdirSync(path.dirname(dest), {recursive: true})
      fs.copyFileSync(path.join(app.getAppPath(), from), dest)
      return true
    })
    // Nouvelle analyse dans un dossier existant (#432) : réponse donnée à
    // la question, dossier conteneur temporaire (+sub+ : dossiers et
    // fichiers à y créer), création sans ouverture
    handle('test:useExistingAnswer', ({yes}) => { testUseExistingAnswer = yes ? 1 : 0 ; return true })
    handle('test:tmpFolder', ({files = []}) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tba-new-'))
      files.forEach(f => {
        const p = path.join(dir, f)
        if ( f.endsWith('/') ) return fs.mkdirSync(p, {recursive: true})
        fs.mkdirSync(path.dirname(p), {recursive: true})
        fs.writeFileSync(p, 'x')
      })
      return dir
    })
    handle('test:createAnalyse', (data) => createAnalyse(data, APP_VERSION).path)
    handle('test:listDir', ({path: p}) => fs.existsSync(p) ? fs.readdirSync(p).sort() : null)
    handle('test:listFiles', ({rel}) => {
      const p = path.join(requireCurrent().path, rel || '')
      return fs.existsSync(p) ? fs.readdirSync(p) : null
    })
    // Fenêtres (#515) : liste {host, path, focused}, nouvelle fenêtre,
    // code joué dans une fenêtre, fermeture
    handle('test:cloneAnalyse', () => {
      const dest = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tba-clone-')), path.basename(requireCurrent().path) + '-2')
      fs.cpSync(requireCurrent().path, dest, {recursive: true})
      return dest
    })
    handle('test:windows', () => contexts.filter(alive).map(c => ({host: c.host, path: c.current ? c.current.path : null, focused: c === lastFocused})))
    handle('test:newWindow', ({folder}) => createWindow(folder || null).host)
    // Suivi d'un partage simulé (spectateur de l'analyse +folder+), ou fin (#530)
    handle('test:fakeFollowing', ({folder}) => {
      Partage.following = folder ? {id: 'essai', pseudo: 'Analyste', titre: 'Essai', folder, ready: true, changed: new Set(), ownerPresent: true} : null
      return true
    })
    handle('test:windowButtons', () => W().window && W().window.getWindowButtonPosition ? W().window.getWindowButtonPosition() : null)
    handle('test:viewerEval', ({js}) => W().split ? W().split.view.webContents.executeJavaScript(js) : null)
    handle('test:windowEval', ({host, js}) => { const c = contexts.find(x => alive(x) && x.host == host) ; return c ? c.window.webContents.executeJavaScript(js) : null })
    handle('test:closeWindow', ({host}) => { const c = contexts.find(x => alive(x) && x.host == host) ; if ( c ) { c.closeAllowed = true ; c.window.close() } return !!c })
    handle('test:setZoomFactor', ({host, zoom}) => { const c = contexts.find(x => alive(x) && x.host == host) ; c && c.window.webContents.setZoomFactor(zoom) ; return !!c })
    handle('test:zoomFactor', ({host}) => { const c = contexts.find(x => alive(x) && x.host == host) ; return c ? c.window.webContents.getZoomFactor() : null })
    handle('test:focusWindow', ({host}) => { const c = contexts.find(x => alive(x) && x.host == host) ; c && (lastFocused = c) ; return !!c })
    handle('test:done', ({results}) => {
      fs.writeFileSync(process.env.SA_TEST, JSON.stringify(results, null, 2))
      setTimeout(() => exitSmoke(0), 100)
      return true
    })
  }

  // Textes localisés, demandés de façon synchrone par preload.cjs
  ipcMain.on('app:locale', (e) => { e.returnValue = locale() })

  /*
   * Fenêtre scindée (cf. openSplit). Ces canaux ont besoin de la vue
   * émettrice.
   */
  const splitHandle = (channel, method) => ipcMain.handle(channel, (e, args) => {
    const ctx = ctxOfSender(e.sender)
    try { return {ok: true, data: ctx ? winStore.run(ctx, () => method(e.sender, args || {})) : method(e.sender, args || {})} }
    catch(err) { return {ok: false, error: err.message} }
  })
  splitHandle('split:toggle', (wc, {measure}) => toggleSplit(measure))
  // Forme de la vue d'édition : mesure cliquée montrée dans la vue de
  // visualisation (en haut, #521)
  splitHandle('split:gotoMeasure', (wc, {num}) => { if ( !W().split ) return false ; W().split.view.webContents.send('split:gotoMeasure', Number(num)) ; return true })
  // Vue de visualisation : zoom de la vue d'édition (cf. window:fitWidth)
  splitHandle('split:zoom', (wc) => { const z = W().fitZoom * VIEWER_ZOOM ; wc.setZoomFactor(z) ; return z })
  // Vue de visualisation : données enregistrées de l'analyse, sans les
  // opérations de l'ouverture (copie de sauvegarde, numéros de mesure
  // importés)
  splitHandle('split:getCurrent', () => W().current ? new Analyse(W().current.path).allDataForClient() : null)
  // Hauteur (px de la page) de la bande supérieure de la vue d'édition
  splitHandle('split:titlebar', (wc, {height}) => { titlebarHeight = Number(height) || titlebarHeight ; layoutSplit() })
  splitHandle('split:dragStart', () => { if ( W().split ) { W().split.dragging = true ; layoutSplit() } })
  splitHandle('split:drag', (wc, {y}) => {
    if ( !W().split || !W().window ) return
    W().split.ratio = y / W().window.getContentBounds().height
    layoutSplit()
  })
  splitHandle('split:dragEnd', () => { if ( W().split ) { W().split.dragging = false ; layoutSplit() } })

  handle('analyse:unlock', () => unlockCurrent())

  handle('analyse:getCurrent', () => {
    // Sans analyse : affichage à 100 % (zoom d'une fenêtre précédente de
    // même adresse, gardé par Chromium, sinon appliqué à la bande, #523)
    if ( !W().current ) { W().window && W().window.webContents.setZoomFactor(1) ; return null }
    // Instance vierge pour relire les fichiers (rechargement de la page)
    W().current = new Analyse(W().current.path)
    // Analyse ouverte d'abord dans une autre fenêtre : lecture seule (#534)
    const locked = lockedHere()
    locked || W().current.makeBackup()
    // (numéros importés : distance après leur ligne appliquée par le renderer)
    const imported = locked ? false : W().current.importMeasures()
    // (bloquée sans fenêtre où elle est modifiable : bouton « Débloquer »)
    const unlockable = locked && !ctxsWithAnalyse(W().current.path, W()).some(c => c.editing)
    const data = Object.assign(W().current.allDataForClient(), {just_cut: W().justCut, measures_imported: imported, locked, unlockable})
    W().justCut = false
    // Analyse suivie (spectateur d'un partage) : lecture seule
    data.partage = inPartage() ? Partage.readOnlyInfo : null
    written()
    return data
  })

  // Variables personnalisées de l'analyse (#399) : variables.yaml, liste
  // de {name, value}
  handle('analyse:getVariables', () => {
    if ( !W().current ) return []
    const f = path.join(W().current.path, 'variables.yaml')
    return fs.existsSync(f) ? (loadYAML(f, []) || []) : []
  })
  handle('analyse:saveVariables', ({variables}) => {
    const f = path.join(requireCurrent().path, 'variables.yaml')
    const list = (variables || []).filter(v => v && v.name)
    list.length ? writeYAML(f, list) : (fs.existsSync(f) && fs.rmSync(f))
    written()
    return true
  })

  // Crédits de l'analyse (pages titre, copyright, crédits de l'export) :
  // credits.yaml, liste de {key, name, value} ; logo copié dans le
  // dossier de l'analyse (credits/logo.<ext>)
  handle('analyse:getCredits', () => {
    if ( !W().current ) return null
    const f = path.join(W().current.path, 'credits.yaml')
    return fs.existsSync(f) ? (loadYAML(f, null) || null) : null
  })
  handle('analyse:saveCredits', ({credits}) => {
    const f = path.join(requireCurrent().path, 'credits.yaml')
    writeYAML(f, (credits || []).filter(c => c && (c.name || c.value)))
    written()
    return true
  })
  handle('analyse:chooseLogo', async () => {
    const analyse = requireCurrent()
    const res = await dialog.showOpenDialog(W().window, {
        title:       t('ui.dialogs.choose_logo')
      , defaultPath: analyse.path
      , properties:  ['openFile']
      , filters:     [{name: t('ui.dialogs.image_filter'), extensions: ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp']}]
    })
    if ( res.canceled || !res.filePaths.length ) return null
    const dir = path.join(analyse.path, 'credits')
    fs.mkdirSync(dir, {recursive: true})
    fs.readdirSync(dir).filter(n => n.startsWith('logo.')).forEach(n => fs.rmSync(path.join(dir, n)))
    const name = `logo${path.extname(res.filePaths[0]).toLowerCase()}`
    fs.copyFileSync(res.filePaths[0], path.join(dir, name))
    written()
    return {rel: `credits/${name}`, original: path.basename(res.filePaths[0])}
  })

  // Fichier inclus dans un texte (#477) : chemin relatif au dossier de
  // l'analyse (« ../ » permis), jamais absolu. Contenu, ou null
  handle('analyse:readInclude', ({rel}) => {
    if ( !W().current ) return null
    rel = String(rel || '').trim()
    if ( !rel || path.isAbsolute(rel) || /^~|^[a-z]:/i.test(rel) ) return null
    const f = path.resolve(W().current.path, rel)
    if ( !fs.existsSync(f) || !fs.statSync(f).isFile() ) return null
    return fs.readFileSync(f, 'utf8').replace(/\r\n?/g, '\n')
  })

  // Feuille de styles des textes longs de l'analyse (#397) : styles.css
  handle('analyse:getTextStyles', () => {
    if ( !W().current ) return ''
    const f = path.join(W().current.path, 'styles.css')
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''
  })
  handle('analyse:saveTextStyles', ({css}) => {
    const f = path.join(requireCurrent().path, 'styles.css')
    String(css || '').trim() ? fs.writeFileSync(f, String(css)) : (fs.existsSync(f) && fs.rmSync(f))
    written()
    return true
  })

  // Polices du dossier « fonts » de l'analyse (#390) : noms des fichiers
  handle('analyse:fonts', () => {
    if ( !W().current ) return []
    const dir = path.join(W().current.path, 'fonts')
    if ( !fs.existsSync(dir) ) return []
    return fs.readdirSync(dir).filter(n => /\.(ttf|otf|woff2?)$/i.test(n) && !n.startsWith('.')).sort()
  })

  handle('analyse:saveInfos', ({infos}) => {
    const analyse = requireCurrent()
    if ( spectatorHere() ) return
    // (dossier et identifiant : ceux de l'emplacement réel, #320)
    analyse.infos = Object.assign({}, infos, {updated_at: Math.round(Date.now() / 1000), folder: path.dirname(analyse.path), analyse_id: path.basename(analyse.path)})
    analyse.saveInfos()
    written()
  })

  handle('analyse:savePreferences', ({preferences}) => {
    const analyse = requireCurrent()
    if ( spectatorHere() ) return
    analyse.preferences = preferences
    analyse.savePreferences()
    written()
  })

  handle('analyse:saveWindowSize', ({width, height}) => {
    if ( spectatorHere() || followingHere() ) return
    requireCurrent().saveWindowSize(Math.round(width), Math.round(height))
  })

  handle('analyse:saveTags', ({tags}) => {
    const analyse = requireCurrent()
    if ( spectatorHere() ) return
    analyse.tags = tags
    analyse.saveTags()
    written()
  })

  handle('history:load',   () => requireCurrent().loadHistory())
  handle('history:append', ({step}) => requireCurrent().appendHistory(step))
  // Historique réécrit (étape supprimée, #362)
  handle('history:save',   ({steps}) => requireCurrent().saveHistory(steps))

  handle('analyse:refresh', () => {
    return requireCurrent().updateSystems()
  })

  // Analyse récente (#318)
  handle('analyse:openRecent', async ({folder}) => {
    if ( !Analyse.isConform(folder) ) {
      recentAnalyses()
      buildMenu()
      throw new Error(t('errors.analyse_not_found', {path: folder}))
    }
    setCurrent(folder)
    setTimeout(reloadWindow, 10)
    return true
  })

  handle('analyse:open', async () => {
    const res = await showOpenDialog({
        title: t('ui.dialogs.choose_analyse_folder')
      , properties: ['openDirectory']
    })
    if ( res.canceled || !res.filePaths.length ) return false
    const folder = res.filePaths[0]
    if ( !Analyse.isConform(folder) ) return proposeAnalyseHere(folder)
    setCurrent(folder)
    setTimeout(reloadWindow, 10)
    return true
  })

  /*
   * Analyse créée dans un dossier qui contient sa partition ou ses
   * systèmes (cf. proposeAnalyseHere) : partition découpée et numérotée,
   * ou systèmes numérotés
   */
  handle('analyse:createHere', async ({folder, pdf, countFirst}) => {
    const analyse = createAnalyseHere(folder, APP_VERSION)
    if ( pdf ) {
      const out = fs.mkdtempSync(path.join(os.tmpdir(), 'decoupe-'))
      try {
        await runCutter({pdf, out, dpi: 300, quality: 90, countFirst})
        analyse.replaceSystems(out)
      } finally {
        fs.rmSync(out, {recursive: true, force: true})
      }
    } else {
      await runCutter({mode: 'numerotation', folder: analyse.systemsFolder, images: analyse.systemsInFolder, out: analyse.systemsFolder, countFirst})
    }
    W().justCut = true
    setCurrent(folder)
    setTimeout(reloadWindow, 10)
    return folder
  })

  // Fermeture de l'analyse courante dans l'application (aucun fichier
  // touché) : retour à la table vide
  handle('analyse:close', () => {
    setCurrent(null)
    W().window && W().window.setTitle(t('ui.app.untitled'))
    // Pas de réouverture au prochain lancement
    AppPrefs.set({last_analyse_path: null})
    setTimeout(reloadWindow, 10)
  })

  handle('analyse:reload', () => {
    setTimeout(reloadWindow, 10)
  })

  // Nom du dossier d'une nouvelle analyse : {error} ou null.
  // Dossier existant qui n'est pas une analyse : proposé comme dossier de
  // l'analyse ; réponse « non » → message d'erreur (#432)
  handle('analyse:checkNew', async ({folder, id}) => {
    const error = newAnalyseError(folder, id)
    if ( !error || !canUseExistingFolder(folder, id) ) return error ? {error} : null
    const ask = null !== testUseExistingAnswer ? {response: testUseExistingAnswer} : await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.dialogs.use_existing_folder')
      , buttons:   [t('ui.buttons.answer_no'), t('ui.buttons.answer_yes')]
      , defaultId: 1
      , cancelId:  0
    })
    return ask.response === 1 ? {use_existing: true} : {error}
  })

  /*
   * Partition d'une nouvelle analyse : null (donnée plus tard) ou {pdf,
   * cut, countFirst} (découpe tout de suite ou non ; première mesure
   * comptée)
   */
  handle('dialog:newAnalyseScore', async () => {
    const ask = await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.dialogs.new_score')
      , detail:    t('ui.dialogs.new_score_detail')
      , buttons:   [t('ui.dialogs.later'), t('ui.dialogs.new_score_choose')]
      , defaultId: 1
      , cancelId:  0
    })
    if ( ask.response !== 1 ) return null
    const res = await showOpenDialog({
        title:      t('ui.dialogs.choose_pdf')
      , properties: ['openFile']
      , filters:    [{name: t('ui.dialogs.pdf_filter'), extensions: ['pdf']}]
    })
    if ( res.canceled || !res.filePaths.length ) return null
    const cut = await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.dialogs.cut_now')
      , detail:    t('ui.dialogs.cut_now_detail')
      , buttons:   [t('ui.dialogs.later'), t('ui.dialogs.cut_now_yes')]
      , defaultId: 1
      , cancelId:  0
    })
    if ( cut.response !== 1 ) return {pdf: res.filePaths[0], cut: false}
    const countFirst = await askCountFirstMeasure()
    return {pdf: res.filePaths[0], cut: null !== countFirst, countFirst: !!countFirst}
  })

  /*
   * Création d'une analyse : dossier, partition (copiée dans le dossier
   * de l'analyse) et, si demandé, découpe de la partition
   */
  handle('analyse:create', async (data) => {
    const analyse = createAnalyse(data, APP_VERSION)
    setCurrent(analyse.path)
    if ( data.score && data.cut ) {
      const out = fs.mkdtempSync(path.join(os.tmpdir(), 'decoupe-'))
      try {
        await runCutter({pdf: data.score, out, dpi: 300, quality: 90, countFirst: data.countFirst})
        analyse.replaceSystems(out)
        W().justCut = true
      } finally {
        fs.rmSync(out, {recursive: true, force: true})
      }
    }
    setTimeout(reloadWindow, 10)
    return analyse.path
  })

  /*
   * Découpe de la partition : choix du PDF (null si annulé), puis
   * découpe, qui remplace les systèmes et leurs numéros de mesure.
   */
  handle('analyse:chooseScorePdf', async () => {
    const analyse = requireCurrent()
    const res = await dialog.showOpenDialog(W().window, {
        title:       t('ui.dialogs.choose_pdf')
      , defaultPath: analyse.path
      , properties:  ['openFile']
      , filters:     [{name: t('ui.dialogs.pdf_filter'), extensions: ['pdf']}]
    })
    if ( res.canceled || !res.filePaths.length ) return null
    if ( analyse.systemsInFolder.length ) {
      const {response} = await dialog.showMessageBox(W().window, {
          type:      'warning'
        , message:   t('ui.dialogs.replace_systems')
        , detail:    t('ui.dialogs.replace_systems_detail', {count: analyse.systemsInFolder.length})
        , buttons:   [t('ui.buttons.cancel'), t('ui.buttons.replace')]
        , defaultId: 1
        , cancelId:  0
      })
      if ( response !== 1 ) return null
    }
    return res.filePaths[0]
  })

  // Compter et numéroter la première mesure (non : anacrouse) ?
  // @return true, false ou null (annulation)
  handle('dialog:countFirstMeasure', askCountFirstMeasure)

  handle('analyse:cutScore', async ({pdf, countFirst}) => {
    const analyse = requireCurrent()
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'decoupe-'))
    try {
      await runCutter({pdf, out, dpi: 300, quality: 90, countFirst})
      analyse.replaceSystems(out)
      W().justCut = true
    } finally {
      fs.rmSync(out, {recursive: true, force: true})
    }
    setTimeout(reloadWindow, 10)
  })

  handle('analyse:numberScore', async ({countFirst}) => {
    const analyse = requireCurrent()
    const images = analyse.systemsInFolder
    if ( !images.length ) throw new Error(t('errors.no_systems_to_number'))
    await runCutter({mode: 'numerotation', folder: analyse.systemsFolder, images, out: analyse.systemsFolder, countFirst})
    setTimeout(reloadWindow, 10)
  })

  handle('dialog:chooseFolder', async ({title}) => {
    const res = await showOpenDialog({
        title: title || t('ui.dialogs.choose_folder')
      , properties: ['openDirectory', 'createDirectory']
    })
    return res.canceled ? null : res.filePaths[0]
  })

  handle('analyse:exportHtml', ({code_html}) => {
    const htmlPath = exportToHtml(requireCurrent(), code_html)
    showInFinder(htmlPath, true)
    return htmlPath
  })

  handle('analyse:exportPdf', async (data) => {
    const pdfPath = await exportToPdf(requireCurrent(), data)
    showInFinder(pdfPath, true)
    return pdfPath
  })

  // Réduction de la taille du PDF possible (Ghostscript présent, #367)
  handle('export:canReduce', () => !!findGhostscript())

  handle('analyse:exportSvg', ({pages}) => {
    const folder = exportToSvg(requireCurrent(), pages)
    showInFinder(folder, true)
    return folder
  })

  // Types de liaison (cf. renderer/js/LiaisonEditor.js), communs à
  // toutes les analyses
  handle('liaisons:getTypes', () => AppPrefs.get('link_types') || {})
  handle('liaisons:saveTypes', ({types}) => AppPrefs.set({link_types: types}))
  // Aspects mémorisés des marques, par type de marque (#435)
  handle('aspects:get', () => AppPrefs.get('mark_aspects') || {})
  handle('aspects:save', ({aspects}) => AppPrefs.set({mark_aspects: aspects}))
  handle('aspects:confirmReplace', async ({name}) => {
    const {response} = await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.dialogs.replace_aspect', {name})
      , buttons:   [t('ui.dialogs.replace'), t('ui.buttons.cancel')]
      , defaultId: 0
      , cancelId:  1
    })
    return response == 0
  })
  handle('liaisons:confirmReplace', async ({name}) => {
    const {response} = await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.dialogs.replace_liaison', {name})
      , buttons:   [t('ui.dialogs.replace'), t('ui.buttons.cancel')]
      , defaultId: 0
      , cancelId:  1
    })
    return response == 0
  })

  // Épaisseur de bord par défaut changée (cf. PreferencesPanel#applyBorder) :
  // l'appliquer aussi aux marques qui ont la leur ? « Non » par défaut
  /* --- Commande vocale (cf. .claude/commande_vocale.md) --- */
  // Modèle téléchargé à la première activation (progression :
  // voice:progress), puis fenêtre cachée de reconnaissance (règles
  // propres, cf. renderer/voice.html). +test+ : fichier son de contrôle
  // (dossier voice des données) au lieu du micro.
  handle('voice:hasModel', () => hasModel(app.getPath('userData')))
  handle('voice:start', async ({words, test, log, muted, system} = {}) => {
    if ( voiceWindow && !voiceWindow.isDestroyed() ) return true
    await ensureModel(app.getPath('userData'), {
        fetchFn: url => net.fetch(url)
      , onProgress: p => W().window && W().window.webContents.send('voice:progress', p)
    })
    if ( !test && process.platform == 'darwin' && !(await systemPreferences.askForMediaAccess('microphone')) ) {
      throw new Error(t('errors.voice.no_microphone'))
    }
    voiceWindow = new BrowserWindow({show: false, webPreferences: {
        preload: path.join(APP_FOLDER, 'main', 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true
      , backgroundThrottling: false
        // (micro écouté sans clic dans cette fenêtre cachée)
      , autoplayPolicy: 'no-user-gesture-required'
    }})
    // (sans +words+ : phrases des commandes, cf. lib/voiceCommands.js)
    const q = new URLSearchParams({...(words ? {words: JSON.stringify(words)} : {}), ...(test ? {test} : {}), ...(log ? {log: String(log)} : {}), ...(muted ? {muted: '1'} : {}), ...(system ? {system} : {})})
    voiceWindow.loadURL(`sa://app/voice.html?${q}`)
    voiceWindow.on('closed', () => voiceWindow = null)
    // Journal de la fenêtre cachée (voice/voice.log des données), refait
    // à chaque activation
    const logFile = path.join(app.getPath('userData'), 'voice', 'voice.log')
    fs.writeFileSync(logFile, `${new Date().toISOString()} voice:start\n`)
    voiceWindow.webContents.on('console-message', (e) => {
      const line = `[voice:${e.level}] ${String(e.message).slice(0, 500)}  (${e.sourceId}:${e.lineNumber})`
      fs.appendFile(logFile, line + '\n', () => {})
      SMOKE && console.log(line)
    })
    // Fenêtre de reconnaissance perdue (plantage, chargement raté) : signalé
    const lost = (why) => {
      fs.appendFile(logFile, `${new Date().toISOString()} ${why}\n`, () => {})
      W().window && W().window.webContents.send('voice:status', {error: t('errors.voice.crashed')})
    }
    voiceWindow.webContents.on('render-process-gone', (e, d) => d.reason != 'clean-exit' && lost(`render-process-gone ${d.reason} ${d.exitCode}`))
    voiceWindow.webContents.on('did-fail-load', (e, code, desc) => code != -3 && lost(`did-fail-load ${code} ${desc}`))
    return true
  })
  // Écoute / muette (deux fois « m », cf. Voice.js)
  handle('voice:mute', ({muted}) => { voiceWindow && !voiceWindow.isDestroyed() && voiceWindow.webContents.send('voice:mute', {muted: !!muted}) ; return true })
  // Libellé de « Outils > Commande vocale > Activer/Désactiver »
  handle('menu:voice', ({on, mic}) => { voiceOn = !!on ; voiceMic = !!mic ; buildMenu() ; return true })
  handle('voice:stop', () => { voiceWindow && !voiceWindow.isDestroyed() && voiceWindow.close() ; voiceWindow = null ; return true })
  // (depuis la fenêtre cachée)
  handle('voice:heard', ({text, id}) => { W().window && W().window.webContents.send('voice:heard', {text, id}) ; return true })
  handle('voice:speech', ({id}) => { W().window && W().window.webContents.send('voice:speech', {id}) ; return true })
  handle('voice:status', (data) => {
    data && data.errorKey && (data = {error: t(`errors.voice.${data.errorKey}`)})
    data && data.error && fs.appendFile(path.join(app.getPath('userData'), 'voice', 'voice.log'), `${new Date().toISOString()} ${data.error}\n`, () => {})
    W().window && W().window.webContents.send('voice:status', data)
    return true
  })

  handle('app:themes', () => {
    const folder = path.join(ASSETS_FOLDER, 'themes')
    if ( !fs.existsSync(folder) ) return []
    return fs.readdirSync(folder).filter(n => n.endsWith('.yaml')).sort().map(n => {
      return Object.assign(loadYAML(path.join(folder, n), {}) || {}, {name: path.basename(n, '.yaml')})
    })
  })

  // Aperçu de la partition rapide (#333) : jamais de boite de dialogue
  handle('tools:previewImage', ({code}) => previewQuickScore(W().current, code))

  // Partition rapide (#328) : LilyPond introuvable → le télécharger ou
  // indiquer où il se trouve (puis nouvel essai)
  handle('tools:buildImage', async ({code, keepName}) => {
    const analyse = requireCurrent()
    while ( true ) {
      const res = await buildQuickScore(analyse, code, {keepName})
      if ( res.ok ) {
        res.images.length && writeClipboard(res.images[0])
        return res
      }
      if ( !res.lilypond_missing ) {
        return {ok: false, error: res.error == 'no_score' ? t('errors.tools.no_score') : t('errors.score_image_failed', {output: res.error})}
      }
      if ( SMOKE ) return {ok: false, lilypond_missing: true}
      const L = k => t(`ui.lilypond.${k}`)
      const {response} = await dialog.showMessageBox(W().window, {
          type: 'warning', message: L('missing'), detail: L('missing_detail')
        , buttons: [L('download'), L('choose'), t('ui.buttons.cancel')], defaultId: 0, cancelId: 2
      })
      if ( response === 0 ) { openUrl(LILYPOND_DOWNLOAD) ; return {ok: false, cancelled: true} }
      if ( response !== 1 ) return {ok: false, cancelled: true}
      const pick = await showOpenDialog({title: L('choose'), properties: ['openFile']})
      if ( pick.canceled || !pick.filePaths.length ) return {ok: false, cancelled: true}
      AppPrefs.set({lilypond_command: pick.filePaths[0]})
    }
  })

  /*
   * Menu contextuel d'un système. Renvoie la commande à exécuter par le
   * renderer (null si aucune).
   */
  handle('menu:systemContext', ({image, locked, measureLine}) => {
    const analyse = requireCurrent()
    const file = path.join(analyse.systemsFolder, path.basename(image))
    return new Promise(resolve => {
      const menu = Menu.buildFromTemplate([
          {label: t(locked ? 'ui.system_menu.unlock' : 'ui.system_menu.lock'), click: () => resolve('toggleLock')}
        , ...(measureLine ? [{type: 'separator'}, {label: t('ui.system_menu.measure_offset'), click: () => resolve('measureOffset')}] : [])
        , {type: 'separator'}
        , {label: t('ui.system_menu.fix_image'),      click: () => resolve('fixImage')}
        , {label: t('ui.system_menu.restore_image'),  enabled: analyse.hasOriginalImage(image), click: () => resolve('restoreImage')}
        , {type: 'separator'}
        , {label: t('ui.system_menu.open_image'),  click: () => showInFinder(file)}
        , {label: t('ui.system_menu.show_image'),  click: () => showInFinder(file, true)}
      ])
      // La fermeture du menu peut précéder le clic sur un de ses items
      menu.popup({window: W().window, callback: () => setTimeout(() => resolve(null), 200)})
    })
  })

  // Correction des images des systèmes (#253) : +images+ = [{name, data
  // (data URL)}], tous les systèmes copiés d'abord (images originales)
  handle('system:correct', ({images}) => {
    const analyse = requireCurrent()
    analyse.backupSystems()
    images.forEach(({name, data}) => {
      analyse.writeSystemImage(name, Buffer.from(String(data).replace(/^data:image\/[a-z]+;base64,/, ''), 'base64'))
    })
    written()
    return true
  })
  // « Remettre l'image originale » du système
  handle('system:restore', ({name}) => {
    const done = requireCurrent().restoreSystemImage(name)
    done && written()
    return done
  })
  handle('system:hasOriginal', ({name}) => requireCurrent().hasOriginalImage(name))

  // Copie (Alt + glisser) d'une image de partition rapide (#509) : son
  // propre fichier (et son .ly), pour être modifiée seule ; retourne son nom
  handle('images:duplicate', ({name}) => {
    const analyse = requireCurrent()
    const file = path.basename(String(name))
    const src = path.join(analyse.imagesFolder, file)
    if ( !fs.existsSync(src) ) return null
    const ext = path.extname(file), base = path.basename(file, ext).replace(/-\d+$/, '')
    let n = 2, copy
    while ( fs.existsSync(path.join(analyse.imagesFolder, copy = `${base}-${n}${ext}`)) ) n++
    fs.copyFileSync(src, path.join(analyse.imagesFolder, copy))
    const ly = path.join(analyse.imagesFolder, `${path.basename(file, ext)}.ly`)
    fs.existsSync(ly) && fs.copyFileSync(ly, path.join(analyse.imagesFolder, `${base}-${n}.ly`))
    written()
    return copy
  })

  // Image d'un extrait de partition (PNG) enregistrée dans le dossier
  // images de l'analyse ; retourne son nom
  handle('extract:save', ({id, data}) => {
    const analyse = requireCurrent()
    fs.mkdirSync(analyse.imagesFolder, {recursive: true})
    const name = `extrait-${Number(id)}.png`
    fs.writeFileSync(path.join(analyse.imagesFolder, name), Buffer.from(String(data).replace(/^data:image\/png;base64,/, ''), 'base64'))
    written()
    return name
  })

  // « Ouvrir l'image » d'un extrait : ouverte par l'application du système
  handle('extract:open', ({file}) => {
    showInFinder(path.join(requireCurrent().imagesFolder, path.basename(file)))
  })

  // Menu contextuel natif décrit par le renderer : +items+ = [{label,
  // value, enabled}] ou {type: 'separator'} ; retourne la valeur choisie
  handle('menu:popup', ({items, modifiers}) => {
    return new Promise(resolve => {
      const menu = Menu.buildFromTemplate(items.map(item => item.type == 'separator' ? item : {
          label: item.label, enabled: item.enabled !== false
          // (+modifiers+ : {value, shiftKey}, Maj tenue au choix, #475)
        , click: (mi, win, event) => resolve(modifiers ? {value: item.value, shiftKey: !!(event && event.shiftKey)} : item.value)
          // Item coché (p.e. « Épinglée », réglette, #311)
        , ...(undefined === item.checked ? {} : {type: 'checkbox', checked: !!item.checked})
      }))
      // La fermeture du menu peut précéder le clic sur un de ses items
      menu.popup({window: W().window, callback: () => setTimeout(() => resolve(null), 200)})
    })
  })

  // Coche de « Forme > Voir la forme » (état de l'analyse)
  // Couper, copier, coller le texte d'un champ de saisie (raccourcis du
  // menu Édition, cf. MarksClipboard)
  handle('edit:native', ({ope}) => {
    return nativeEdit(ope)
  })

  handle('forme:getMarks', () => formMarks())

  handle('menu:marksCount', ({selected, copied}) => {
    const n = {cut: selected | 0, copy: selected | 0, paste: copied | 0}
    if ( ['cut', 'copy', 'paste'].every(k => n[k] == W().marksCount[k]) ) return
    W().marksCount = n
    buildMenu()
  })

  handle('menu:portions', ({portions}) => {
    W().formPortions = Array.isArray(portions) ? portions : []
    buildMenu()
  })

  handle('menu:formShown', ({shown, enabled}) => {
    if ( W().formShown == !!shown && W().formEnabled == !!enabled ) return
    W().formShown = !!shown
    W().formEnabled = !!enabled
    buildMenu()
  })

  // Variables des textes (cf. renderer Variables.updateMenus)
  handle('menu:variables', ({general, custom, motifs}) => {
    W().variableNames = {general: general || [], custom: custom || [], motifs: motifs || []}
    buildMenu()
  })

  handle('clipboard:write', ({text}) => writeClipboard(String(text)))

  handle('menu:setDynamic', ({menus}) => {
    W().dynamicMenus = menus || []
    buildMenu()
  })

  // Nom de la fenêtre pour le système (listes de capture : OBS, Zoom…,
  // barre de titre de Windows et Linux), le même que celui de la bande
  // supérieure (#256)
  // Préférences de l'application affichées dans le panneau des
  // préférences (cf. Preferences_AppData, propriété app)
  handle('app:getPrefs', () => Object.fromEntries(APP_PANEL_PREFS.map(k => [k, AppPrefs.get(k)])))
  // Réglages de l'application, valables pour toutes les analyses sauf
  // celles qui les ont verrouillés (#346)
  handle('app:getDefaults', () => Object.assign({}, AppPrefs.get('defaults') || {}))
  handle('app:setDefault', ({key, value}) => {
    if ( !/^[a-z0-9_]+$/.test(String(key)) ) throw new Error(`Préférence inconnue : ${key}`)
    AppPrefs.set({defaults: Object.assign({}, AppPrefs.get('defaults') || {}, {[key]: value})})
  })
  handle('app:setPref', ({key, value}) => {
    if ( !APP_PANEL_PREFS.includes(key) ) throw new Error(`Préférence inconnue : ${key}`)
    AppPrefs.set({[key]: value})
  })
  // Version de l'application (#249)
  handle('app:checkVersion', () => checkVersion(APP_VERSION))
  handle('app:openDownloadPage', () => openUrl(DOWNLOAD_PAGE))
  handle('app:openManualPref', () => openManualPref())
  handle('menu:splitAccelerator', ({accelerator}) => {
    if ( !/^CmdOrCtrl\+(Shift\+)?\S$/.test(String(accelerator)) || accelerator == splitAccel ) return
    splitAccel = accelerator
    buildMenu()
  })
  handle('window:setTitle', ({title}) => {
    W().window && W().window.setTitle(String(title || '').trim() || t('ui.app.untitled'))
  })
  handle('window:setSize', ({width, height}) => {
    // (analyse suivie : taille de la fenêtre de l'analyste ignorée)
    if ( spectatorHere() || followingHere() ) return
    if ( W().window && width && height ) W().window.setSize(Math.round(width), Math.round(height))
  })

  /**
   * Fenêtre assez large pour +width+ (px de la page) : elle est élargie
   * si elle est plus étroite (jamais réduite). Si l'écran est trop
   * étroit, la fenêtre prend toute sa largeur et l'affichage est réduit.
   * @return le zoom de l'affichage
   */
  handle('window:fitWidth', ({width, zoom: chosen, sidebar}) => {
    if ( !W().window ) return 1
    // Spectateur : zoom réglé sur la fenêtre de l'analyste (cf. Partage.applyView)
    if ( spectatorHere() ) return W().window.webContents.getZoomFactor()
    // Zoom choisi enregistré avec l'analyse
    if ( chosen ) W().userZoom = Number(chosen) || 1
    const bounds = W().window.getBounds()
    const [contentW] = W().window.getContentSize()
    const chrome = bounds.width - contentW
    const area = screen.getDisplayMatching(bounds).workArea
    // Barre latérale du partage (#229) : place en plus, à droite
    sidebar = Number(sidebar) || 0
    let zoom = 1
    if ( contentW < width + sidebar ) {
      const outer = Math.min(width + sidebar + chrome, area.width)
      const x = Math.max(area.x, Math.min(bounds.x, area.x + area.width - outer))
      W().window.setBounds({x, y: bounds.y, width: outer, height: bounds.height})
      const available = outer - chrome - sidebar
      if ( available < width ) zoom = available / width
    }
    W().fitZoom = zoom
    return applyZoom()
  })

  // Fermeture avec une analyse non enregistrée : 'save', 'discard' ou
  // 'cancel' (la fermeture est alors abandonnée)
  handle('app:openManual', ({anchor}) => openManualAt(anchor))

  handle('app:confirmClose', async () => {
    clearTimeout(W().closeTimer)
    const {response} = await dialog.showMessageBox(W().window, {
        type:      'warning'
      , message:   t('ui.dialogs.unsaved')
      , detail:    t('ui.dialogs.unsaved_detail')
      , buttons:   [t('ui.dialogs.unsaved_save'), t('ui.dialogs.unsaved_discard'), t('ui.buttons.cancel')]
      , defaultId: 0
      , cancelId:  2
    })
    return ['save', 'discard', 'cancel'][response]
  })

  /* Partage à distance (cf. Partage.js) */
  handle('partage:state',    () => Partage.state(inPartage() || !partageFolder()))
  // Page chargée : fin de partage à annoncer
  handle('partage:ended',    () => Partage.takeEnded())
  handle('partage:identify', (data) => Partage.identify(data))
  handle('partage:validate', (data) => Partage.validate(data))
  handle('partage:reset',    () => Partage.reset())
  handle('partage:book',     () => Partage.book)
  handle('partage:saveBook', (data) => Partage.saveBook(data))
  handle('partage:start',    ({invites, pseudo, autosave}) => Partage.start({invites: invites || [], pseudo, autosave}))
  handle('partage:setAutosave', ({on}) => Partage.setAutosave({on}))
  // Analyse sans sauvegarde automatique : l'activer le temps du partage ?
  handle('partage:askAutosave', async () => {
    // Lancement de contrôle : réponse imposée (SA_SMOKE_DIALOG=oui|non)
    if ( SMOKE && process.env.SA_SMOKE_DIALOG ) return process.env.SA_SMOKE_DIALOG == 'oui'
    const {response} = await dialog.showMessageBox(W().window, {
        type:      'question'
      , message:   t('ui.partage.autosave_question')
      , detail:    t('ui.partage.autosave_detail')
      , buttons:   [t('ui.buttons.answer_no'), t('ui.partage.autosave_yes')]
      , defaultId: 1
      , cancelId:  0
    })
    return response == 1
  })
  handle('partage:stop',     () => Partage.stop())
  handle('partage:list',     () => Partage.list())
  handle('partage:accept',   ({id}) => Partage.accept({id}))
  handle('partage:leave',    () => Partage.leave())
  // La main (#221)
  handle('partage:ask',      () => Partage.ask())
  handle('partage:grant',    ({email}) => Partage.grant({email}))
  handle('partage:deny',     ({email}) => Partage.deny({email}))
  handle('partage:takeback', () => Partage.takeback())
  handle('partage:say',      ({text}) => Partage.say({text: String(text || '')}))
  handle('partage:view',     (v) => inPartage() && Partage.view(v))
  // Page du spectateur chargée : partie visible de l'analyste
  handle('partage:ready',    () => inPartage() && Partage.applyView())
  // Analyse d'un partage terminé enregistrée dans un dossier choisi
  handle('partage:saveAs', async () => {
    const analyse = requireCurrent()
    const res = await showOpenDialog({
        title: t('ui.dialogs.partage_save_as')
      , properties: ['openDirectory', 'createDirectory']
    })
    if ( res.canceled || !res.filePaths.length ) return null
    const base = String((analyse.infos && (analyse.infos.title || analyse.infos.titre)) || 'Analyse').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Analyse'
    let dest = path.join(res.filePaths[0], base), n = 1
    while ( fs.existsSync(dest) ) dest = path.join(res.filePaths[0], `${base} ${++n}`)
    fs.cpSync(analyse.path, dest, {recursive: true})
    setCurrent(dest)
    setTimeout(reloadWindow, 10)
    return dest
  })

  handle('app:closeReady', () => {
    W().closeAllowed = true
    setTimeout(() => W().window && W().window.close(), 10)
  })
}

/**
 * Dossier ouvert qui n'est pas une analyse (#230) : avec des images de
 * systèmes (dossier « systems ») ou une partition (PDF), proposition
 * d'y créer l'analyse ; sinon, erreur (sans le chemin du dossier).
 * @return {createHere: {folder, pdf, countFirst}} ou false (abandon)
 */
async function proposeAnalyseHere(folder){
  const systemsDir = path.join(folder, 'systems')
  const images = fs.existsSync(systemsDir) ? fs.readdirSync(systemsDir).filter(isSystemImage) : []
  const pdfs = images.length ? [] : fs.readdirSync(folder).filter(n => n.toLowerCase().endsWith('.pdf') && !n.startsWith('.'))
  if ( !images.length && !pdfs.length ) throw new Error(t('errors.not_an_analyse_folder'))
  const {response} = await dialog.showMessageBox(W().window, {
      type:      'question'
    , message:   t('ui.dialogs.make_here')
    , detail:    images.length
        ? t('ui.dialogs.make_here_systems', {count: images.length})
        : t(pdfs.length > 1 ? 'ui.dialogs.make_here_pdfs' : 'ui.dialogs.make_here_pdf', {name: pdfs[0], count: pdfs.length})
    , buttons:   [t('ui.buttons.cancel'), t('ui.buttons.create_analyse')]
    , defaultId: 1
    , cancelId:  0
  })
  if ( response !== 1 ) return false
  let pdf = null
  if ( !images.length ) {
    pdf = path.join(folder, pdfs[0])
    if ( pdfs.length > 1 ) {
      const res = await dialog.showOpenDialog(W().window, {
          title:       t('ui.dialogs.choose_pdf')
        , defaultPath: folder
        , properties:  ['openFile']
        , filters:     [{name: t('ui.dialogs.pdf_filter'), extensions: ['pdf']}]
      })
      if ( res.canceled || !res.filePaths.length ) return false
      pdf = res.filePaths[0]
    }
  }
  const countFirst = await askCountFirstMeasure()
  if ( null === countFirst ) return false
  return {createHere: {folder, pdf, countFirst}}
}

// Compter et numéroter la première mesure (non : anacrouse) ?
// @return true, false ou null (annulation)
async function askCountFirstMeasure(){
  const {response} = await dialog.showMessageBox(W().window, {
      type:      'question'
    , message:   t('ui.dialogs.count_first')
    , detail:    t('ui.dialogs.count_first_detail')
    , buttons:   [t('ui.buttons.cancel'), t('ui.dialogs.count_first_no'), t('ui.dialogs.count_first_yes')]
    , defaultId: 2
    , cancelId:  0
  })
  return response == 0 ? null : response == 2
}

/* --- Démarrage --- */

// Fenêtre du partage à distance (#220) : celle dont l'analyse est
// partagée ou suivie, sinon la fenêtre concernée (#515)
function partageFolder(){
  return (Partage.sharing && Partage.sharing.folder) || (Partage.following && Partage.following.folder) || (Partage.pendingStart && Partage.pendingStart.folder) || null
}
function partageCtx(){
  const folder = partageFolder()
  return (folder && ctxWithAnalyse(folder)) || W()
}
// La fenêtre +ctx+ est-elle celle du partage ? Les autres fenêtres
// l'ignorent (#530)
function inPartage(ctx = W()){
  const folder = partageFolder()
  return !!(folder && ctx && ctx.current && path.resolve(ctx.current.path) == path.resolve(folder))
}
function spectatorHere(){ return Partage.spectator && inPartage() }
function followingHere(){ return !!Partage.following && inPartage() }

app.whenReady().then(() => {
  // Lancement de contrôle (tests) sans fenêtre : jamais au premier plan,
  // ni dans le Dock (focus des autres applications, p.e. Paste.app)
  const background = SMOKE && !process.env.SA_SMOKE_SHOW && process.platform == 'darwin'
  if ( background ) app.setActivationPolicy('accessory')
  else if ( app.dock ) app.dock.setIcon(path.join(ASSETS_FOLDER, 'icons', 'icon.png'))
  // macOS : lettre tenue (saisie accélérée, saisie rapide) sans le menu
  // des variantes de la lettre (accents…) du système (#267)
  process.platform == 'darwin' && systemPreferences.setUserDefault('ApplePressAndHoldEnabled', 'boolean', false)
  registerProtocol()
  registerIpc()
  buildMenu()
  createWindow(findStartAnalyse())
  SMOKE || autoCheckVersion()
  Partage.init({
      window:     () => partageCtx().window
    , current:    () => partageCtx().current
    , openFolder: (folder) => winStore.run(partageCtx(), () => { setCurrent(folder) ; setTimeout(reloadWindow, 10) })
    , reload:     () => winStore.run(partageCtx(), () => setTimeout(reloadWindow, 10))
    , menu:       () => buildMenu()
  })
})

app.on('window-all-closed', () => app.quit())

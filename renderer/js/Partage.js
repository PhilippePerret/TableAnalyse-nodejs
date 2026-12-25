import { DCreate, DGet, listen } from './dom.js'
import { onRelease } from './KeyRelease.js'
import { invoke, onMain, IS_MIRROR, setSpectator } from './api.js'
import { message, erreur } from './lib/Message.js'
import { addPanelHead, panelMessage } from './Panneau.js'
import { AObjet } from './AObjet.js'
import { AMark } from './AMark.js'
import { Systeme } from './Systeme.js'
import { Variables } from './Variables.js'
import { Current } from './Current.js'
import { pref } from './Preferences.js'
import { t } from './i18n.js'
import { MenusBar } from './MenusBar.js'
/**
 * Partage
 * -------
 * Partage à distance de l'analyse (issue #220), côté interface (cf.
 * main/Partage.js) :
 *
 * - menu « Outils › Partage › Inviter… » : panneau des invitations (nom
 *   de l'analyste, adresses à inviter, adresses déjà invitées, groupes
 *   nommés) ; « Inviter » démarre le partage, rien d'autre à faire ;
 * - « Outils › Partage › Rejoindre… » : partages proposés (demandés au
 *   serveur) ; la première fois, adresse et code reçu par email ;
 * - bandeau « En partage » (analyste), « Analyse suivie » (spectateur) ;
 * - notifications en haut à droite (demandes de la main, fin du
 *   partage) ;
 * - spectateur : lecture seule (voile), même partie de l'analyse que
 *   l'analyste (cf. onView), marques actualisées à chaque
 *   enregistrement de l'analyste (cf. onUpdate).
 */
const T = (key, params) => t(`ui.partage.${key}`, params)
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const VIEW_DELAY = 80 // ms entre deux envois de la partie visible
const SIDEBAR = 300   // px : barre latérale de l'analyste (#229)

class PartageClass {

  init(){
    if ( IS_MIRROR ) return
    this.state = {}
    onMain('partage:state', this.setState.bind(this))
    onMain('partage:update', this.onUpdate.bind(this))
    onMain('partage:view', this.onView.bind(this))
    onMain('analyse:unlockable', this.setUnlockable.bind(this))
    onMain('partage:ended', this.onEnded.bind(this))
    onMain('partage:message', ({error, notice}) => error ? erreur(error) : (notice && message(notice)))
    onMain('partage:event', ({text}) => this.logEvent(text))
    onMain('partage:said', this.showSaid.bind(this))
    invoke('partage:state').then(s => this.setState(s)).catch(err => console.error(err))
    invoke('partage:ended').then(raison => raison && this.onEnded({raison})).catch(err => console.error(err))
    // Analyste (ou spectateur qui a la main) : partie visible envoyée
    const sendView = () => {
      if ( !this.state.sender ) return
      clearTimeout(this.viewTimer)
      this.viewTimer = setTimeout(() => {
        // (sans la barre latérale de l'analyste)
        const bar = DGet('#partage-sidebar')
        const w = window.innerWidth - (bar ? bar.getBoundingClientRect().width : 0)
        invoke('partage:view', {x: window.scrollX, y: window.scrollY, w, h: window.innerHeight}).catch(() => {})
      }, VIEW_DELAY)
    }
    this.sendView = sendView
    window.addEventListener('scroll', sendView, {passive: true})
    window.addEventListener('resize', sendView)
  }

  setState(s){
    const wasSender = !!(this.state && this.state.sender)
    this.state = s || {}
    // Sauvegarde automatique le temps du partage (#225)
    Current.forceAutosave = !!(this.state.sender && this.state.autosave)
    // Main reçue : même question que l'analyste au début du partage
    if ( this.state.sender && this.state.following && this.state.autosave === null ) setTimeout(() => this.askAutosave(), 1500)
    this.updateBanner()
    this.updateSidebar()
    this.state.sender && !wasSender && this.sendView && this.sendView()
  }

  /* --- Bandeau --- */

  updateBanner(){
    const s = this.state
    let banner = DGet('#partage-bandeau')
    const locked = !!(this.spectator && this.spectator.locked)
    // (analyste : barre latérale, cf. updateSidebar)
    if ( !s.following && !locked ) return banner && banner.remove()
    if ( !banner ) {
      banner = DCreate('DIV', {id: 'partage-bandeau', class: 'panneau-ui'})
      document.body.appendChild(banner)
    }
    banner.innerHTML = ''
    const button = (label, channel) => {
      const btn = DCreate('BUTTON', {text: label})
      listen(btn, 'click', () => invoke(channel).catch(err => erreur(err.message)))
      return btn
    }
    // Analyse ouverte d'abord dans une autre table (#534)
    if ( locked ) return banner.appendChild(DCreate('SPAN', {text: T('banner_locked')}))
    const sep = ' · '
    const off = s.online ? '' : sep + T('reconnecting')
    if ( s.following ) {
      const f = s.following
      let text = f.control ? T('banner_control', {pseudo: esc(f.pseudo)}) : T('banner_following', {pseudo: esc(f.pseudo)})
      if ( !f.control && f.controller ) text += sep + T('controller', {pseudo: esc(f.controller)})
      if ( f.asked ) text += sep + T('asked')
      if ( off ) text += off
      else if ( f.ownerPresent === false ) text += sep + T('owner_absent', {pseudo: esc(f.pseudo)})
      banner.appendChild(DCreate('SPAN', {text}))
      f.control || f.asked || banner.appendChild(button(T('ask'), 'partage:ask'))
      banner.appendChild(button(T('quit'), 'partage:leave'))
    }
  }

  /* --- Barre latérale de l'analyste (#229) --- */

  /**
   * Partage en cours (créateur du partage) : barre à droite de la
   * fenêtre (élargie d'autant, cf. main window:fitWidth), avec le
   * nombre de spectateurs, la main, les demandes de la main, les
   * événements, le bouton de fin du partage et le message aux
   * spectateurs.
   */
  updateSidebar(){
    const s = this.state
    let bar = DGet('#partage-sidebar')
    if ( !s.sharing ) {
      if ( bar ) {
        bar.remove()
        this.setSidebarWidth(0)
      }
      return
    }
    bar || (bar = this.buildSidebar())
    const {connected, invited, given} = s.sharing
    this.sbInvited.textContent = invited
    this.sbConnected.textContent = connected
    this.sbOffline.classList.toggle('hidden', !!s.online)
    // La main
    this.sbHand.innerHTML = ''
    if ( given ) {
      const btn = DCreate('BUTTON', {class: 'btn-default', text: T('takeback')})
      listen(btn, 'click', () => invoke('partage:takeback').catch(err => erreur(err.message)))
      this.sbHand.append(DCreate('DIV', {text: T('banner_given', {pseudo: `<b>${esc(given)}</b>`})}), btn)
    }
    // Demandes de la main
    this.sbRequests.innerHTML = ''
    ;(s.requests || []).forEach(({email, pseudo}) => {
      const deny  = DCreate('BUTTON', {text: T('deny')})
      const grant = DCreate('BUTTON', {class: 'btn-default', text: T('grant')})
      listen(deny,  'click', () => invoke('partage:deny', {email}).catch(err => erreur(err.message)))
      listen(grant, 'click', () => invoke('partage:grant', {email}).catch(err => erreur(err.message)))
      this.sbRequests.appendChild(DCreate('DIV', {class: 'partage-sb-request', inner: [
          DCreate('DIV', {text: T('request', {pseudo: `<b>${esc(pseudo)}</b>`})})
        , DCreate('DIV', {class: 'partage-sb-buttons', inner: [deny, grant]})
      ]}))
    })
  }

  buildSidebar(){
    const line = (label, value) => DCreate('DIV', {class: 'partage-sb-line', inner: [DCreate('SPAN', {text: label}), value]})
    this.sbInvited   = DCreate('B', {text: '0'})
    this.sbConnected = DCreate('B', {text: '0'})
    this.sbOffline   = DCreate('DIV', {class: 'partage-sb-offline hidden', text: T('reconnecting')})
    this.sbHand      = DCreate('DIV', {class: 'partage-sb-hand'})
    this.sbRequests  = DCreate('DIV', {class: 'partage-sb-requests'})
    this.sbLog       = DCreate('DIV', {class: 'partage-sb-log'})
    const stop = DCreate('BUTTON', {class: 'partage-sb-stop', text: T('stop_sharing')})
    listen(stop, 'click', () => invoke('partage:stop').catch(err => erreur(err.message)))
    const area = DCreate('TEXTAREA', {class: 'partage-sb-say', rows: '3', placeholder: T('say_ph')})
    const send = DCreate('BUTTON', {text: T('say_send')})
    const say = () => {
      const text = area.value.trim()
      if ( !text ) return
      invoke('partage:say', {text}).then(() => { area.value = '' ; this.logEvent(T('said_log')) }).catch(err => erreur(err.message))
    }
    listen(send, 'click', say)
    // Entrée : envoi ; Maj + Entrée : retour à la ligne
    listen(area, 'keydown', (e) => {
      e.stopPropagation()
      if ( e.key == 'Enter' && !e.shiftKey ) onRelease(e, say)
    })
    ;['keypress', 'keyup'].forEach(type => listen(area, type, (e) => e.stopPropagation()))
    const bar = DCreate('DIV', {id: 'partage-sidebar', class: 'panneau-ui', inner: [
        DCreate('DIV', {class: 'partage-sb-title', text: T('sidebar_title')})
      , line(T('sb_invited'), this.sbInvited)
      , line(T('sb_connected'), this.sbConnected)
      , this.sbOffline
      , this.sbHand
      , this.sbRequests
      , this.sbLog
      , DCreate('DIV', {class: 'partage-sb-bottom', inner: [stop, DCreate('LABEL', {text: T('say_label')}), area, DCreate('DIV', {class: 'partage-sb-buttons', inner: [send]})]})
    ]})
    ;['click', 'dblclick', 'mousedown'].forEach(type => listen(bar, type, (e) => e.stopPropagation()))
    document.body.appendChild(bar)
    this.setSidebarWidth(SIDEBAR)
    return bar
  }

  // Place de la barre latérale : fenêtre élargie (ou analyse réduite)
  setSidebarWidth(width){
    Current.sidebar = width
    document.documentElement.classList.toggle('partage-sidebar', !!width)
    Current.analyse && !this.spectator && Current.analyse.fitWindowToSystems().then(() => this.sendView && this.sendView())
  }

  // Événement du partage (arrivée, départ…) : dans la barre latérale
  logEvent(text){
    if ( !this.sbLog || !DGet('#partage-sidebar') ) return message(text, {duration: 4000})
    const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
    this.sbLog.insertBefore(DCreate('DIV', {class: 'partage-sb-event', text: `<span>${time}</span> ${text}`}), this.sbLog.firstChild)
  }

  // Spectateur : message de l'analyste, dans un panneau
  showSaid({pseudo, text}){
    const panel = DCreate('DIV', {class: 'partage-panneau partage-said', inner: [
        DCreate('P', {text: T('said', {pseudo: `<b>${esc(pseudo)}</b>`, text: `<i>${esc(text).replace(/\n/g, '<br>')}</i>`})})
      , DCreate('DIV', {class: 'buttons'})
    ]})
    document.body.appendChild(panel)
    addPanelHead(panel, {title: T('said_title'), onClose: () => panel.remove()})
  }

  /* --- Notifications (en haut à droite) --- */

  notifBox(){
    let box = DGet('#partage-notifs')
    box || document.body.appendChild(box = DCreate('DIV', {id: 'partage-notifs'}))
    return box
  }

  notify({text, detail, buttons, invitation}){
    const btns = buttons.map(b => {
      const btn = DCreate('BUTTON', {class: b.default ? 'btn-default' : '', text: b.label})
      listen(btn, 'click', (e) => { e.stopPropagation() ; notif.remove() ; b.action && b.action() })
      return btn
    })
    const notif = DCreate('DIV', {class: 'partage-notif panneau-ui', inner: [
        DCreate('DIV', {class: 'partage-notif-text', text})
      , ...(detail ? [DCreate('DIV', {class: 'partage-notif-detail', text: detail})] : [])
      , DCreate('DIV', {class: 'partage-notif-buttons', inner: btns})
    ]})
    invitation && (notif.dataset.invitation = invitation)
    listen(notif, 'click', (e) => e.stopPropagation())
    this.notifBox().appendChild(notif)
    return notif
  }

  // Question de la sauvegarde automatique (celui qui prend la main)
  async askAutosave(){
    if ( this.askingAutosave ) return
    this.askingAutosave = true
    try {
      const on = pref('autosave') ? false : await invoke('partage:askAutosave')
      await invoke('partage:setAutosave', {on})
    } catch(err) { console.error(err) }
    finally { this.askingAutosave = false }
  }

  async accept(id){
    try {
      // Analyse courante modifiée : enregistrée avant de la quitter
      const { Analyse } = await import('./Analyse.js')
      if ( Analyse.current && Analyse.current.modified && !this.spectator ) await Analyse.saveIfModified()
      await invoke('partage:accept', {id})
      message(T('loading'))
    } catch(err) { erreur(err.message) }
  }

  // Fin du partage (analyste) ou partage disparu : l'analyse est au spectateur
  onEnded({raison}){
    if ( raison == 'gone' ) return message(T('gone'))
    this.notify({
        text:   T(raison == 'absent' ? 'ended_absent' : 'ended')
      , detail: T('ended_detail')
      , buttons: [
            {label: t('ui.buttons.ok')}
          , {label: T('save_as'), default: true, action: () => invoke('partage:saveAs').catch(err => erreur(err.message))}
        ]
    })
  }

  /* --- Spectateur --- */

  /**
   * Analyse suivie (données de l'ouverture, cf. main analyse:getCurrent) :
   * lecture seule ; aucune action, aucun défilement propre.
   */
  enterSpectator(info){
    this.spectator = info
    setSpectator(true)
    document.documentElement.classList.add('partage-spectateur')
    document.body.appendChild(DCreate('DIV', {id: 'partage-voile'}))
    // Analyse ouverte d'abord dans une autre table (#534) : défilement
    // propre permis
    const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']
    const scrolling = (e) => info.locked && (e.type == 'wheel' || (e.type.startsWith('key') && SCROLL_KEYS.includes(e.key)))
    const allowed = (e) => scrolling(e) || e.target instanceof Element && e.target.closest('#partage-bandeau, #partage-notifs, #partage-sidebar, .panneau-ui, #unlock-button')
      // « Demander la main » : ⌘/Ctrl + Maj + P (#258)
      || (e.type.startsWith('key') && (e.metaKey || e.ctrlKey) && e.shiftKey && String(e.key).toLowerCase() == 'p')
      || (e.type == 'keyup' && ['Meta', 'Control'].includes(e.key))
    ;['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'].forEach(type => {
      window.addEventListener(type, (e) => {
        if ( allowed(e) ) return
        e.stopImmediatePropagation()
        ;(type == 'contextmenu' || type == 'wheel') && e.preventDefault()
      }, {capture: true, passive: false})
    })
    ;['keydown', 'keypress', 'keyup'].forEach(type => {
      window.addEventListener(type, (e) => {
        if ( allowed(e) ) return
        e.stopImmediatePropagation()
        e.metaKey || e.ctrlKey || e.preventDefault()
      }, true)
    })
    // Menus qui agissent sur l'analyse : inactifs (#512)
    MenusBar.update()
    if ( info.locked ) {
      document.documentElement.classList.add('analyse-bloquee')
      this.setUnlockable(!!info.unlockable)
      return this.updateBanner()
    }
    this.updateBanner()
    invoke('partage:ready').catch(() => {})
  }

  /**
   * Analyse bloquée (#534), plus modifiable dans aucune autre table :
   * bouton « Débloquer » dans la bande de titre (+on+ vrai), qui la
   * rend modifiable ici et la recharge
   */
  setUnlockable(on){
    let btn = DGet('#unlock-button')
    if ( !on || !(this.spectator && this.spectator.locked) ) return btn && btn.remove()
    if ( btn ) return
    btn = DCreate('BUTTON', {id: 'unlock-button', text: T('unlock')})
    listen(btn, 'click', () => invoke('analyse:unlock').catch(err => erreur(err.message)))
    const band = DGet('#titlebar')
    band.insertBefore(btn, band.firstChild)
  }

  // Même partie de l'analyse que l'analyste (zoom réglé par main)
  onView({x, y, zoom}){
    if ( !this.spectator ) return
    document.documentElement.style.setProperty('--ui-zoom', String(1 / zoom))
    window.scrollTo(x, y)
  }

  /**
   * Enregistrement de l'analyste : marques refaites (les systèmes et
   * leurs images restent en place) ; systèmes déplacés ou préférences
   * changées : page rechargée.
   */
  async onUpdate(){
    if ( !this.spectator ) return
    const analyse = Current.analyse
    try {
      const data = await invoke('analyse:getCurrent')
      if ( !analyse || !data ) return location.reload()
      // Préférences changées (hors défilement, fenêtre, zoom ; une
      // préférence ajoutée avec sa valeur par défaut ne compte pas)
      const IGNORED = ['last_scroll', 'window_width', 'window_height', 'zoom']
      const oldPrefs = analyse.data.preferences || {}
      const prefsChanged = Object.entries(data.preferences || {}).some(([k, v]) => !IGNORED.includes(k) && k in oldPrefs && JSON.stringify(v) !== JSON.stringify(oldPrefs[k]))
      const sysKey = (list) => JSON.stringify((list || []).map(s => [s.image_name, s.top, s.left, s.height, s.locked]))
      if ( prefsChanged || sysKey(data.systems) != sysKey(analyse.data.systems) ) return location.reload()
      analyse.data.preferences = data.preferences
      analyse.loading = true
      AObjet.items.filter(o => !o.isSystem).forEach(o => { try { o.destroy() } catch(err) {} })
      const systems = AObjet.items.filter(o => o.isSystem)
      AObjet.init()
      systems.forEach(s => AObjet.add(s))
      analyse.data.analyse_tags = data.analyse_tags
      analyse.data.infos = data.infos
      analyse._tags = undefined
      analyse.tags.forEach(tag => tag.build_and_observe())
      Variables.refresh()
      Systeme.placeMeasureNumbers()
      analyse.loading = false
    } catch(err) {
      console.error(err)
      location.reload()
    }
  }

  /* --- Panneaux --- */

  // Menu « Outils › Partage › Inviter… »
  async openInvite(){
    try {
      const [book, state] = await Promise.all([invoke('partage:book'), invoke('partage:state')])
      this.buildInvitePanel(book, state)
    } catch(err) { erreur(err.message) }
  }

  // Menu « Outils › Partage › Rejoindre… »
  async openJoin(){
    try {
      const s = await invoke('partage:state')
      if ( !s.identity || !s.identity.email ) return this.openCode()
      this.join()
    } catch(err) { erreur(err.message) }
  }

  // Partages proposés : choix de l'analyse, puis « Rejoindre »
  async join(){
    const [shares, s] = await Promise.all([invoke('partage:list'), invoke('partage:state')])
    this.buildJoinPanel(shares, s.identity && s.identity.email)
  }

  closePanel(){
    this.panel && this.panel.remove()
    this.panel = null
  }

  makePanel(id, title, inner, buttons){
    this.closePanel()
    const panel = DCreate('DIV', {id, class: 'partage-panneau', inner: [
        ...inner
      , DCreate('DIV', {class: 'buttons', inner: buttons})
    ]})
    document.body.appendChild(panel)
    this.panel = panel
    addPanelHead(panel, {title, onClose: this.closePanel.bind(this), messages: true})
    return panel
  }

  /**
   * Spectateur, la première fois : adresse et code reçu par email
   * (« Recevoir un nouveau code » si l'email est perdu)
   */
  openCode(){
    const email = DCreate('INPUT', {type: 'text', inputmode: 'email', class: 'partage-email', placeholder: T('email_ph')})
    const code  = DCreate('INPUT', {type: 'text', class: 'partage-code', maxlength: '6', inputmode: 'numeric', placeholder: '000000'})
    const btnNew  = DCreate('BUTTON', {class: 'partage-new-code', text: T('new_code')})
    const btnJoin = DCreate('BUTTON', {class: 'btn-default', text: T('join')})
    // Libellés discrets au-dessus des champs, « Nouveau code » à droite
    // du code
    // (largeur : celle de la ligne du code, cf. main.css)
    this.makePanel('partage_code', T('join_title'), [DCreate('DIV', {class: 'partage-fields', inner: [
        DCreate('P', {class: 'partage-intro', text: T('code_intro')})
      , DCreate('LABEL', {class: 'partage-lab', text: T('email')}), email
      , DCreate('LABEL', {class: 'partage-lab', text: T('code')})
      , DCreate('DIV', {class: 'partage-code-line', inner: [code, btnNew]})
    ]})], [btnJoin])
    email.focus()
    // Adresse et code vérifiés avant tout envoi au serveur
    const check = (withCode) => {
      const e = email.value.trim()
      const err = !e ? 'no_email' : (!isEmail(e) ? 'email' : (withCode && !code.value.trim() ? 'no_code' : null))
      if ( err ) panelMessage(this.panel, t(`errors.partage.${err}`), {error: true})
      return !err
    }
    listen(btnNew, 'click', async () => {
      if ( !check(false) ) return
      try {
        await invoke('partage:identify', {email: email.value.trim()})
        panelMessage(this.panel, T('code_sent', {email: esc(email.value.trim())}))
        code.focus()
      } catch(err) { panelMessage(this.panel, err.message, {error: true}) }
    })
    listen(btnJoin, 'click', async () => {
      if ( !check(true) ) return
      try {
        await invoke('partage:validate', {email: email.value.trim(), code: code.value.trim()})
        this.closePanel()
        await this.join()
      } catch(err) { panelMessage(this.panel, err.message, {error: true}) }
    })
  }

  /**
   * Invitations (#364) : nom vu des spectateurs ; « Invités » : adresses
   * déjà invitées (cases) et nouvelles adresses (champ multiligne) ;
   * « Groupes » : clic sur un groupe = sélection (ses adresses cochées),
   * « Actualiser le groupe », « Créer nouveau groupe ». « Inviter » : c'est tout.
   */
  buildInvitePanel(book, state){
    let {contacts, groups} = book
    const checked = new Set()
    const name     = DCreate('INPUT', {type: 'text', class: 'partage-pseudo', maxlength: '40', placeholder: T('pseudo_ph')})
    name.value = state.pseudo || ''
    const area     = DCreate('TEXTAREA', {class: 'partage-addresses', rows: '5', placeholder: T('addresses_ph')})
    const listBox  = DCreate('DIV', {class: 'partage-list partage-contacts'})
    const groupBox = DCreate('DIV', {class: 'partage-list partage-groups'})
    const gname    = DCreate('INPUT', {type: 'text', class: 'partage-gname', placeholder: T('group_name_ph')})
    const btnGroup = DCreate('BUTTON', {class: 'partage-gcreate', text: T('group_create')})
    const btnActu  = DCreate('BUTTON', {class: 'partage-gupdate', text: T('group_update')})
    const count    = DCreate('DIV', {class: 'partage-count'})
    const btnInvite = DCreate('BUTTON', {class: 'btn-default partage-btn-invite', text: T('invite')})
    // Groupe sélectionné (clic sur sa ligne)
    let selGroup = null

    // Adresses du champ (une par ligne, ou séparées par virgules, espaces…)
    const typed = () => area.value.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean)
    const chosen = () => [...new Set([...checked, ...typed()])]
    const save = async () => {
      try { ({contacts, groups} = await invoke('partage:saveBook', {contacts, groups})) } catch(err) { panelMessage(this.panel, err.message, {error: true}) }
    }
    const delBtn = (onDelete) => {
      const del = DCreate('SPAN', {class: 'partage-del', title: T('remove'), text: '×'})
      listen(del, 'click', (e) => { e.stopPropagation() ; onDelete() })
      return del
    }
    const row = (label, isOn, onToggle, onDelete) => {
      const cb = DCreate('INPUT', {type: 'checkbox'})
      cb.checked = isOn
      listen(cb, 'change', () => onToggle(cb.checked))
      return DCreate('DIV', {class: 'partage-row', inner: [DCreate('LABEL', {inner: [cb, DCreate('SPAN', {text: label})]}), delBtn(onDelete)]})
    }
    // Clic sur un groupe : sélectionné, ses adresses cochées ; nouveau
    // clic : désélectionné, ses adresses décochées
    const selectGroup = (gn) => {
      const prev = selGroup
      if ( prev && groups[prev] ) groups[prev].forEach(e => checked.delete(e))
      selGroup = prev == gn ? null : gn
      if ( selGroup ) groups[selGroup].forEach(e => checked.add(e))
      render()
    }
    const updateCount = () => {
      const n = chosen().length
      count.textContent = T(n > 1 ? 'count_many' : 'count_one', {n})
      btnInvite.disabled = n == 0
    }
    const render = () => {
      listBox.innerHTML = ''
      contacts.length || listBox.appendChild(DCreate('DIV', {class: 'partage-empty', text: T('no_contacts')}))
      contacts.forEach(email => listBox.appendChild(row(esc(email), checked.has(email)
        , (on) => { on ? checked.add(email) : checked.delete(email) ; render() }
        , () => { checked.delete(email) ; contacts = contacts.filter(e => e != email) ; save().then(render) }
      )))
      groupBox.innerHTML = ''
      Object.keys(groups).length || groupBox.appendChild(DCreate('DIV', {class: 'partage-empty', text: T('no_groups')}))
      selGroup && !groups[selGroup] && (selGroup = null)
      Object.entries(groups).forEach(([gn, list]) => {
        const div = DCreate('DIV', {class: `partage-row partage-group${gn == selGroup ? ' selected' : ''}`, inner: [
            DCreate('SPAN', {class: 'partage-gn', text: `${esc(gn)} <span class="partage-n">(${list.length})</span>`})
          , delBtn(() => { gn == selGroup && (selGroup = null) ; delete groups[gn] ; save().then(render) })
        ]})
        div.dataset.group = gn
        listen(div, 'click', () => selectGroup(gn))
        groupBox.appendChild(div)
      })
      btnActu.style.visibility = selGroup ? 'visible' : 'hidden'
      updateCount()
    }
    listen(area, 'input', updateCount)
    // « Actualiser le groupe » : la sélection courante remplace ses adresses
    listen(btnActu, 'click', () => {
      if ( !selGroup ) return
      const list = chosen()
      if ( !list.length ) return panelMessage(this.panel, T('group_empty'), {error: true})
      if ( list.some(e => !isEmail(e)) ) return panelMessage(this.panel, T('bad_email_list', {list: esc(list.filter(e => !isEmail(e)).join(', '))}), {error: true})
      groups[selGroup] = list
      save().then(render)
    })
    // Entrée dans le nom du groupe : création du groupe (pas l'invitation)
    listen(gname, 'keydown', (e) => {
      if ( e.key == 'Enter' && !e.isComposing ) return onRelease(e, () => btnGroup.click())
    })
    listen(btnGroup, 'click', () => {
      const gn = gname.value.trim()
      if ( !gn ) return panelMessage(this.panel, T('group_name_required'), {error: true})
      const list = chosen()
      if ( !list.length ) return panelMessage(this.panel, T('group_empty'), {error: true})
      if ( list.some(e => !isEmail(e)) ) return panelMessage(this.panel, T('bad_email_list', {list: esc(list.filter(e => !isEmail(e)).join(', '))}), {error: true})
      groups[gn] = list
      selGroup = gn
      gname.value = ''
      save().then(render)
    })
    listen(btnInvite, 'click', async () => {
      if ( !name.value.trim() ) return panelMessage(this.panel, T('pseudo_required'), {error: true})
      const invites = chosen()
      const bad = invites.filter(e => !isEmail(e))
      if ( bad.length ) return panelMessage(this.panel, T('bad_email_list', {list: esc(bad.join(', '))}), {error: true})
      try {
        btnInvite.disabled = true
        // Sans sauvegarde automatique, les spectateurs ne suivraient pas :
        // l'activer le temps du partage ?
        const autosave = !state.sharing && !pref('autosave') ? await invoke('partage:askAutosave') : false
        await invoke('partage:start', {invites, pseudo: name.value.trim(), autosave})
        this.closePanel()
        // (message temporisé, #228)
        message(T('invited_sent'), {duration: 3000})
      } catch(err) { btnInvite.disabled = false ; panelMessage(this.panel, err.message, {error: true}) }
    })
    this.makePanel('partage_invite', T('invite_title'), [
        DCreate('FIELDSET', {class: 'partage-fs-name', inner: [DCreate('LABEL', {text: T('invite_name')}), name]})
      , DCreate('FIELDSET', {class: 'partage-fs-invites', inner: [
            DCreate('LEGEND', {text: T('invitees')})
          , DCreate('DIV', {class: 'partage-cols', inner: [
                DCreate('DIV', {inner: [DCreate('LABEL', {text: T('contacts')}), listBox]})
              , DCreate('DIV', {inner: [DCreate('LABEL', {text: T('addresses')}), area]})
            ]})
        ]})
      , DCreate('FIELDSET', {class: 'partage-fs-groups', inner: [
            DCreate('LEGEND', {text: T('groups')})
          , DCreate('DIV', {class: 'partage-cols', inner: [
                groupBox
              , DCreate('DIV', {class: 'partage-gright', inner: [
                    DCreate('DIV', {inner: [btnActu]})
                  , DCreate('DIV', {inner: [gname, btnGroup]})
                ]})
            ]})
        ]})
      , count
    ], [btnInvite])
    ;(name.value ? area : name).focus()
    render()
  }

  // Partages proposés : une carte par partage (choisie : bord vert),
  // bouton « Rejoindre » ; aucun : adresse attendue rappelée (#502) ;
  // « Réinitialiser » : adresse oubliée, nouvelle saisie
  buildJoinPanel(shares, email = ''){
    const list = DCreate('DIV', {class: 'partage-cards'})
    shares.length || list.appendChild(DCreate('DIV', {class: 'partage-empty', text: T('no_share', {email: `<br><b>${esc(email || '')}</b>`})}))
    let chosen = shares.length ? shares[0].id : null
    shares.forEach((sh, i) => {
      const card = DCreate('DIV', {class: 'partage-card' + (i == 0 ? ' selected' : ''), 'data-id': sh.id, inner: [
          DCreate('SPAN', {class: 'partage-card-title',  text: esc(String(sh.titre || '').trim() || t('ui.app.untitled'))})
        , DCreate('SPAN', {class: 'partage-card-pseudo', text: T('shared_by', {pseudo: esc(sh.pseudo)})})
      ]})
      listen(card, 'click', () => {
        chosen = sh.id
        list.querySelectorAll('div.partage-card').forEach(c => c.classList.toggle('selected', c === card))
      })
      listen(card, 'dblclick', () => { this.closePanel() ; this.accept(sh.id) })
      list.appendChild(card)
    })
    const btnReset = DCreate('BUTTON', {class: 'partage-reset', text: T('reset')})
    listen(btnReset, 'click', async () => {
      try { await invoke('partage:reset') ; this.openCode() }
      catch(err) { panelMessage(this.panel, err.message, {error: true}) }
    })
    const btn = DCreate('BUTTON', {class: 'btn-default', text: T('join')})
    btn.disabled = !shares.length
    listen(btn, 'click', () => {
      if ( !chosen ) return
      this.closePanel()
      this.accept(chosen)
    })
    this.makePanel('partage_join', T('join_title'), [list], [btnReset, btn])
  }
}

export const Partage = new PartageClass()

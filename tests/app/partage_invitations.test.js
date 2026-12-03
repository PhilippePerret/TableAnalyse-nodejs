// Panneau « Partage › Inviter… » (#364) : trois cadres (nom, « Invités »,
// « Groupes »), « Déjà invités » à gauche et « Nouvelles adresses à
// inviter » à droite (non redimensionnable), groupes sélectionnés par un
// clic sur leur ligne, « Actualiser le groupe », « Créer nouveau groupe »
// (Entrée dans le nom du groupe), « Inviter » vert et gros, Entrée
const { Partage } = await T.imp('Partage')

const panel = () => document.querySelector('#partage_invite')
const q = sel => panel().querySelector(sel)
const groupRow = gn => [...panel().querySelectorAll('div.partage-group')].find(d => d.dataset.group == gn)
const contactBox = email => [...panel().querySelectorAll('div.partage-contacts div.partage-row')]
  .find(d => d.textContent.includes(email)).querySelector('input[type=checkbox]')
const checkedContacts = () => [...panel().querySelectorAll('div.partage-contacts div.partage-row')]
  .filter(d => d.querySelector('input').checked).map(d => d.querySelector('label span').textContent).sort()
const realClick = async el => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
}
const book = () => T.invoke('partage:book')
// « Inviter » : clic intercepté (aucun partage lancé)
let invites = 0
const trapInvite = () => panel().addEventListener('click', (e) => {
  if ( e.target.classList.contains('partage-btn-invite') ) { ++invites ; e.stopImmediatePropagation() }
}, true)

const CONTACTS = Array.from({length: 30}, (_, i) => `eleve${String(i).padStart(2, '0')}@exemple.fr`)
await T.invoke('partage:saveBook', {contacts: CONTACTS, groups: {'Classe A': [CONTACTS[0], CONTACTS[1]], 'Classe B': [CONTACTS[2]]}})

T.test('mise en forme : trois cadres, deux colonnes, libellés', async () => {
  await Partage.openInvite()
  await T.until(() => panel(), 'panneau ouvert')
  const fs = [...panel().querySelectorAll('fieldset')]
  T.eq(fs.length, 3, 'trois cadres')
  T.no(fs[0].querySelector('legend'), 'nom sans titre')
  T.eq(fs.slice(1).map(f => f.querySelector('legend').textContent), ['Invités', 'Groupes'], 'titres des cadres')
  T.ok(fs[0].querySelector('input.partage-pseudo'), 'nom dans le premier cadre')
  const name = q('input.partage-pseudo').getBoundingClientRect()
  const cadre = fs[0].getBoundingClientRect()
  T.ok(name.width < cadre.width * 0.6, `champ du nom réduit (${name.width} / ${cadre.width})`)
  const labels = [...fs[1].querySelectorAll(':scope div.partage-cols > div > label')].map(l => l.textContent)
  T.eq(labels, ['Déjà invités', 'Nouvelles adresses à inviter'], 'libellés des invités')
  const list = q('div.partage-contacts').getBoundingClientRect()
  const area = q('textarea.partage-addresses').getBoundingClientRect()
  T.ok(list.right < area.left, 'déjà invités à gauche, nouvelles adresses à droite')
  T.ok(Math.abs(list.top - area.top) < 2, 'même hauteur')
  T.eq(getComputedStyle(q('textarea.partage-addresses')).resize, 'none', 'champ non redimensionnable')
  T.eq(q('button.partage-gcreate').textContent, 'Créer nouveau groupe', 'bouton de création')
  T.eq(q('button.partage-gupdate').textContent, 'Actualiser le groupe', 'bouton d’actualisation')
  const groups = q('div.partage-groups').getBoundingClientRect()
  const actu = q('button.partage-gupdate').getBoundingClientRect()
  const gname = q('input.partage-gname').getBoundingClientRect()
  const create = q('button.partage-gcreate').getBoundingClientRect()
  T.ok(groups.right < actu.left && groups.right < gname.left, 'groupes à gauche, boutons à droite')
  T.ok(actu.top < gname.top && gname.bottom <= create.top, 'actualiser en haut, nom puis création en bas')
  T.ok(Math.abs(create.bottom - groups.bottom) < 4, `création tout en bas (${create.bottom} / ${groups.bottom})`)
  T.no(panel().querySelector('span.partage-update'), 'plus de lien « remplacer »')
})

T.test('« Déjà invités » : hauteur limitée, défilement', async () => {
  const box = q('div.partage-contacts')
  T.eq(box.querySelectorAll('div.partage-row').length, 30, '30 adresses')
  T.ok(box.scrollHeight > box.clientHeight, 'liste plus haute que sa boite')
  T.ok(['auto', 'scroll'].includes(getComputedStyle(box).overflowY), 'défilement')
  T.ok(box.getBoundingClientRect().height < 200, 'hauteur limitée')
})

T.test('« Inviter » : vert, plus gros, Entrée', async () => {
  const btn = q('button.partage-btn-invite')
  T.eq(getComputedStyle(btn).backgroundColor, 'rgb(58, 146, 94)', 'vert')
  const other = parseFloat(getComputedStyle(q('button.partage-gcreate')).fontSize)
  T.ok(parseFloat(getComputedStyle(btn).fontSize) > other, 'plus gros')
  trapInvite()
  await realClick(contactBox(CONTACTS[5]))
  T.ok(contactBox(CONTACTS[5]).checked, 'adresse cochée')
  q('input.partage-pseudo').value = 'Phil'
  q('input.partage-pseudo').focus()
  await T.invoke('test:realKey', {key: 'Enter'})
  await T.until(() => invites == 1, 'Entrée = Inviter')
})

T.test('groupes : clic = sélection, Actualiser, Créer (Entrée)', async () => {
  await Partage.openInvite()
  await T.until(() => panel() && groupRow('Classe A'), 'panneau rouvert')
  trapInvite()
  invites = 0
  const actu = () => q('button.partage-gupdate')
  T.eq(getComputedStyle(actu()).visibility, 'hidden', 'actualiser caché sans sélection')
  T.no(groupRow('Classe A').querySelector('input'), 'groupes sans case')
  await realClick(groupRow('Classe A'))
  T.ok(groupRow('Classe A').classList.contains('selected'), 'groupe sélectionné')
  T.eq(checkedContacts(), [CONTACTS[0], CONTACTS[1]], 'adresses du groupe cochées')
  T.eq(getComputedStyle(actu()).visibility, 'visible', 'actualiser visible')
  await realClick(groupRow('Classe A'))
  T.no(groupRow('Classe A').classList.contains('selected'), 'groupe désélectionné')
  T.eq(checkedContacts(), [], 'adresses décochées')
  T.eq(getComputedStyle(actu()).visibility, 'hidden', 'actualiser caché')
  // Actualiser : retraits et ajouts
  await realClick(groupRow('Classe A'))
  await realClick(contactBox(CONTACTS[1]))
  await realClick(contactBox(CONTACTS[3]))
  T.ok(groupRow('Classe A').classList.contains('selected'), 'groupe toujours sélectionné')
  await realClick(actu())
  await T.until(async () => (await book()).groups['Classe A'].length == 2 && (await book()).groups['Classe A'].includes(CONTACTS[3]), 'groupe actualisé')
  T.eq((await book()).groups['Classe A'].sort(), [CONTACTS[0], CONTACTS[3]], 'adresses du groupe remplacées')
  // Création par Entrée dans le nom du groupe
  q('input.partage-gname').value = 'Classe C'
  q('input.partage-gname').focus()
  await T.invoke('test:realKey', {key: 'Enter'})
  await T.until(async () => (await book()).groups['Classe C'], 'groupe créé par Entrée')
  T.eq(invites, 0, 'Entrée dans le nom du groupe : pas d’invitation')
  T.eq((await book()).groups['Classe C'].sort(), [CONTACTS[0], CONTACTS[3]], 'groupe créé avec la sélection')
  await T.until(() => groupRow('Classe C') && groupRow('Classe C').classList.contains('selected'), 'nouveau groupe sélectionné')
  Partage.closePanel()
})

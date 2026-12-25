import { DCreate, listen } from './dom.js'
import { invoke } from './api.js'
import { t } from './i18n.js'

const NS = 'http://www.w3.org/2000/svg'

// Picto « copier » (deux feuilles)
export function copyPicto(){
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '15') ; svg.setAttribute('height', '15')
  svg.innerHTML = '<rect x="5" y="5" width="9" height="10" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 11V2.2A1.2 1.2 0 0 1 4.2 1H11" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  return svg
}

/**
 * Picto qui met le texte de +getText+ (fonction) dans le presse-papier
 * (messages d'erreur, #544) ; copié : vert un instant
 */
export function copyButton(getText){
  const btn = DCreate('SPAN', {class: 'copy-picto', title: t('ui.buttons.copy_error'), inner: [copyPicto()]})
  listen(btn, 'click', async (e) => {
    e.stopPropagation()
    await invoke('clipboard:write', {text: String(getText() || '')})
    btn.classList.add('copied')
    setTimeout(() => btn.classList.remove('copied'), 1200)
  })
  return btn
}

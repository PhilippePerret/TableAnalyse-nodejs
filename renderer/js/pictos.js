/**
 * Pictos partagés des panneaux (cf. charte des panneaux)
 */
// Pictos de l'alignement du texte (#299)
const PICTO = {
    left:    [[2, 14], [2, 10], [2, 14], [2, 8]]
  , center:  [[2, 14], [5, 11], [2, 14], [6, 10]]
  , right:   [[2, 14], [6, 14], [2, 14], [8, 14]]
  , justify: [[2, 14], [2, 14], [2, 14], [2, 9]]
}
export function alignPicto(v){
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '16') ; svg.setAttribute('height', '16')
  svg.setAttribute('class', 'align-picto')
  PICTO[v].forEach(([x1, x2], i) => {
    const l = document.createElementNS(NS, 'line')
    Object.entries({x1, x2, y1: 3 + i * 3.5, y2: 3 + i * 3.5, stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round'}).forEach(([k, val]) => l.setAttribute(k, String(val)))
    svg.appendChild(l)
  })
  return svg
}

// Types de trait (menus « Traits » : bords, liaisons, textes longs),
// « transparent » : trait invisible qui garde sa place (#402)
export const LINE_TYPES = ['solid', 'dashed', 'transparent']

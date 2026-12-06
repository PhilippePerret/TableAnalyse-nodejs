import { invoke, analyseUrl } from './api.js'
/**
 * Fonts
 * -----
 * Polices des textes (« Aspect », #390) : polices du système et polices
 * du dossier « fonts » de l'analyse (fichiers .ttf, .otf, .woff, .woff2 ;
 * famille = nom du fichier sans extension), chargées à l'ouverture de
 * l'analyse et intégrées aux exports.
 */
export const Fonts = {

  analyse: [], // [{family, file}]

  // Polices du dossier « fonts » de l'analyse chargées dans la page
  async loadAnalyseFonts(){
    let files = []
    try { files = await invoke('analyse:fonts') || [] } catch(err) { console.error(err) }
    this.analyse = files.map(file => ({family: file.replace(/\.[^.]+$/, ''), file}))
    for ( const f of this.analyse ) {
      try {
        const face = new FontFace(f.family, `url("${analyseUrl(`fonts/${f.file}`)}")`)
        document.fonts.add(await face.load())
      } catch(err) { console.error(err) }
    }
    return this.analyse
  },

  // Familles des polices du système (triées, sans doublon)
  async systemFamilies(){
    if ( this._system ) return this._system
    try {
      const list = await window.queryLocalFonts()
      this._system = [...new Set(list.map(f => f.family))].sort((a, b) => a.localeCompare(b))
    } catch(err) { console.error(err) ; this._system = [] }
    return this._system
  },

  isAnalyseFont(family){ return this.analyse.some(f => f.family == family) },

  // Règles @font-face des polices de l'analyse utilisées par +families+
  // (export), fichiers en data URL
  async fontFaces(families, toDataUrl){
    const faces = []
    for ( const f of this.analyse.filter(f => families.includes(f.family)) ) {
      try { faces.push(`@font-face { font-family: "${f.family}"; src: url(${await toDataUrl(analyseUrl(`fonts/${f.file}`))}); }`) }
      catch(err) { console.error(err) }
    }
    return faces.join('\n')
  }
}

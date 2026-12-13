import { AObjet } from './AObjet.js'
/**
 * Pagination
 * ----------
 * Page de chaque marque dans l'export (réglages de l'export enregistrés,
 * cf. exportOptionsFromPrefs) : même découpage que l'export lui-même
 * (Stage#layout), chaque page calculée étant une page du PDF. Pour
 * {page(<variable>)} dans les textes (cf. Variables).
 * Calculée à la demande, seulement si un texte en a besoin ; à refaire
 * quand l'analyse change (invalidate).
 */
const PAGE_CODE = /\{\s*pages?\(/

export const Pagination = {
    pages: null     // Map(id de la marque => page)
  , stale: true
  , computing: null

  // true si un texte de la table demande une page
  , get needed(){ return AObjet.items.some(ao => ao.isMark && PAGE_CODE.test(String(ao.content || ''))) }

  , invalidate(){ this.stale = true }

  // Page de la marque +mark+ (undefined : pas encore calculée ; pendant
  // un nouveau calcul : la précédente)
  , pageOf(mark){ return this.pages ? this.pages.get(mark.id) : undefined }

  , async compute(){
      if ( this.computing ) return this.computing
      this.computing = (async () => {
        const { Stage, exportOptionsFromPrefs, measuresPositionOf } = await import('./Exporter.js')
        const opts = exportOptionsFromPrefs()
        const stage = new Stage()
        // (marques changées pendant le calcul : à refaire)
        this.stale = false
        try {
          await stage.build()
          stage.placeMeasures(measuresPositionOf(opts))
          stage.respace(opts)
          stage.addLegend(opts.theme)
          this.pages = stage.pagesOfMarks(stage.layout(opts))
        } catch(err) {
          console.error(err)
          this.pages = null
        } finally {
          stage.remove()
          this.computing = null
        }
      })()
      return this.computing
    }
}

import { invoke } from './api.js'
import { t } from './i18n.js'
/**
 * Credits
 * -------
 * Crédits de l'analyse (fichier credits.yaml) : rubriques {key, name,
 * value}. Rubriques classiques (clé fixe, cf. KEYS) et rubriques ajoutées
 * à la main (key: null). Toutes modifiables et supprimables (panneau
 * « Crédits », cf. CreditsPanel). Utilisées par les pages liminaires de
 * l'export : page titre (éditeur, logo), page copyright, page crédits
 * (colophon, à la fin).
 */
export const CREDIT_KEYS = ['publisher', 'publisher_address', 'publisher_email', 'publisher_site', 'logo', 'layout', 'first_publication', 'legal_deposit', 'isbn', 'copyright', 'printer']
// Rubriques de la page copyright (les autres : page crédits)
export const COPYRIGHT_KEYS = ['copyright', 'first_publication', 'legal_deposit', 'isbn', 'publisher', 'publisher_address', 'publisher_email', 'publisher_site']
// Rubriques écrites sans leur nom (valeur seule)
const VALUE_ONLY = ['copyright', 'publisher', 'publisher_address', 'publisher_email', 'publisher_site']

export const Credits = {
    list: []

  , defaults(){
      return CREDIT_KEYS.map(key => ({key, name: t(`ui.credits.keys.${key}`), value: ''}))
    }

  , async load(){
      try {
        const data = await invoke('analyse:getCredits')
        this.list = Array.isArray(data) ? data.map(c => ({key: c.key || null, name: String(c.name ?? ''), value: String(c.value ?? '')})) : this.defaults()
      } catch(err) { console.error(err) ; this.list = this.defaults() }
      return this.list
    }

  , async save(list){
      this.list = list.map(c => ({key: c.key || null, name: String(c.name ?? ''), value: String(c.value ?? '')}))
      await invoke('analyse:saveCredits', {credits: this.list})
    }

  , valueOf(key){
      const c = this.list.find(c => c.key == key)
      return c ? c.value.trim() : ''
    }

  /**
   * Lignes de texte des rubriques remplies (logo exclu) : +copyright+ true :
   * celles de la page copyright ; false : les autres ; null : toutes
   */
  , lines(copyright = null){
      return this.list
        .filter(c => c.key != 'logo' && c.value.trim())
        .filter(c => null === copyright || copyright == COPYRIGHT_KEYS.includes(c.key))
        .map(c => VALUE_ONLY.includes(c.key) || !c.name.trim() ? c.value.trim() : t('ui.credits.line', {name: c.name.trim(), value: c.value.trim()}))
    }
}

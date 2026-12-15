import { invoke } from './api.js'
import { t } from './i18n.js'
/**
 * Credits
 * -------
 * Crédits de l'analyse (fichier credits.yaml) : rubriques {key, name,
 * value, email, in}. Rubriques classiques (clé fixe, cf. CREDIT_KEYS) et
 * rubriques ajoutées à la main (key: null). Toutes modifiables et
 * supprimables (panneau « Crédits », cf. CreditsPanel). +email+ : courriel
 * de la personne ou de la maison (page crédits : entre parenthèses sous
 * la rubrique) ; +in+ : rubrique placée dans la page crédits (vrai par
 * défaut). Utilisées par les pages liminaires de l'export : page titre
 * (éditeur, logo), page copyright (le copyright seul), page crédits
 * (colophon, à la fin).
 */
export const CREDIT_KEYS = ['publisher', 'publisher_address', 'publisher_site', 'logo', 'layout', 'first_publication', 'legal_deposit', 'isbn', 'copyright', 'printer']
// Rubrique de la page copyright : le copyright seul (les autres : page
// crédits)
export const COPYRIGHT_KEYS = ['copyright']
// Rubriques écrites sans leur nom (valeur seule)
const VALUE_ONLY = ['copyright', 'publisher', 'publisher_address', 'publisher_email', 'publisher_site']

const clean = c => ({key: c.key || null, name: String(c.name ?? ''), value: String(c.value ?? ''), email: String(c.email ?? ''), in: c.in !== false})

export const Credits = {
    list: []

  , defaults(){
      return CREDIT_KEYS.map(key => clean({key, name: t(`ui.credits.keys.${key}`)}))
    }

  , async load(){
      try {
        const data = await invoke('analyse:getCredits')
        this.list = Array.isArray(data) ? data.map(clean) : this.defaults()
      } catch(err) { console.error(err) ; this.list = this.defaults() }
      return this.list
    }

  , async save(list){
      this.list = list.map(clean)
      await invoke('analyse:saveCredits', {credits: this.list})
    }

  , valueOf(key){
      const c = this.list.find(c => c.key == key)
      return c ? c.value.trim() : ''
    }

  /**
   * Lignes de texte des rubriques remplies (logo exclu) : +copyright+ true :
   * celle de la page copyright ; false : celles de la page crédits
   * (cochées « In »), courriel entre parenthèses sur la ligne suivante ;
   * null : toutes celles de la page crédits, copyright compris
   */
  , lines(copyright = null){
      return this.list
        .filter(c => c.key != 'logo' && c.value.trim())
        .filter(c => true === copyright ? COPYRIGHT_KEYS.includes(c.key) : (c.in && (null === copyright || !COPYRIGHT_KEYS.includes(c.key))))
        .flatMap(c => {
          const line = VALUE_ONLY.includes(c.key) || !c.name.trim() ? c.value.trim() : t('ui.credits.line', {name: c.name.trim(), value: c.value.trim()})
          return true !== copyright && c.email.trim() ? [line, `(${c.email.trim()})`] : [line]
        })
    }
}

/**
 * Thème de l'interface (css/themes.css)
 */
const DEFAULT_THEME = 'A'

class ThemesClass {

  init(){
    this.apply(DEFAULT_THEME)
  }

  apply(theme){
    document.body.classList.forEach(c => c.startsWith('theme-') && document.body.classList.remove(c))
    document.body.classList.add(`theme-${theme}`)
  }
}

export const Themes = new ThemesClass()

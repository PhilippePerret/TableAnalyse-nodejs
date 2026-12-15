// Marque « Délimitation » : valeur par défaut en cm (unité de l'analyste)
const { TYPES_MISE_EN_PAGE } = await T.imp('Constants')
T.test('délimitation : « 1 cm » par défaut, exemples en cm', async () => {
  T.eq(TYPES_MISE_EN_PAGE.del.default, '1 cm', 'valeur par défaut')
  T.no(/mm/.test(TYPES_MISE_EN_PAGE.del.message), `exemples sans mm (${TYPES_MISE_EN_PAGE.del.message})`)
})

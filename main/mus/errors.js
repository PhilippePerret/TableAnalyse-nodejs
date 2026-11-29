/**
 * Erreurs du langage Mus (portage de ScoreImage/lib/required/constants.rb)
 */
const MESSAGES = {
  200: 'Dans les options staves_names et staves_keys, Le nombre de portées \nne correspond pas au nombre de clés.\n',
  500: 'Pas de groupes imbriqués.',
  501: 'Un groupe n’a pas été fermé.',
  1700: 'Une trille longue requiert impérativement sa maque de fin ’\\-tr’.',
  2000: 'Trop d’itérations pour supprimer les Parentheses.font-size dans ’%s’',
  2001: 'Trop d’itérations pour supprimer les Parentheses.padding dans ’%s’',
}

export const ERREUR = Object.fromEntries(Object.entries(MESSAGES).map(([k, m]) => [k, `ERREUR [${k}] ${m}`]))

// Erreur du code Mus (message pour l'utilisateur)
export class MusError extends Error {}

/**
 * Armure transposée des instruments transpositeurs (portage de
 * ScoreImage/lib/required/Transposition.rb, partie utilisée par la
 * traduction)
 */
const ALTERATIONS_TONALITES = {
  'c':   {d: 0, b: 0},
  'cis': {d: 7, b: 0}, 'des': {d: 0, b: 5},
  'd':   {d: 2, b: 0},
  'ees': {d: 0, b: 3},
  'e':   {d: 4, b: 0},
  'f':   {d: 0, b: 1},
  'fis': {d: 6, b: 0}, 'ges': {d: 0, b: 6},
  'g':   {d: 1, b: 0},
  'aes': {d: 0, b: 4},
  'a':   {d: 3, b: 0},
  'bes': {d: 0, b: 2},
  'b':   {d: 5, b: 0}, 'ces': {d: 0, b: 7},
}
const ALTERATIONS_TO_TUNE = {0: 'c'}
Object.entries(ALTERATIONS_TONALITES).forEach(([tune, d]) => {
  if ( d.d > 0 ) ALTERATIONS_TO_TUNE[d.d] = tune
  else if ( d.b > 0 ) ALTERATIONS_TO_TUNE[-d.b] = tune
})

export function transposedTune(instTune, pieceTune){
  const from = ALTERATIONS_TONALITES[instTune]
  if ( !from ) throw new Error(`Impossible d’obtenir les altérations de la tonalité "${instTune}".`)
  const to = ALTERATIONS_TONALITES[pieceTune]
  if ( !to ) throw new Error(`Impossible d’obtenir les altérations de la tonalité "${pieceTune}".`)
  const inst = -from.d + from.b
  const piece = to.d - to.b
  return ALTERATIONS_TO_TUNE[inst + piece]
}

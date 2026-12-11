/**
 * Commande vocale : micro qui ne transmet rien (son strictement nul,
 * p.e. micro bloqué par le système). +rate+ : fréquence du son,
 * +seconds+ : durée de silence absolu avant le signalement.
 * Rend feed(blocDeSon) → true une seule fois, au bout de la durée ;
 * le moindre son non nul arrête la surveillance ; reset() la relance.
 */
export function silenceWatch(rate, seconds = 3){
  let silent = 0
  const feed = data => {
    if ( silent < 0 ) return false
    for ( let i = 0 ; i < data.length ; ++i ) if ( data[i] != 0 ) { silent = -1 ; return false }
    silent += data.length
    if ( silent >= seconds * rate ) { silent = -1 ; return true }
    return false
  }
  feed.reset = () => { silent = 0 }
  return feed
}

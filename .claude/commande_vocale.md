# Commande vocale des marques — décisions de Phil (2026-12-07)

1. Idée : dire « Fa septième » → marque accord « F7 » (notation de sortie) collée sous la souris.
2. Type (Phil, 2026-12-07, remplace l'apprentissage) : accord par défaut ; « modulation en … » → modulation ; « emprunt en … » → emprunt. AUCUNE question « Quel type ? » (« fa 7e ne peut pas être une modulation »). Ambiguïtés rares.
3. « Type Texte » avant le contenu possible. Texte libre : PAS de dictée (« on rentrera le texte à la main »).
4. Reconnaissance locale, portable (macOS, Windows, Linux) : Vosk limité à une liste de mots (~100). Modèle français ~40 Mo.
5. Modèle NON inclus dans l'installateur : téléchargé à la première activation de la commande vocale (choix de Phil : « excellente solution »).
6. Taille de l'app (v2.6.7) : dmg 250 Mo, exe 142 Mo, AppImage 167 Mo, installée 329 Mo.
7. Bibliothèque Vosk (vosk-browser, 5,8 Mo) INCLUSE dans l'application (Phil, 2026-12-07 : la télécharger = trop risqué, « 5 Mo de plus, c'est rien pour une sécurité »). Ne jamais proposer de dépendre d'un fichier hébergé ailleurs.
8. Activation : « Options > Activer la commande vocale » (case cochée) ET « Outils > Commande vocale », même bascule. (Remplacé le 2026-12-08 par les sous-menus du manuel, cf. décision 18.)
9. Fait (hors commit) : main/voice.js (téléchargement + zip→tar.gz), renderer/voice.html + js/voice/listener.js (fenêtre cachée, règles propres : Vosk exige unsafe-eval), renderer/js/lib/voiceChords.js (grammaire), js/vendor/vosk.js (cache IndexedDB rendu facultatif). Tests : tests/unit/commande_vocale.test.mjs, tests/app/commande_vocale.test.js.
10. Modèle hébergé sur le R2 de Phil (choix de Phil 2026-12-07) : bucket `analyse-musicale`, `table-analyse/vosk-model-small-fr-0.22.zip` (copie de l'original alphacephei), empreinte SHA-256 vérifiée (main/voice.js). Surveiller les quotas gratuits R2 (10 Go stockés, sortie gratuite, 10 M lectures/mois).
11. Reste : — (première activation qui ne marchait pas : contexte audio repris + message « active » au chargement réel, à confirmer par Phil).
12. 2026-12-08 : implémentation d’après le manuel, cf. section « DÉCISIONS À VALIDER » en fin de fichier.

## À faire (Phil, 2026-12-07 — « ça fonctionne comme un charme »)

1. Définir TOUS les termes dits, p.e. « Tonique », « Cinq de cinq », « Tonique en quarte et sixte » (harmonies, etc.). Phil les écrit dans le manuel : s'y référer.
2. Une touche pour activer/désactiver le micro quand la commande vocale est activée.
3. Première activation (téléchargement + premier chargement) : correction faite, à vérifier sur une installation sans modèle.
4. Travail de la commande vocale NON COMMITÉ (suite complète des tests à jouer avant le commit).

## Implémentation d'après le manuel (2026-12-08) — corrections de Phil

1. VII = « sub-tonique » (dit « sub tonique »). JAMAIS « sensible » (Phil furieux).
2. « renversement » TOUJOURS précédé de son ordinal (premier, deuxième/second, troisième) ; « tonique renversement » = rien.
3. Accord « sur pédale » = « /p » (« F7/p »), et rien d'autre.
4. « diminué » seul N'EXISTE PAS (erreur d'analyse) : jamais reconnu.
5. Demi-diminué : « m75- ».
6. Hauteur à une mesure (sans marque du même type) : au-dessus du signe le plus haut de la portée supérieure (en dessous : sous le plus bas). Calculé par système (`Systeme#computeInk`, data `ink` enregistrée), recalculé quand l'image est corrigée.
7. Type sans valeur attendue (« motif »…) : marque créée aussitôt, ouverte en édition. Seuls accord, modulation, emprunt, harmonie, degré, pédale, extrait attendent la suite (3 s), puis même chose.
8. FORMES : TOUJOURS la version CADRE (partie, fin de partie, section, fin de section), JAMAIS la borne (Phil furieux).
9. Commandes « supprimer » (sélection, sans validation), « annuler » (dernière opération de la commande ; commande finie : toute la commande), « annuler la commande » (manuel).
9b. (Phil 2026-12-08) AUCUN message « Commande vocale active ». Micro OUVERT dès l'activation (préférence « Micro de commande vocale » / « ouvert à l’activation », section Général, cochée par défaut, app). Menu « Commande vocale > Micro ouvert » (case) dans Options ET Outils, décochée micro fermé ; deux « m » font la même chose.
10. Autres décisions du 2026-12-08 validées (non critiquées) : grammaire en phrases, suites de remplacement des mots absents du modèle, V*/V, « (F7) », m75-, hauteurs/emplacements à la mesure, 3 s, mute deux « m », picto, sous-menus, mesures 1-400, sous-types directs ajoutés.
11. Liste de décisions pour Phil : SEULEMENT les vrais choix ouverts, le moins possible ; jamais ce que le manuel dit déjà (p.e. « commande inconnue : rien »), jamais l'évident (Phil furieux 2026-12-08 : « tellement de numéros que c'en est désespérant »).

12. (Phil 2026-12-08) Rubrique « Commande vocale » des préférences, sous « Général » : micro + « Délai entre les parties d’une commande » (voice_delay, 0 à 5 s au dixième, 1 s par défaut, remplace les 3 s partout). Position de la souris prise au début de la parole (niveau sonore dans la fenêtre cachée, voice:speech numéroté, rattaché à la phrase par le temps de son premier mot).

État : tests `commande_vocale` passent ; suite complète non jouée, rien commité.

13. (2026-12-10) Bug « chargement sans effet » signalé par Phil. Ajouté : micro au son strictement nul 3 s → erreur (lib/voiceSilence.js) ; fenêtre de reconnaissance plantée → erreur ; journal `<données>/voice/voice.log` (refait à chaque activation). Dans l'environnement de Claude, micro = zéros absolus sans erreur. Cause (Phil, 2026-12-10) : mauvais réglages de l’ordinateur ; le message « micro ne transmet aucun son » l’a révélée.

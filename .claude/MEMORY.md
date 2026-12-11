# ScoreAnalyse-Nodejs — Mémoire Claude

## Projet

- Portage Electron (v2.x, ramené de 3 à 2 le 2026-11-18, #196) de l'app « Table d'analyse » (original Ruby/WAA : `../ScoreAnalyse`).
- APP PORTABLE (macOS, Windows, Linux) : aucune solution propre à un seul système.
- APP ABSOLUMENT AUTONOME : aucune dépendance à `../lib` (lib commune ScoreSuite) ni à Ruby.
- Dépôt git propre au projet. Issues GitHub : `PhilippePerret/TableAnalyse-nodejs` (pas `ScoreSuite`).
- Choix de Phil (2026-11-11) : Electron ; lib commune copiée dans le projet ; front modernisé (modules ES, sans jQuery).
- Architecture : `main/` (processus principal), `renderer/` (interface), `assets/`. Détail : `Manuels/Manuel_dev.md` § Architecture.
- Lancement : `npm start [-- <dossier analyse>]` ou `_scripts/_run.command`.
- Contrôle sans fenêtre : `SA_SMOKE=8 SA_SMOKE_JS=<script> npx electron . <analyse>` (cf. Manuel_dev).
- Dossier analyse : `infos.yaml`, `preferences.yaml`, `analyse_tags.yaml`, `systems/`, `images/`, `backups/`, `export/`.
- Découpe PDF → systèmes JPG : `bin/decoupe-partition` (Electron caché, `main/cutter/` : cli.js, cutter.js (pdf.js), analyse.js (portées, composantes connexes, attribution)). `--debug` interdit (pris par Electron) → `--controle`. Menus Fichier « Découper la partition… » et « Numéroter la partition » (`main/cutter/runCutter.js`, mode `numerotation` dans cutter.js). Produit aussi `systems/mesures.yaml` (barres de mesure → numéros, coords image) ; importé une fois à l'ouverture (`Analyse.importMeasures`, marques txt/mes) puis renommé `mesures.importe.yaml`.
- Localisation : `locales/<lang>/{ui,messages,errors}.yaml` (fr, en, de, it, es, zh, ja, ko), `t()` dans `main/i18n.js` et `renderer/js/i18n.js`. Toute nouvelle clé dans TOUTES les langues. Manuel non localisé.
- Doc : `Manuels/Manuel_dev.md`, `Manuels/Tutoriel_ScoreAnalyse.md` (tutoriel non mis à jour : commandes terminal Ruby).

## Notes de session

- **MUS : ALTÉRATIONS « - »/« + »** (décisions de Phil 2026-12-07, #423) : `-` `--` `+` `++` collés à la note ; `--tune B-`, mineur `m` ; anciennes notations = erreur explicative ; articulations/doigtés par `^`/`_` seulement. Ligne vide sans nouveau `->` = même image + `\break` (#425) : plusieurs images SEULEMENT avec plusieurs noms. Cf. `main/mus/README.md`.

- **ÉCRITURE MUS INTOUCHABLE** (Phil furieux 2026-11-30, #334) : respecter EXACTEMENT la syntaxe Mus de ScoreImage (bémol des notes = « aes », pas « ab »). JAMAIS changer la syntaxe sans demander. Bug Mus signalé : d'abord vérifier si le code de Phil respecte la syntaxe et le LUI DIRE avant de corriger.

- **RACCOURCIS : LETTRE EN MINUSCULE** quand Maj est indiquée (Phil furieux 2026-11-30) : « ⌘ + Maj + s », JAMAIS « ⌘ + Maj + S » (la majuscule rendrait « Maj » inutile). Respecter la casse donnée par Phil.

- **RACCOURCI DEMANDÉ DÉJÀ PRIS = LE SIGNALER AVANT DE CODER** (Phil furieux 2026-12-03, #363 : ⌘H demandé, pris par « Masquer » macOS, retiré sans prévenir). Vérifier menus, gestionnaires clavier ET raccourcis par défaut d'Electron/système ; si conflit : demander, ne jamais retirer un raccourci existant.

- **NE JAMAIS DÉPLACER UN MENU SANS DEMANDER** (Phil furieux 2026-11-29, #314) : cf. `.claude/feedback_menus.md`.

- **JAMAIS DE TRAIT DÉCORATIF** (bordure gauche colorée des bandeaux, etc. : « l'affreux trait que tu ajoutes partout », Phil 2026-12-04, #370). Messages dans les panneaux : place DÉJÀ RÉSERVÉE, vide, rien ne bouge (`panelMessage`, Panneau.js).

- Courbure « côté portée » (#371) : bouts vers la portée, milieu à l'opposé (Phil furieux de l'interprétation inverse, 2026-12-04).

- **INTERLIGNE DES PRÉFÉRENCES FIGÉ** (Phil, 2026-11-29, #308) : 6 px entre lignes, 0,7 em au-dessus des titres. NE PLUS JAMAIS Y TOUCHER, ni à aucun espacement non demandé expressément.

- **JAMAIS DE BARATIN DANS L'INTERFACE** (Phil furieux 2026-11-28, #282) : aucun texte explicatif, aide, note, description ajouté dans l'app (préférences, panneaux, menus) sans demande expresse. Libellés seuls.

- **NOM DE FICHIER ≠ NOM DE L'APPLICATION** (Phil furieux 2026-11-26) : « Table Analyse » = NOMS DE FICHIERS SEULEMENT (Table Analyse.dmg/.exe/.AppImage, Table Analyse.app, Table Analyse.exe). TOUT AFFICHAGE (Dock, barre des menus, Finder, raccourcis, menu des applications, désinstallation, titres) : « Table d’analyse » et RIEN D'AUTRE.
  JAMAIS de CFBundleName ≠ build.productName : Electron cherche « <CFBundleName> Helper.app » → l’app ne se lance plus (2026-11-26). Nom affiché macOS (barre des menus) : InfoPlist.strings de chaque .lproj, écrits par `_scripts/build/afterPack.cjs` (2026-11-27). Windows : `_scripts/build/electron-builder.win.cjs` (productName affiché + executableName « Table Analyse »). Après tout changement de build : lancer l’app de dist/ et vérifier.

- **OBLIGATOIRE — TESTS À CHAQUE IMPLÉMENTATION** (Phil furieux 2026-11-25, #240) : tout ce qui est implémenté ou corrigé (issue ou non) reçoit ses tests dans `tests/app/` ou `tests/unit/` (cf. Manuel_dev § Suite de tests), écrits AVANT le commit, dans le même commit. Puis `npm test` EN ENTIER. Sans attendre que Phil le demande. Les contrôles SA_SMOKE ne comptent pas. Tester aussi les EXPORTS (PDF, SVG, HTML) dès que l'affichage des marques est concerné : c'est l'export qui compte.

- À LIRE en début de prochaine session : `.claude/A_LIRE_session_2026-11-11.md` (dernier compte rendu, ligne des numéros de mesure ; travail non commité).

- Réponses : « Fait. » + strict minimum. Aucune explication non demandée.
- Réponse à « ça risque quelque chose ? » : dire d'abord la conclusion (« Aucun risque » / « Risque : … »), en français courant, jamais un fait technique à interpréter. Jamais d'excuses (Phil furieux 2026-11-27). Autorisation macOS manquante (capture d'écran…) : la demander tout de suite.
- RACCOURCIS CLAVIER : se déclenchent au RELÂCHEMENT de la touche (keyup), JAMAIS à l'appui (keydown/keypress), et sont annulés si un clic survient pendant que la touche est tenue (exigence de Phil, 2026-11-27 : déclencher à l'appui est « débile et dangereux »).
  Implémenté (2026-11-27) : `renderer/js/KeyRelease.js` (`onRelease(e, action)`, `isCleanRelease(e)`). TOUT nouveau raccourci passe par là.
- Thèmes de la sortie (#255) : `renderer/js/export_themes/<id>.js` (styles nommés, AUCUNE couleur pour le moment), « Classique » par défaut.
- Raccourcis affichés dans les menus macOS : Electron convertit la touche d'après le clavier (« CmdOrCtrl+/ » → « ⌘: » en AZERTY). Vérifier par l'accessibilité (AXMenuItemCmdChar via osascript), cf. splitAcceleratorFor (#252).
- Création de marque sur la table : TOUJOURS par SIMPLE clic (exigence de Phil, 2026-11-27), y compris avec une touche tenue (type de marque).
- AUCUN COMMENTAIRE, JAMAIS. Après une tâche : « Fait. » et RIEN d'autre (Phil furieux 2026-11-26). Jamais « relancer l'application » ni rien d'évident.
- Libellés exigés dans une issue : EXACTEMENT ce mot, sans rien ajouter (p.e. « américain », pas « américain (lettre) », #242).
- Manuel : JAMAIS dire à Phil de le régénérer/actualiser (il le fait en permanence via SuperBoard, 2026-11-22).
- « Tu pourrais faire X ? » = FAIRE X, pas répondre « oui » (cf. `.claude/feedback_question_faire.md`, 2026-11-22).
  JAMAIS décrire ce qui a été fait quand c'était demandé (p.e. « la liaison suit les marques, passe dans les exports, testé… », #206, 2026-11-19) : seuls les ajouts hors demande, numérotés.
- TOUJOURS numéroter TOUS les points d'un message qui en a plusieurs, sans exception (Phil furieux 2026-11-15 : point essentiel laissé hors numérotation).
- Git : interdit en écriture sans autorisation expresse de Phil, SAUF commit obligatoire après chaque correction d'issue (un commit par issue, message contenant « Fixed #N » pour fermer l'issue au push).
  Modification hors issue : commit aussi, sans « Fixed » (2026-11-17).
  Gestion des issues = job de Claude, sans demander (2026-11-14) : jamais de commit d'issue sans « Fixed #N » ; issue corrigée restée ouverte → la fermer (`gh issue close N -c "Fixed by <sha>"`). Phil est le concepteur, ne touche pas au code.
- Commande lancée par Phil lui-même (`!…`, p.e. `git push`) : AUCUNE réponse, AUCUN commentaire, AUCUNE vérification annoncée (Phil furieux 2026-12-04 : « Poussé ; aucune issue ouverte… »). Si une sortie est exigée : « . » seul. (même « Aucune nouvelle issue » jugé polluant, 2026-11-28 : après un push sans nouvelle issue, ne RIEN dire). Plus généralement (2026-11-23) : après toute chose « normale » (issue fermée par le push, vérification qui confirme l’attendu…), NE RIEN signaler — ne pas polluer l’espace de lecture.
- Après une correction : « Fait. » SEUL. Même pour une grosse issue, même pour plusieurs issues (2026-11-14 : compte rendu de #115 jugé baratin).
- Exception : signaler ce qui sort de la demande ET change ce que l'utilisateur vit (données supprimées/remplacées, confirmation ajoutée…). Jugés inutiles par Phil (2026-11-12) : placements de menus, détails d'implémentation, éléments laissés en place. Aussi (2026-11-13) : conséquences directes de ce que Phil a lui-même demandé (p.e. menu supprimé → ses éléments disparaissent).
  Aussi (2026-11-13) : la manière dont une retouche visuelle a été obtenue (p.e. flèche native remplacée par une flèche dessinée).
- `Manuels/Manuel/` : écrit par Phil, NE JAMAIS Y TOUCHER (2026-11-13). Les autres fichiers (dont `Manuel_AppData.js`, `Manuel_dev.md`) restent modifiables.
  Exception (2026-11-22) : `Manuels/Manuel/images/` = images du manuel faites par Claude, à la demande. LIRE son `README.md` (organisation en sous-dossiers, procédure de capture détourée). Aussi `Manuels/Manuel/macros.rb` (accord de Phil) : chargé par SuperBoard qui génère le manuel, il charge `_scripts/manuel/extensions/`.
- Point laissé sans réponse par Phil = sujet clos : ne jamais le relancer.
- **SUITE DE TESTS : UNE SEULE FOIS, QUAND TOUTES LES ISSUES DU LOT SONT TRAITÉES** (Phil furieux 2026-12-05 : « on perd un temps infernal »). Écrire les tests de chaque issue au fur et à mesure, mais lancer `npm test` une seule fois à la fin, puis commiter (un commit par issue).
  ET tests ciblés (`npm test -- <nom>`) sur ce qui est modifié, PENDANT le travail (Phil furieux 2026-12-06 : « c'est du bon sens »).
- **PAGE DE VARIANTES OUVERTE = AUCUN RÉSUMÉ DANS LE MESSAGE** (Phil furieux 2026-12-06, #390 : « à quoi il sert bordel ? »). Message : « Variantes ouvertes. » et RIEN d'autre ; tout ce qui est dans la page n'est jamais répété.
- **TEXTE LONG ≠ AUTRES TEXTES** (Phil, 2026-12-06) : distinction stricte ; un texte long ne s'édite JAMAIS par double-clic (édition sur la table, clic).
- **NUMÉROS D'ISSUE ET LETTRES A/B/C NE DISENT RIEN À PHIL** (furieux 2026-12-06) : dans toute page de variantes et tout message, décrire en clair ce que règle l'issue et ce que montre chaque variante (libellé descriptif).
- **PAGE DE CHOIX : SEULEMENT CE QUI DEMANDE UNE RÉPONSE** (Phil furieux 2026-12-06) : jamais les points déjà décidés, faits ou « rien à choisir ». Tout ce qui n'est pas critiqué dans sa réponse = validé.
- **CHAQUE VARIANTE PORTE SON NUMÉRO EN GROS AU-DESSUS DE SON IMAGE** (Phil furieux 2026-12-06) : une image par variante, numéro visible (« 3.1 », « 3.2 »), jamais « à gauche / à droite ».
- **MAQUETTES : PANNEAU À SA TAILLE RÉELLE** (Phil, 2026-12-06) : ne jamais agrandir ni redimensionner un panneau pour la capture (p.e. préférences étirées) ; montrer le panneau tel qu'il s'affiche (défiler si besoin).
- **CHARTE DES PANNEAUX** : `.claude/charte_panneaux.md` (Phil, 2026-12-06), obligatoire pour tout panneau, nouveau ou existant. Maquettes : TOUJOURS montées dans l'app (vrais composants, capture SA_SMOKE_SHOT), jamais imitées en HTML.
- **Issue qui touche l'interface : page de variantes AVANT TOUT CODE, en premier** (Phil furieux 2026-12-05, #385). Traiter d'abord ces propositions, puis le reste.
- Question de Phil = répondre à CETTE question seule (Phil furieux 2026-12-05 : question sur les thèmes A/B/C → Claude a ajouté le contenu du menu « Options » et proposé de le supprimer). Une incise (« il ne faudrait pas qu'il existe ») n'est PAS une demande.
- Jamais expliquer à Phil ce qu'il sait déjà (p.e. licences de polices, 2026-11-16 : « tu me prends pour un crétin »). Question de Phil = répondre seulement à ce qu'elle demande en pratique.
- Aucune négation (« je n'ai pas fait… ») sauf si utile à la demande. JAMAIS signaler que ce n'est « pas poussé » : c'est Phil qui pousse (2026-11-13).
- JAMAIS de dépendance à une autre app de Phil (p.e. Board), même pour un script de dev (Phil furieux 2026-11-16). Outils propres au projet. Manuel : `_scripts/manuel/generer.sh` (Gemfile, Ruby 3.4.10 rbenv).
- Phil DÉTESTE quand ça bouge (effets d'enfoncement, rétrécissement, translations…) : jamais de mouvement dans les effets visuels (2026-11-17).
- Retouche visuelle (couleur, forme…) ET TOUT NOUVEL ÉLÉMENT D'INTERFACE (rangée, champ, case… : Phil furieux 2026-12-04, #366 codée sans proposition) : proposer des variantes dans un fichier HTML AVANT de coder.
- « Traite les (nouvelles) issues » = TOUTES les issues ouvertes non traitées, pas seulement celles du jour (Phil furieux 2026-11-17).
- Issues d'étiquette « todo » : notes personnelles de Phil, NE PAS en tenir compte (ni traiter, ni mentionner) (2026-11-17).
- **FICHIERS D'EXEMPLE (pages de variantes, maquettes, captures) : dans le scratchpad, JAMAIS dans `.claude`** (Phil, 2026-12-07 : « ne fait que polluer »).
- Fichier de variantes HTML : l'ouvrir soi-même dans le navigateur (`open -a Safari <fichier>`), jamais un simple lien (s'ouvre dans VS Code) (2026-11-17).
- Issues : relever CHAQUE point de l'issue (liste), les traiter tous et les vérifier un à un avant le commit. Phil reproche des points oubliés (2026-11-14).
- Tout panneau : fabricant commun (`addPanelHead`, Panneau.js) — taille du contenu, boutons dans le pied de page. Ne JAMAIS réinventer (2026-11-14). Vérifier le rendu par capture : `SA_SMOKE_SHOT=<png>` (cf. Manuel_dev).
- Logo : source `assets/icons/icon.svg` (+ `icon.png` via inkscape), favicon `renderer/img/favicon.svg`. Vert `#3a925e`, bordeau `#cc4870`.

## Reste à faire

1. Issue #3 (sélection rectangle) — ancienne app, non traitée.
2. Export image statique / SVG : non implémentés (ne l'étaient pas non plus en Ruby).
3. « Partition rapide » : outil autonome (`renderer/js/QuickScore.js`, #333), aperçu dans le panneau.
4. PRIORITÉ (exigence de Phil, 2026-11-24) : suite de tests SÉRIEUSE couvrant toute l'app, relancée en entier après chaque changement (app professionnelle ; aujourd'hui seuls des contrôles ponctuels SA_SMOKE). À faire juste après la notation batave/italienne (commit 19aadc1). Tests dans les deux notations.
5. Tutoriel (`Manuels/Tutoriel_ScoreAnalyse.md`) à mettre à jour.
6. 2026-11-13 : #24 à #28, #30 à #36 commitées et poussées. #23 (transparence menus natifs) : capture d'écran attendue de Phil. #29 (langues) faite le 2026-11-13 (8 langues, menu « Langue »). Manuel (Manuels/Manuel) à traduire quand il sera presque achevé (choix de Phil). Export PDF/SVG : `renderer/js/Exporter.js`, `main/exportPdfSvg.js` (SVG testé seulement avec marques texte).
7. Issues #5 à #9 traitées le 2026-11-12 (non fermées sur GitHub). Thèmes : `renderer/css/themes.css` + `Themes.js` (A par défaut, choix de Phil), menu Options ; en-tête des panneaux : `addPanelHead` (Panneau.js).
8. 2026-11-14 : issues #104 à #147 traitées, commitées et poussées. Forme : `Forme.js` (menu, placement des bornes, barre de mesure lue dans l'image), `FormeBuilder.js` (construction : forme générale + détail par partie). Contrôle visuel : `SA_SMOKE_SHOT`.
9. 2026-11-15 : issues #148 à #162 traitées. Distribution : `.github/workflows/distribution.yml` (dmg universel, exe, AppImage → Release GitHub v<version>, dépôt public), `_scripts/publier.command` (incrémente la version : VERSION, package.json, package-lock.json ; commit + push ; fabrication ; version dans `site/src/lib/site.ts`). Fichiers : `Table-Analyse-<version>.<ext>`, productName `Table d’analyse` (nom affiché dans la barre des menus macOS, #205 ; jamais de caractère spécial dans les noms des fichiers téléchargeables). Fichiers servis par le site (plus par GitHub, 2026-11-26) : `_scripts/deposer-telechargements.sh <version>` (appelé par publier.command) dépose « Table Analyse.<ext> » + `version` dans `/home/icare/data/analyse_musicale/table-analyse/` (hébergement Alwaysdata de TOUS les sites de Phil : n'écrire QUE dans ce dossier), servis par `api/telecharger.php`. Application installée : « Table Analyse.app » (build.productName ; nom affiché « Table d’analyse » : CFBundleDisplayName seul, raccourci Windows). Déblocage : `xattr -dr com.apple.quarantine "/Applications/Table Analyse.app"`. Si l'hébergement Alwaysdata sature : déposer les fichiers sur le CloudFlare de Phil (R2, déjà utilisé pour la vidéo de démo). Page de téléchargement : site Astro `/Users/philippeperret/Sites/Atelier_Icare/Icare_2025/analyse_musicale/site` (`/table-analyse/`, `telechargement.php`), mise en ligne par `scripts/publier.command` du site. Suppression auto des anciennes Releases : refusée par le classifieur, en attente d'accord de Phil.
- Rappel Phil (2026-11-16) : compte rendu de 3 points jugé blabla. Après exécution : « Fait. » SEUL, même pour plusieurs demandes. Question nécessaire = une ligne.
- Raccourci « Scinder la fenêtre » = ⌘ + Maj + « : » (clavier français macOS), JAMAIS ⌘ + « : » ni ⌘ + Maj + « , » (Phil furieux 2026-11-18, raté deux fois). Géré dans `KeyboardEvents.js` (accélérateur natif `CmdOrCtrl+/` répond à ⌘ + « : » sur macOS AZERTY → `registerAccelerator: false`).
- Issue #260 (saisie rapide, clavier) : décisions de Phil dans `.claude/saisie_rapide_260.md` (2026-11-27). La lire avant d'y travailler.
- Issue #328 (partition rapide, langage Mus porté en JavaScript) : décisions dans `.claude/partition_rapide_328.md` (2026-11-29). La lire avant d'y travailler.
- **NOUVELLE PRÉFÉRENCE : TESTER SON ENREGISTREMENT RÉEL** (Phil furieux 2026-12-08 : « variable inconnue : voice_delay », recompilation perdue). `app:true` → clé ajoutée à `APP_PANEL_PREFS` (main.js) ET `DEFAULT_PREFERENCES` (AppPrefs.js) ; test qui passe par l'IPC réel (app:setPref / app:getPrefs), pas seulement `Preferences.set`. Toute demande : TOUS ses points faits avant « Fait. » (position souris oubliée le même jour).
- **PAGE DE VARIANTES = DERNIÈRE ACTION DU TOUR** (Phil furieux 2026-12-11) : une fois les variantes ouvertes, rendre la main AUSSITÔT ; suite complète seulement après le code des variantes validées.
- **CAUSE DÉJÀ ÉNONCÉE PAR PHIL DANS L'ISSUE = « Fait. » SEUL** (Phil furieux 2026-12-11, #433 : z-index qu'il avait lui-même soupçonné, ré-expliqué). Expliquer seulement une cause qu'il ignorait.
- **UNE FONCTIONNALITÉ FONCTIONNE QUAND PHIL LE DIT** (Phil furieux 2026-12-07) : jamais « ça fonctionne » d'après mes tests ; dire « testé : … », c'est tout.
- **JAMAIS LA SUITE COMPLÈTE DE TESTS TANT QUE DÉCISIONS/CODE RESTENT À FAIRE** (Phil furieux 2026-12-07) : seulement à la toute fin, tout décidé.
- Commande vocale des marques : décisions dans `.claude/commande_vocale.md` (2026-12-07, corrections 2026-12-08). La lire avant d'y travailler.
- **LISTE DE DÉCISIONS (absence de Phil) : SEULEMENT les vrais choix ouverts, le moins possible** (Phil furieux 2026-12-08 : 21 points dont des évidences et des choses déjà dans le manuel). Avant d'inventer une notation, la CHERCHER (manuel, code, fonte) : « sur pédale » = « /p ».
- Issue #220 (partage à distance) : spécification validée dans `.claude/partage_220.md` (2026-11-23). La lire avant d'y travailler.
- Tests d'interaction : utiliser de VRAIS événements (`test:realClick`, `test:realDrag` : sendInputEvent) ET une page DÉFILÉE. Les événements synthétiques (dispatchEvent, .click()) ont masqué #275 (Phil lassé, 2026-11-27).
- Contrôles ponctuels (SA_SMOKE, scripts jetables) ≠ tests : ne JAMAIS les appeler « tests » ni « validations » (Phil furieux 2026-11-24, croyait à une suite de tests).
- **#344/#346 PRÉFÉRENCES (décision de Phil, 2026-11-30)** : propres à l'analyse SEULEMENT largeur et hauteur de fenêtre, zoom, scroll. TOUT LE RESTE = valeurs de l'application, verrouillables pour une analyse (case cadenas « analyse » tout à droite, alignée, picto dans le style des autres ; survol : « En cochant cette case, le réglage courant, s’il diffère de la valeur par défaut, ne sera appliqué qu’à l’analyse courante. »).

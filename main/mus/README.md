# Langage Mus (partition rapide)

Traduction du langage **Mus** en code LilyPond, pour la « Partition rapide » (#328, menu « Outils > Partition rapide… », #333). Portage JavaScript du cœur de l'application ScoreImage (`ScoreSuite/ScoreImage`, Ruby), fait le 2026-11-29.

## Non synchronisé avec ScoreImage

**Le langage Mus de Table d'analyse N'EST PAS synchronisé avec ScoreImage.** Les deux évoluent séparément : une fonctionnalité ajoutée à ScoreImage n'arrive pas ici, et inversement. On n'ajoute ici que ce dont Table d'analyse a besoin. La référence du langage reste le manuel de ScoreImage (`ScoreImage/Manuel/Manuel_code_MUS.md`) pour ce qui a été porté.

## Ajouts propres à Table d'analyse

- **Altérations « - » et « + »** (`alterations.js`, #423, décisions de Phil 2026-12-07) : bémol `-`, double bémol `--`, dièse `+`, double dièse `++`, collés à la lettre de la note (`a-''4`, `<c e- g>`). Tonalités : `--tune B-`, `--tune F+`, mineur `m` (`--tune B-m`), aussi `\key e-` dans les notes. Transformées en `es`/`is` avant tout traitement. Anciennes notations (`aes`, `fis`, `--tune Bb`, `F#`, `Fd`, `bb-`) : erreur qui dit quoi écrire. Articulations et doigtés : `^` et `_` seulement (`c-.` = do bémol pointé ; après la durée, `c4-.` reste lu par LilyPond). Textes entre guillemets et variables définies intacts. Bibliothèque `libmus` récrite. Tests de référence : fichiers de ScoreImage récrits par `fromOldAlterations` ; doigtés et articulations par `-` écartés.
- **Anacrouse par la première barre** (`anacrouse.js`) : notes placées avant le premier `|` qui couvrent moins d'une mesure (métrique `--time a/b`, 4/4 sans métrique) → `\partial <durée couverte>` au début du code de chaque portée. Rien d'ajouté si `\partial` est déjà présent, si le début contient un élément dont la durée n'est pas lue avec certitude (n-olet, appoggiature, voix, texte, commande inconnue), ou si les portées ne donnent pas la même durée.

- **Plusieurs lignes, une portée** (`blockcode.js`, #425) : sans nom d'image (`->`) ni système à plusieurs portées déclaré (`--piano`, `--quatuor`, `--staves`, `--staves_names`, `--staves_keys`), chaque retour à la ligne devient un passage à la ligne forcé (`\break`). ScoreImage ignorait les lignes suivantes. Avec un nom d'image : une portée par ligne, comme dans ScoreImage.
- **Plusieurs images seulement avec plusieurs noms d'image** (`index.js`, #425, décision de Phil) : un bloc de notes seules (ni `->`, ni option, ni commande) après une ligne vide continue l'image précédente, avec un passage à la ligne forcé (`\break`). ScoreImage en faisait une image de plus (test `nom_image/sans`, écarté de la comparaison).
- **Numéros de mesure seulement sur demande** (`index.js`, #426) : sans `--mesures`, `--mesure N`, `--first_measure`, `--number_per…` ni `--measure_number_under_staff`, `\omit BarNumber`. Barres : affichées par défaut (`--barres OFF` pour les masquer), comme dans ScoreImage. Tests de référence : `musToLilypond(…, {scoreImage: true})`.
- **Rythmes** (`lilypond.js`, #540) : option `--rythme`, ou lignes faites seulement de `x` (avec durée, points, liaisons, ligatures), de silences et de barres (au moins un `x`) → une portée rythmique (`\new RhythmicStaff`) par ligne, sans clé ; `x` devient une note sans hauteur propre. Plusieurs lignes : plusieurs portées rythmiques superposées (`-> nom` puis `x4 x x x`, `x8 x x x x x x x`, `x1`).
- **Lignes non étirées** (`index.js`, #422) : code contenant `\break` → `ragged-right = ##t` dans `\paper` (sinon chaque ligne est étirée sur la largeur de la page A0).

## Fichiers

| Fichier | Rôle | Source Ruby |
|---|---|---|
| `index.js` | `musToLilypond(code, {folder, affixe})` → `[{image, ly, keep, onlyNew}]` : inclusions, découpe en blocs, une image par bloc | `Parser.rb`, `MusicScore.rb`, `Output` (noms, système) |
| `blockcode.js` | Un bloc : options (`--…`), définitions (`nom=`), image (`->`), commandes (`START`, `STOP`) ; transformations du code (variables, voix, reprises, ornements, barres, transpositions…) | `BlockCode.rb`, `BlockCode_mus_code_module.rb` |
| `lilypond.js` | Traduction d'une ligne en LilyPond, composition du fichier complet | `Lilypond.rb`, `grace_notes_module.rb` |
| `anacrouse.js` | Anacrouse déduite de la première barre (ajout propre à Table d'analyse) | — |
| `system.js` | Groupes de portées (`--staves_names`) | `System_Group_Staff.rb` |
| `transposition.js` | Armure des instruments transpositeurs | `Transposition.rb` (partie utile) |
| `regexps.js`, `errors.js` | Expressions régulières, erreurs (`ERREUR [500]`…) | `regexp_lilypond.rb`, `constants.rb` |
| `ruby.js` | Comportements Ruby reproduits (Hash à clés chaîne/symbole, `strip`, `split`, `gsub`…) | — |
| `libmus/` | Bibliothèque des `INCLUDE` | `libmus/` |
| `ly_modules/chiffrage.ly` | Module `--chiffrage` | `lib/ly_modules/` |
| `gen_references.rb` | Script qui a produit les références (voir Tests) | — |

L'image est produite par `main/quickScore.js` : LilyPond (`-dbackend=svg -dno-point-and-click -dcrop`) rogne lui-même l'image (plus d'Inkscape). LilyPond est cherché à l'endroit enregistré (préférence d'application `lilypond_command`), dans le `PATH`, puis aux endroits d'installation habituels (macOS, Windows, Linux) ; introuvable : proposition de le télécharger ou de le désigner.

## Non repris

- Fonctions `fn_…` (modules Ruby écrits par l'utilisateur à côté du `.mus`) : erreur claire.
- Statistiques (`--stats`), fichier MIDI (`--midi`), options de ligne de commande, tests interactifs.

## Tests

`tests/unit/mus.test.mjs` : pour chacun des 192 fichiers de test de ScoreImage (`tests/fixtures/mus/`), le code LilyPond produit doit être **identique** à celui de ScoreImage (Ruby 2.7.3), enregistré dans `tests/fixtures/mus/_references_ly.json` par `gen_references.rb` (lancé sur une copie de ScoreImage, état des classes remis à zéro entre deux fichiers). 191 identiques ; le 192ᵉ utilise `fn_…`.

`tests/app/partition_rapide.test.js` : de bout en bout dans l'application, avec LilyPond.

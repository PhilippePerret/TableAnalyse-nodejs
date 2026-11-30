# #328 — Partition rapide : décisions de Phil (2026-11-29)

1. Boite à outils : écartement des systèmes et export de l'image supprimés (fait, ce83567).
2. Partition rapide : traduction du langage **Mus** (nouveau nom, plus « muscore ») vers LilyPond RÉÉCRITE EN JAVASCRIPT dans Table d'analyse, d'après ScoreImage (`/Users/philippeperret/Programmes/ScoreSuite/ScoreImage`).
   - Seule dépendance externe : LilyPond (téléchargé par l'utilisateur, trouvé automatiquement, chemin réglable). Rognage : `lilypond -dbackend=svg -dno-point-and-click -dcrop` (plus d'Inkscape).
   - Plus de Ruby, de gems (clir, terminal-notifier…), d'Inkscape. Doit marcher sous macOS, Windows, Linux.
   - Cœur à porter (~3 800 lignes) : Parser, BlockCode (+ mus_code_module), Lilypond, System_Group_Staff, Transposition, regexp_lilypond, grace_notes_module, MusFile, OutputFiles, Config ; libmus (INCLUDE) repris. Statistiques non repris.
   - Validation : les 197 `.mus` des tests de ScoreImage → même code LilyPond. 29 tests échouent déjà (LilyPond 2.24.4 ?) : à trancher avec Phil.
3. NE RIEN TOUCHER à ScoreImage (exceptions autorisées : note « Problèmes connus » dans son README.md ; anacrouse par la première barre, lib/required/Anacrouse.rb + test barres/anacrouse, demandée par Phil le 2026-11-30). Ajout Mus demandé « aussi dans ScoreImage » → le faire dans les deux.
4. Pour essayer ScoreImage : COPIE dans le scratchpad, Ruby 4 avec `GEM_PATH=~/.rbenv/versions/2.7.3/lib/ruby/gems/2.7.0`.
5. (2026-11-29) Le langage Mus de TbA N'EST PAS synchronisé avec ScoreImage (à écrire dans les specs). Fonctionnalités ajoutées dans TbA seulement si besoin. Couverture visée : ce que propose ScoreImage aujourd'hui.
6. Chantier autorisé, carte blanche ; décisions prises seul à RASSEMBLER et donner à Phil à la fin (liste numérotée).
7. FAIT (2026-11-29, 7e7f753) : main/mus (portage), main/quickScore.js, tests (191/192 identiques à ScoreImage Ruby 2.7.3 ; fn_ non repris). Spécification : main/mus/README.md.

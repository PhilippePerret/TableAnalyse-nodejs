# #309 — Réglette des accords/harmonies : décisions de Phil (2026-11-29)

Aspects présentés : scratchpad `reglette/aspects.html` (A–E), puis `reglette/aspects2.html` (tailles plus petites, clair/sombre, deux réglettes). Validé, à coder (2026-11-29).

1. Réglette verticale (gauche/droite) ou horizontale (bas) avec les marques déjà utilisées, les plus utilisées en premier, liste actualisée en continu (comme les panneaux). Prendre et glisser une marque = duplication, sans Alt.
2. Carrés identiques, bords légèrement arrondis ; réglette à peine transparente.
3. Section des préférences « Valeurs des marques » renommée « Marques ». Y mettre :
   - « Afficher la réglette des accords/harmonies »
   - « Position de la réglette des marques » (popup : « à gauche », « à droite », « en bas »)
   - « Réglette des accords/harmonies escamotable » (apparaît quand la souris approche du bord)
   - « Aspect de la réglette » (popup : « claire », « sombre »)
   - « Intensité de la réglette » (curseur, effet immédiat)
   - « Séparer accord et harmonie » → débloque « Position des accords » et « Position des harmonies » (gauche/droite/bas)
4. Une seule réglette : délimiteur bordeaux (claire), blanc (sombre), même taille.
5. Libellés EXACTEMENT ceux-là. Aucun texte explicatif dans les préférences.
6. Taille : préférence « Taille des marques dans la réglette » (petite = 36, moyenne = 40, grosse = 44), petite par défaut.
7. La réglette ne déborde pas sur la bande supérieure. Marges réduites autour des marques, surtout côté bord.
8. Délimiteur NOIR (claire), blanc (sombre).
9. Harmonies : valeurs entrées (déjà utilisées), PAS les valeurs fixes des préférences.
10. « Intensité de la réglette » remplacée par « Transparence de la réglette » (curseur, défaut = un peu de transparence).
11. (2026-11-29, 2e passe) Section propre « Réglette des accords et harmonies » (après « Marques »), libellés sans « réglette » inutile :
   « Réglette des accords », « Réglette des harmonies » (en haut ; à gauche / à droite / en bas / Ne pas afficher ; même position = une seule réglette avec délimiteur), « Réglette escamotable », « Aspect », « Transparence », « Taille des marques » (petite 36, moyenne 40, grosse 44, très grosse 48).
   Plus de « Afficher la réglette… », « Position de la réglette des marques », « Séparer accord et harmonie ».
   Défauts : à gauche (les deux), sombre, transparence 70 %, grosse.
   Marges : ni trop (aspects2) ni trop peu (1re version : 2–4 px).
12. #310 : menu contextuel d'une marque de la réglette, « Sélectionner tous » : tout désélectionné, puis sélection des marques de MÊME TYPE et même valeur.
13. #319 (1re version, remplacée, cf. 14) : « Itérations minimales » remplacé par « Taux d’itérations minimales » : valeur affichée si (emplois de la valeur / marques du type) ≥ taux. Curseur seul (aucune valeur affichée), 3 % à 25 %, 12 % par défaut. Épinglées toujours affichées.
14. #319, calcul retenu (2026-11-29, « essaie comme ça, je verrai à l'usage ») : valeur affichée si emplois ≥ taux × emplois de la valeur la plus employée de son type. Curseur 10 % à 60 %, pas 0,5, 25 % par défaut. Copie d'essai de l'analyse de Phil (Direct-YT-2026-11-26) gardée dans le scratchpad `copie319/` : NE JAMAIS toucher à l'original.

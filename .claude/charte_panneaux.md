# Charte des panneaux (Phil, 2026-12-06, issue #390)

Appliquée à TOUS les panneaux (aspect seulement : paramètres et ordres inchangés).
Code : `renderer/css/themes.css`, section « CHARTE DES PANNEAUX ». Référence visuelle : `aspect_texte_390.png`.

1. Marges gauche/droite du contenu : 32 px.
2. Écarts VERTICAUX entre paramètres : inchangés (ne jamais y toucher).
3. Écart horizontal entre les éléments d'une ligne : 14 px.
4. Colonne des libellés alignés à droite ; tous les réglages commencent au même bord gauche.
5. Libellé seulement quand le réglage ne se comprend pas seul (Marges, Colonnes, Traits, Intensité, Rotation) ; pas de libellé pour police, alignement, couleur, cases à cocher.
6. « < » et « > » collés à leur champ (3 px) ; souris tenue : la valeur défile (partout, préférences comprises).
7. AUCUN champ plus large que sa plus grande valeur possible (avec un peu d'air) ; centrés ; unité après, à 6 px du champ.
8. Curseur seulement pour les grandes plages de valeurs (jamais pour 0 à 3, colonnes, veuves…) : 120 px, avant « < champ > ».
9. Case à cocher : celle des préférences (#306), APRÈS l'élément qu'elle qualifie (couleur → « texte », « bords »).
10. Alignement : pictos seuls (mot en infobulle).
11. Boutons « Valeurs par défaut » et « Définir comme préférence » : dernière ligne, à GAUCHE du panneau (sur toute la largeur, Phil 2026-12-11, #458).
12. Libellés : même taille, font-weight 550.
13. Traits : une seule ligne « Traits » = type, épaisseur (sans curseur, sans unité : px), côtés.
14. Page de maquette : le panneau SEUL, monté dans l'application (vrais composants), rien d'autre.
15. Libellés sans article (« Indentation première ligne », pas « de la première ligne »), règle non stricte.
16. Paramètres liés sur une même ligne (police + taille, colonnes + gouttière, veuves + orphelines).
17. Choix visuels par pictos (alignement, page simple / double page…), sur la ligne du réglage voisin naturel (page simple/double sur « Orientation »).
18. Plusieurs valeurs (marges) : un champ par valeur, comme dans les vraies applications.
19. Plusieurs valeurs sur une ligne (marges) : UN « < » au début et UN « > » à la fin, qui agissent sur le champ qui a le focus ; nom de chaque valeur au-dessus de son champ.
20. Pas de nom pour le premier champ quand le libellé de la ligne le dit déjà (« Colonnes [2] gouttière [20] px », pas « nombre »). Sinon, chaque champ d'une ligne porte son nom avant lui (« veuves [2] orphelines [2] »).
21. Unité à 6 px de son champ.
22. Suppression d'un élément d'une liste : « × » seul (aucun rond), gris, rouge au survol (cf. Partage, Vérifications).
23. Ajout : bouton normal de l'application (thème), avec son texte ; jamais de bouton rond.
24. Air au-dessus du pied de page : 40 px entre le dernier contenu (table, rangée…) et la bande des boutons du bas. Jamais rien de collé au pied.
25. Bouton « + » d'une table : collé à la ligne du bas de la table (aucun espace), à gauche, coins carrés (aucun arrondi), sans bord haut (la ligne de la table en tient lieu).
26. Colonnes d'une table : largeur à la mesure du contenu attendu (noms de variables : au moins 40 % de la table), jamais un champ trop court.

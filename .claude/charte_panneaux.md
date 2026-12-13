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
27. ONGLETS (Phil, 2026-12-13, aspect des textes longs) : TOUJOURS ce modèle, pour tout panneau à onglets. Composant `renderer/js/Tabs.js` (jamais réinventé), style `.panneau-ui div.tabs` (main.css) : onglets de classeur alignés à gauche (12 px), onglet choisi blanc, autres gris ; contenu encadré sur fond blanc ; tous les contenus dans la même case (taille du plus grand) : rien ne bouge d'un onglet à l'autre. Boutons communs (Valeurs par défaut…) sous les onglets. Dans un onglet, libellés inutiles quand le nom de l'onglet les dit déjà (onglet « Texte » : ni « Style », ni « Alignement », ni « Couleur »). Ordre des réglages : du plus général au plus particulier (« Pleine largeur », puis « Colonnes », puis « Marges »). Dans un onglet : lignes AÉRÉES (16 px entre elles), libellés DISCRETS (style des sous-libellés #458 : poids normal, gris #666, 16 px), à 26 px de leur réglage ; contenu à 32 px du bord gauche du cadre ; case à cocher : libellé à GAUCHE, dans la colonne des libellés. Air sous les boutons communs = air au-dessus (32 px, zone des messages comprise). Unités plus petites que les libellés (14 px). Onglet aux libellés de même aspect (« Marges ») : libellés fer à gauche. Aucun onglet plus large que les autres sans nécessité (sinon air inutile à droite de tous) : réglages larges sur une seule ligne, noms des valeurs en petit AU-DESSUS de leur champ (« gouttière » au-dessus de son champ, sur la ligne « Colonnes » ; marges sur toute la largeur, sans libellé à gauche, « marges » en petit au niveau de « haut », « droite », « bas », « gauche » — noms TOUJOURS gardés). JAMAIS de réglage étalé sur plusieurs lignes qui laisse de l'air en bas des autres onglets.
28. AIDE « ? » : bouton `button.aide` (texte « ? », style main.css), qui ouvre le manuel à l'ancre voulue (`invoke('app:openManual', {anchor})`) ; dans un panneau à sections, à droite du titre de la section (#476).

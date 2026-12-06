# #390 — Panneau « Aspect » des textes : décisions de Phil (2026-12-06)

- Base : panneau « Aspect » existant (BorderEditor), maquette `aspect_texte_390.png`.
- Ordre : Police + taille (pt) ; Alignement (pictos existants) ; Colonnes + gouttière ; Couleur ; Pleine largeur (marges en gris) ; Intensité ; Rotation (gadget, à la fin) ; « Valeurs par défaut » + « Définir comme préférence ».
- Pas de libellés de rangée. Lignes aérées horizontalement seulement (écarts verticaux inchangés).
- Champs étroits (jamais de place pour 4000 pt).
- « Éditable » supprimé : clic dans le texte → édition sur la table en texte brut (styles, variables visibles), rendu stylé en sortant.
- « Valeur par défaut » → « Valeurs par défaut ».
- (2026-12-06, 2e passe) Libellés gardés : Colonnes, Intensité, Rotation (+ Épaisseur, Traits des bords). Couleur : picker, valeur, puis CB « texte » et « bords ». Bords complets comme les autres panneaux (épaisseur, type de trait, côtés). Charte : `charte_panneaux.md`.
- (3e passe) Épaisseur sur la ligne « Traits », sans curseur ni unité. Texte long : Intensité et Rotation sans curseur. Libellés un peu plus gras. Boutons alignés à droite.
- (4e passe) Pleine largeur sous l'alignement. Texte long : Intensité et Rotation sur une même ligne. Rangée « Marge intérieure » (padding).
- (5e passe) « Marges » (px) sous l'alignement, puis Pleine largeur, Colonnes, Traits, Couleur, Intensité/Rotation.

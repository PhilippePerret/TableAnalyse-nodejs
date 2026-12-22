#!/bin/zsh
# Dépose les fichiers téléchargeables de la Release v<version> (GitHub) sur
# l'hébergement du site, sous les noms « Table Analyse.dmg »,
# « Table Analyse.exe », « Table Analyse.AppImage » (servis par
# api/telecharger.php du site), avec le numéro de leur version (fichier
# « version »).
#
# Usage : _scripts/deposer-telechargements.sh <version>
# (appelé par _scripts/publier.command après la fabrication)
#
# Écrit SEULEMENT dans DOSSIER (dossier des données du site, hors des
# sites publiés) : chaque fichier y est d'abord envoyé sous un nom
# provisoire, puis renommé (aucun fichier à moitié envoyé n'est proposé).
#
# Hébergement Alwaysdata saturé un jour : les fichiers peuvent aussi être
# déposés sur le CloudFlare de Phil (R2, qui héberge déjà la vidéo de
# démonstration), api/telecharger.php redirigeant alors vers eux.

VERSION="$1"
HEBERGEMENT="ssh-icare.alwaysdata.net"
DOSSIER="/home/icare/data/analyse_musicale/table-analyse"
APP_FOLDER="${0:A:h:h}"
cd "$APP_FOLDER" || exit 1

[[ -n "$VERSION" ]] || { echo "Usage : $0 <version>" ; exit 1 }

TMP=$(mktemp -d) || exit 1
trap 'rm -rf "$TMP"' EXIT

echo "Récupération des fichiers de la Release v$VERSION…"
gh release download "v$VERSION" -D "$TMP" -p '*.dmg' -p '*.exe' -p '*.AppImage' \
  || { echo "Fichiers de la Release v$VERSION introuvables." ; exit 1 }

ssh "$HEBERGEMENT" "mkdir -p '$DOSSIER'" || { echo "Hébergement injoignable." ; exit 1 }

# Tous les fichiers de la version, sinon rien n'est déposé
for EXT in dmg exe AppImage; do
  SOURCE=("$TMP"/*-$VERSION.$EXT(N))
  [[ -n "$SOURCE" ]] || { echo "Fichier .$EXT de la version $VERSION absent : rien n'est déposé." ; exit 1 }
done

for EXT in dmg exe AppImage; do
  SOURCE=("$TMP"/*-$VERSION.$EXT(N))
  echo "  Table Analyse.$EXT…"
  scp -q "$SOURCE[1]" "$HEBERGEMENT:$DOSSIER/.envoi.$EXT" \
    || { echo "Envoi de Table Analyse.$EXT impossible." ; exit 1 }
  # Fichier envoyé identique à celui de la Release (empreinte), avant d'être proposé
  LOCAL=$(shasum -a 256 "$SOURCE[1]" | cut -d' ' -f1)
  DISTANT=$(ssh "$HEBERGEMENT" "sha256sum '$DOSSIER/.envoi.$EXT'" | cut -d' ' -f1)
  [[ -n "$LOCAL" && "$LOCAL" == "$DISTANT" ]] || { echo "Table Analyse.$EXT envoyé ≠ fichier de la Release." ; exit 1 }
  ssh "$HEBERGEMENT" "mv -f '$DOSSIER/.envoi.$EXT' '$DOSSIER/Table Analyse.$EXT'" \
    || { echo "Mise en place de Table Analyse.$EXT impossible." ; exit 1 }
  [[ $(ssh "$HEBERGEMENT" "sha256sum '$DOSSIER/Table Analyse.$EXT'" | cut -d' ' -f1) == "$LOCAL" ]] \
    || { echo "Table Analyse.$EXT sur le site ≠ fichier de la Release." ; exit 1 }
done

ssh "$HEBERGEMENT" "printf '%s\n' '$VERSION' > '$DOSSIER/version'" || { echo "Écriture de la version impossible." ; exit 1 }
[[ $(ssh "$HEBERGEMENT" "cat '$DOSSIER/version'") == "$VERSION" ]] || { echo "Version écrite sur le site ≠ $VERSION." ; exit 1 }
echo "Fichiers de la version $VERSION déposés sur le site."

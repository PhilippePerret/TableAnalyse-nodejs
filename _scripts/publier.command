#!/bin/zsh
# Fabrique les versions téléchargeables de la Table d'analyse (macOS,
# Windows, Linux) sur GitHub et les publie dans la Release v<version> du
# dépôt (workflow .github/workflows/distribution.yml). Met à jour la
# version proposée par la page de téléchargement du site (src/lib/site.ts)
# et dépose ces fichiers sur l'hébergement du site, sous les noms
# « Table Analyse.<ext> » (_scripts/deposer-telechargements.sh).
#
# Le numéro de version est d'abord incrémenté (patch, mineure ou majeure,
# au choix, ou aucune incrémentation) dans VERSION, package.json et
# package-lock.json, commité et poussé.
#
# Requis : gh connecté (gh auth login), code poussé sur GitHub (la
# fabrication se fait à partir de la branche main du dépôt distant).

APP_FOLDER="${0:A:h:h}"
SITE="/Users/philippeperret/Sites/Atelier_Icare/Icare_2025/analyse_musicale/site"
WORKFLOW="distribution.yml"
cd "$APP_FOLDER" || exit 1

fin(){ echo "\n$1" ; echo "\n(Appuyer sur Entrée pour fermer)" ; read ; exit ${2:-1} }

command -v gh >/dev/null || fin "Commande gh introuvable (brew install gh)."
gh auth status >/dev/null 2>&1 || fin "gh n'est pas connecté (gh auth login)."

# Le dépôt distant doit contenir le code local
git fetch -q origin main || fin "Impossible de joindre GitHub."
if [[ $(git rev-parse HEAD) != $(git rev-parse origin/main) ]]; then
  fin "Le code local n'est pas celui de GitHub (main). Pousser d'abord les commits."
fi

# Manuel : régénéré si ses sources sont plus récentes, puis commité et poussé
MANUEL="Manuels/Manuel"
manuel_perime(){
  local src out
  for src in "$MANUEL/Manuel.adoc" "$MANUEL"/adocs/**/*(.N); do
    for out in "$MANUEL/Manuel.html" "$MANUEL/Manuel.epub"; do
      [[ ! -f "$out" || "$src" -nt "$out" ]] && return 0
    done
  done
  return 1
}
while manuel_perime; do
  echo "Le manuel (HTML/EPUB) est plus ancien que ses sources."
  echo -n "g = le générer ici, Entrée = c'est fait (bouton), i = ignorer ? "
  read REP
  case "$REP" in
    g)
      _scripts/manuel/generer.sh "$MANUEL/Manuel.adoc" || fin "Génération du manuel impossible." ;;
    i) break ;;
  esac
done
if [[ -n $(git status --porcelain -- "$MANUEL") ]]; then
  git add -A -- "$MANUEL" \
    && git commit -q -m "Actualisation du manuel" -- "$MANUEL" \
    && git push -q origin main || fin "Commit ou envoi du manuel impossible."
  echo "Manuel actualisé sur GitHub."
fi

# Nouveau numéro de version
OLD=$(node -p "require('./package.json').version")
echo "Version actuelle : $OLD"
echo -n "Incrémenter : p = patch, m = mineure, M = majeure, rien = garder $OLD ? "
read KIND
case "$KIND" in
  M) KIND=major ;;
  m) KIND=minor ;;
  p) KIND=patch ;;
  "") KIND="" ;;
  *) fin "Choix inconnu : $KIND" ;;
esac
if [[ -n "$KIND" ]]; then
  npm version "$KIND" --no-git-tag-version >/dev/null || fin "Incrémentation de la version impossible."
  VERSION=$(node -p "require('./package.json').version")
  echo "$VERSION" > VERSION
  git add VERSION package.json package-lock.json \
    && git commit -q -m "Version $VERSION" VERSION package.json package-lock.json \
    && git push -q origin main || fin "Commit ou envoi de la version $VERSION impossible."
else
  VERSION="$OLD"
fi

# Chaque étape est contrôlée : « Terminé » n'est affiché que si les trois
# fichiers de la version $VERSION, fabriqués à partir du code poussé, sont
# dans la Release, identiques sur le site, et la version écrite dans site.ts.
alerte(){
  osascript -e "display notification \"$1\" with title \"Table d’analyse\" sound name \"Basso\"" 2>/dev/null
  fin "$1"
}

# Code à partir duquel la fabrication doit se faire (poussé, cf. plus haut)
git fetch -q origin main || alerte "Impossible de joindre GitHub : version $VERSION NON annoncée."
SHA=$(git rev-parse origin/main)
[[ $(git rev-parse HEAD) == "$SHA" ]] || alerte "Code local ≠ GitHub : version $VERSION NON annoncée."
[[ $(git show "$SHA:package.json" | node -p "JSON.parse(require('fs').readFileSync(0)).version") == "$VERSION" ]] \
  || alerte "Le code poussé n'est pas en version $VERSION : version NON annoncée."

# Dernière fabrication connue AVANT le lancement : la nouvelle est celle qui
# vient après elle, lancée à la main, sur le code poussé
AVANT=$(gh run list --workflow "$WORKFLOW" --limit 1 --json databaseId -q '.[0].databaseId // 0') \
  || alerte "Liste des fabrications illisible : version $VERSION NON annoncée."
[[ -n "$AVANT" ]] || AVANT=0

echo "Fabrication et publication de la version $VERSION sur GitHub…"
gh workflow run "$WORKFLOW" --ref main || alerte "Lancement de la fabrication impossible : version $VERSION NON annoncée."
RUN_ID=""
for i in {1..60}; do
  sleep 5
  RUN_ID=$(gh run list --workflow "$WORKFLOW" --limit 20 --json databaseId,headSha,event \
    -q "[.[] | select(.databaseId > $AVANT and .headSha == \"$SHA\" and .event == \"workflow_dispatch\")] | last | .databaseId // empty" 2>/dev/null)
  [[ -n "$RUN_ID" ]] && break
done
[[ -n "$RUN_ID" ]] || alerte "Nouvelle fabrication introuvable : version $VERSION NON annoncée."
DEBUT=$(gh run view "$RUN_ID" --json createdAt -q '.createdAt') && [[ -n "$DEBUT" ]] \
  || alerte "Fabrication $RUN_ID illisible : version $VERSION NON annoncée."

# État de la fabrication : terminé, et ses 4 étapes (mac, Windows, Linux,
# Release) toutes réussies. Lecture impossible : relue, jamais tenue pour
# une réussite.
etat_fabrication(){
  local json
  for i in {1..10}; do
    json=$(gh run view "$RUN_ID" --json status,jobs 2>/dev/null) && [[ -n "$json" ]] && break
    json="" ; sleep 15
  done
  [[ -n "$json" ]] || return 2
  node -e '
    const r = JSON.parse(require("fs").readFileSync(0))
    if (r.status !== "completed") { console.log("(fabrication inachevée)") ; process.exit(1) }
    const attendus = ["build (macos", "build (windows", "build (ubuntu", "release"]
    const ko = attendus.filter(a => !r.jobs.some(j => j.name.startsWith(a) && j.conclusion === "success"))
    if (r.jobs.length !== 4 || ko.length) { console.log(ko.join("\n") || "(étapes inattendues)") ; process.exit(1) }
  ' <<< "$json"
}

# Fabrication ratée (ou annulée) : relancée, jusqu'à MAX_ECHECS échecs
# consécutifs. Au-delà : arrêt, la nouvelle version n'est pas annoncée.
MAX_ECHECS=10
ECHEC=0
while true; do
  gh run watch "$RUN_ID" >/dev/null 2>&1
  ECHECS=$(etat_fabrication)
  CODE=$?
  (( CODE == 0 )) && break
  (( CODE == 2 )) && alerte "État de la fabrication $RUN_ID illisible : version $VERSION NON annoncée."
  (( ECHEC++ ))
  echo "Échec $ECHEC/$MAX_ECHECS :\n$ECHECS"
  (( ECHEC >= MAX_ECHECS )) && alerte "$MAX_ECHECS échecs consécutifs de fabrication : version $VERSION NON annoncée (gh run view $RUN_ID --log-failed)."
  echo "Relance de la fabrication ratée…"
  gh run rerun "$RUN_ID" --failed || alerte "Relance de la fabrication impossible : version $VERSION NON annoncée."
  sleep 15
done

# Release : les trois fichiers de la version, tous envoyés par cette fabrication
echo "\nFichiers de la Release v$VERSION :"
ASSETS=$(gh release view "v$VERSION" --json assets 2>/dev/null) || alerte "Release v$VERSION illisible : version NON annoncée."
node -e '
  const [v, debut] = process.argv.slice(1)
  const a = JSON.parse(require("fs").readFileSync(0)).assets
  let ok = true
  for (const ext of ["dmg", "exe", "AppImage"]) {
    const f = a.find(x => x.name === `Table-Analyse-${v}.${ext}`)
    if (!f || f.size <= 0 || f.updatedAt < debut) { ok = false ; console.log(`  MANQUANT ou ANCIEN : Table-Analyse-${v}.${ext}`) }
    else console.log(`  ${f.name} (${f.size} octets)`)
  }
  process.exit(ok ? 0 : 1)
' "$VERSION" "$DEBUT" <<< "$ASSETS" || alerte "Release v$VERSION incomplète : version NON annoncée."

# Fichiers déposés sur l'hébergement du site (« Table Analyse.<ext> »),
# contrôlés un à un (cf. deposer-telechargements.sh)
"$APP_FOLDER/_scripts/deposer-telechargements.sh" "$VERSION" || alerte "Dépôt des fichiers sur le site raté : version $VERSION NON annoncée."

# Version proposée par la page de téléchargement du site
SITE_TS="$SITE/src/lib/site.ts"
[[ -f "$SITE_TS" ]] || alerte "Fichier $SITE_TS introuvable : version $VERSION NON écrite pour le site."
sed -i '' "s/^export const TABLE_ANALYSE_VERSION = .*/export const TABLE_ANALYSE_VERSION = '$VERSION';/" "$SITE_TS"
grep -qxF "export const TABLE_ANALYSE_VERSION = '$VERSION';" "$SITE_TS" \
  || alerte "Version $VERSION NON écrite dans $SITE_TS."

fin "Terminé (version $VERSION)." 0

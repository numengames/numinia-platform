#!/usr/bin/env bash
# publicar-version: publishes the engine as a GitHub release a server can take (deploy/actualizar.sh reads it) and a
# world can point at (arrancar.sh in a world's zip downloads motor-<short> from it; the fleet runs its image).
#   tools/publicar-version.sh [--en-seco] [--emergencia] [fichero-extra …]
#   tools/publicar-version.sh --toca [--emergencia]     only decide: prints why, writes publicar=si|no to $GITHUB_OUTPUT
# A release is made only when package.json's version differs from the one of the latest release (read from the commit
# its tag motor-<short> names): a merge that does not move the number publishes nothing (machines install «latest» by
# themselves). --emergencia is the explicit request to publish a commit anyway (a fix that cannot wait for a release).
# From a CLEAN checkout of a commit that is on origin/main: builds the installer (npm run deploy), proves it
# (tools/deploy-check.mjs), writes imagen.json (C7: {image, commit, build, digest, version} of
# ghcr.io/numengames/numinia-engine:sha-<commit>, which must ALREADY be in the registry — a release always means its
# image exists) and SHA256SUMS, and creates the release motor-<short> marked «latest», with instalar-motor.sh,
# SHA256SUMS, imagen.json, novedades.json (MIS-292: kind + text per change since the last release), funciones-motor.json (MIS-293: each feature and how a person reaches it, plus the world templates) and any extra file given (e.g. a world zip from /mundo). Needs `gh` with a token that may
# write releases (GH_TOKEN), and docker buildx or skopeo to read the image's digest (or PUBLICAR_DIGEST=sha256:…).
# The GitHub workflow (publicar-motor.yml, pasted by a person: the App cannot write .github/workflows/) builds and
# checks the installer once, builds and pushes the image from it, attests both and then calls this with
# PUBLICAR_HECHO=1 (use that installer, do not build another) and PUBLICAR_DIGEST.
# PUBLICAR_SUBDIR=engine/ when the engine lives in a subfolder of the repository (the monorepo): where its package.json is.
# --en-seco: everything but the release (and without the origin/main check): prints what it would publish.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=${PUBLICAR_REPO:-numengames/numinia-engine}
IMAGEN_REPO=${PUBLICAR_IMAGEN_REPO:-ghcr.io/numengames/numinia-engine}
SECO=0; TOCA=0; EMERGENCIA=0
while :; do
  case "${1:-}" in
    --en-seco) SECO=1 ;;
    --toca) TOCA=1 ;;
    --emergencia) EMERGENCIA=1 ;;
    --*) echo "opción desconocida $1 (--en-seco, --toca, --emergencia)"; exit 2 ;;
    *) break ;;
  esac
  shift
done

# prints why; returns 1 when there is nothing to publish. Stops the script when it cannot know: never a silent skip.
toca() {
  local v tag sha anterior salida
  v=$(node -p 'JSON.parse(require("fs").readFileSync("package.json","utf8")).version')
  if [ "$EMERGENCIA" = 1 ]; then echo "emergencia pedida a mano: se publica $v sin mirar si ya salió"; return 0; fi
  if ! salida=$(gh api "repos/$REPO/releases/latest" --jq .tag_name 2>&1); then
    case "$salida" in *"HTTP 404"*) echo "todavía no hay ninguna versión publicada: toca publicar $v"; return 0 ;; esac
    echo "no puedo saber cuál es la última versión publicada: $salida"; exit 1
  fi
  tag=$salida
  case "$tag" in motor-*) ;; *) echo "la última publicación ($tag) no es del motor: toca publicar $v"; return 0 ;; esac
  sha=${tag#motor-}
  if ! anterior=$(git show "$sha:${PUBLICAR_SUBDIR:-}package.json" 2> /dev/null); then
    echo "no encuentro aquí el commit de $tag (¿clon sin historia?): no sé qué versión salió; a mano, con --emergencia"; exit 1
  fi
  anterior=$(printf '%s' "$anterior" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).version')
  if [ "$anterior" = "$v" ]; then echo "la versión $v ya está publicada ($tag): no publico nada"; return 1; fi
  echo "la última publicada es $anterior ($tag) y esta es $v: toca publicar"
}

if [ "$TOCA" = 1 ]; then
  if toca; then si=si; else si=no; fi
  echo "publicar=$si" >> "${GITHUB_OUTPUT:-/dev/stdout}"
  exit 0
fi

[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "el árbol tiene cambios: publica solo un commit limpio"; exit 1; }
commit=$(git rev-parse HEAD)
if [ "$SECO" = 0 ]; then
  git fetch -q origin main
  git merge-base --is-ancestor HEAD origin/main || { echo "$(git rev-parse --short HEAD) no está en origin/main: solo se publica lo que pasó por una PR"; exit 1; }
fi
for f in "$@"; do [ -f "$f" ] || { echo "no existe $f"; exit 1; }; done
[ "$SECO" = 1 ] || toca || exit 0     # before building anything

if [ "${PUBLICAR_HECHO:-0}" != 1 ]; then
  npm run deploy
  node tools/deploy-check.mjs
fi
version=$(bash deploy/instalar-motor.sh --version)          # «numinia-engine <short> <date> · Node …»
corto=$(echo "$version" | awk '{ print $2 }')
build=$(echo "$version" | awk '{ print $2" "$3 }')
case "$corto" in *+*) echo "el instalador dice $corto: el árbol no estaba limpio"; exit 1 ;; esac
case "$commit" in "$corto"*) ;; *) echo "el instalador es de $corto y esto es $commit: construye el de este commit"; exit 1 ;; esac
tag="motor-$corto"
imagen="$IMAGEN_REPO:sha-$commit"
# a draft is a publication that died half way (nobody sees it): remove it and publish again
if [ "$SECO" = 0 ] && borrador=$(gh release view "$tag" --repo "$REPO" --json isDraft --jq .isDraft 2> /dev/null); then
  if [ "$borrador" != true ]; then echo "$tag ya está publicada"; exit 0; fi
  echo "$tag quedó a medias (borrador): la borro y publico de nuevo"
  gh release delete "$tag" --repo "$REPO" --yes
fi

# C7: the image of this very commit must be in the registry before its release exists
digest=${PUBLICAR_DIGEST:-}
if [ -z "$digest" ] && command -v docker > /dev/null && docker buildx version > /dev/null 2>&1; then
  digest=$(docker buildx imagetools inspect "$imagen" --format '{{json .Manifest}}' 2> /dev/null | sed -n 's/.*"digest":"\(sha256:[0-9a-f]\{64\}\)".*/\1/p' | head -1 || true)
fi
if [ -z "$digest" ] && command -v skopeo > /dev/null; then
  raw=$(skopeo inspect --raw "docker://$imagen" 2> /dev/null || true)
  [ -n "$raw" ] && digest="sha256:$(printf '%s' "$raw" | sha256sum | cut -d' ' -f1)"
fi
if ! [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "no encuentro la imagen $imagen en el registro (ni PUBLICAR_DIGEST): una versión siempre trae su imagen."
  echo "  súbela antes: npm run deploy && docker buildx build --platform linux/amd64,linux/arm64 --build-arg COMMIT=$commit -t $imagen --push ."
  exit 1
fi

dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
cp deploy/instalar-motor.sh "$dir/"
# MIS-292: the semantic version this release ships and the notes since the previous one (tools/novedades-release.mjs).
# `version` goes last in imagen.json: readers that only know the four older fields ignore it.
semver=$(node tools/novedades-release.mjs version)
[[ "$semver" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || { echo "versión semántica no válida: «$semver»"; exit 1; }
node tools/novedades-release.mjs novedades "$dir/novedades.json"
# MIS-293: every feature with the way a person reaches it, and the world templates (tools/funciones-motor.ts)
node tools/funciones-motor.ts "$dir/funciones-motor.json" > /dev/null
printf '{"image":"%s","commit":"%s","build":"%s","digest":"%s","version":"%s"}\n' "$imagen" "$commit" "$build" "$digest" "$semver" > "$dir/imagen.json"
for f in "$@"; do cp "$f" "$dir/"; done
( cd "$dir" && sha256sum instalar-motor.sh imagen.json novedades.json funciones-motor.json $(for f in "$@"; do basename "$f"; done) > SHA256SUMS )
suma=$(grep '  instalar-motor.sh$' "$dir/SHA256SUMS" | cut -d' ' -f1)
{
  echo "Motor \`$corto\` · v$semver — $(git log -1 --format=%s HEAD | cut -c1-200)"
  echo
  echo "\`$version\` · sha256 \`$suma\`"
  echo
  echo "Imagen: \`$imagen\` (\`$digest\`)"
  echo
  echo "Instalar en un servidor nuevo (Ubuntu 24.04 o Debian 12, como root):"
  echo
  echo '```bash'
  echo "curl -fsSLO https://github.com/$REPO/releases/download/$tag/instalar-motor.sh"
  echo "curl -fsSLO https://github.com/$REPO/releases/download/$tag/SHA256SUMS"
  echo "sha256sum -c --ignore-missing SHA256SUMS && sudo bash instalar-motor.sh --dominio TU-DOMINIO --auto-actualizar"
  echo '```'
  echo
  echo "Un servidor con \`--auto-actualizar\` instala esta versión solo en los próximos 10 minutos."
  for f in "$@"; do echo; echo "Adjunto: \`$(basename "$f")\` (súbelo en https://TU-DOMINIO/mundo si es un mundo)."; done
} > "$dir/notas.md"
if [ "$SECO" = 1 ]; then
  echo "en seco: publicaría $tag (--target $commit --latest) con:"; ( cd "$dir" && ls -l && cat SHA256SUMS imagen.json novedades.json funciones-motor.json )
  exit 0
fi
gh release create "$tag" "$dir/instalar-motor.sh" "$dir/SHA256SUMS" "$dir/imagen.json" "$dir/novedades.json" "$dir/funciones-motor.json" $(for f in "$@"; do echo "$dir/$(basename "$f")"; done) \
  --repo "$REPO" --target "$commit" --latest --title "Motor $corto" --notes-file "$dir/notas.md"
echo "publicada $tag · sha256 $suma · $imagen@$digest"

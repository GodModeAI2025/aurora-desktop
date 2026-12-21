#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  for candidate in "$HOME"/.nvm/versions/node/v*/bin/node(NOn); do
    if [[ -x "$candidate" ]]; then
      export PATH="$(dirname "$candidate"):$PATH"
      break
    fi
  done
fi
if ! command -v node >/dev/null 2>&1; then
  print "Für den lokalen Server benötigst du Node.js 22 oder neuer. Ich öffne die HTML-Datei. Einzelne Apps brauchen den Server."
  open index.html
  exit
fi
exec node ./start.mjs --open

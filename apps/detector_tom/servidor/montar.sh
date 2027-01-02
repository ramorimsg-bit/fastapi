#!/bin/bash
# Monta o site no formato de saída da Vercel. Uso: montar.sh <pasta do projeto na Vercel>
set -euo pipefail
origem=$(cd "$(dirname "$0")/.." && pwd)
saida="$1/.vercel/output"
funcao="$saida/functions/app.func"
rm -rf "$saida"
mkdir -p "$funcao" "$saida/static"
cp "$origem"/servidor/{app,index,paginas}.js "$origem"/servidor/package{,-lock}.json "$origem/index.html" "$funcao/"
cp "$origem/logo.png" "$origem/icone.png" "$saida/static/"
(cd "$funcao" && npm ci --omit=dev --no-audit --no-fund)
echo '{"runtime":"nodejs24.x","handler":"index.js","launcherType":"Nodejs","shouldAddHelpers":false,"regions":["gru1"],"maxDuration":15}' > "$funcao/.vc-config.json"
echo '{"version":3,"routes":[{"handle":"filesystem"},{"src":"/.*","dest":"/app"}]}' > "$saida/config.json"

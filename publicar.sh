#!/bin/sh
# Marca una versión nueva de todos los archivos para que los teléfonos y el panel
# carguen el código actualizado. Úsalo antes de cada commit que cambie el código.
set -e
cd "$(dirname "$0")"
V=$(date +%s)
echo "$V" > version.txt
for f in index.html pedido.html panel/index.html; do
  sed -i -E "s#((href|src)=\"(\.\./)?[a-z]+\.(css|js))(\?v=[0-9]+)?\"#\1?v=$V\"#g" "$f"
  sed -i -E "s#window\.APP_V = \"[0-9]+\"#window.APP_V = \"$V\"#" "$f"
done
echo "Versión $V"

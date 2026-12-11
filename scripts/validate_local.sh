#!/usr/bin/env bash
# Terse local validation of the full Sneaker stack.
# Requires config/config.json for live server checks; creates a default
# (Hoggit Training Server) config if absent.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "== map consistency =="
node scripts/check-maps.js || exit 1

echo "== frontend build =="
yarn build >/tmp/validate_frontend.log 2>&1 || { cat /tmp/validate_frontend.log; exit 1; }

echo "== go build + vet =="
export PATH=$PATH:/usr/local/go/bin
go build ./... >/tmp/validate_go.log 2>&1 || { cat /tmp/validate_go.log; exit 1; }
go vet ./... >>/tmp/validate_go.log 2>&1 || { cat /tmp/validate_go.log; exit 1; }

CONFIG_USED="config/config.json"
if [ ! -f config/config.json ]; then
  echo "== config/config.json missing; using default Hoggit Training Server =="
  cat > /tmp/validate_config.json <<'EOF'
{
    "servers": [
      {
        "name": "Hoggit Training Server",
        "hostname": "147.135.10.14",
        "port": 42674,
        "radar_refresh_rate": 2,
        "enable_friendly_ground_units": true,
        "enable_enemy_ground_units": true
      }
    ]
}
EOF
  CONFIG_USED="/tmp/validate_config.json"
fi

echo "== start server =="
# Build once and exec the binary directly: under `go run` the server is a
# child process that can survive the trap's kill, orphaning it on the port.
go build -o /tmp/validate_server_bin ./cmd/sneaker-server
/tmp/validate_server_bin -config "$CONFIG_USED" -bind "127.0.0.1:7788" >/tmp/validate_server.log 2>&1 &
SRV=$!
sleep 3

cleanup() { kill $SRV 2>/dev/null || true; }
trap cleanup EXIT

echo "== api /servers =="
curl -fsS http://127.0.0.1:7788/api/servers >/tmp/validate_servers.json
python3 -c "import json; s=json.load(open('/tmp/validate_servers.json')); print(f'servers: {len(s)}'); [print(f'  {x[\"name\"]}: {x[\"ground_unit_modes\"]}') for x in s]"

echo "== frontend assets =="
JS=$(ls dist/main.*.js | grep -v LICENSE | head -1 | xargs basename)
CSS=$(ls dist/main.*.css | grep -v LICENSE | head -1 | xargs basename)
for path in "/" "/static/$JS" "/static/$CSS" /favicon.ico; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:7788$path")
  [ "$code" = "200" ] || { echo "FAIL $path -> $code"; exit 1; }
done
echo "  assets OK (index.html, $JS, $CSS)"

echo "== live map data (unit events > 0) =="
python3 -c "import json; print('\n'.join(x['name'] for x in json.load(open('/tmp/validate_servers.json'))))" | while IFS= read -r s; do
  enc=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$s")
  n=$(timeout 4 curl -fsS -N "http://127.0.0.1:7788/api/servers/${enc}/events" < /dev/null 2>/dev/null | \
      python3 -c "
import sys, json
c = 0
for l in sys.stdin:
    if l.startswith('data: '):
        d = json.loads(l[6:]).get('d', {})
        c += len(d.get('created', [])) + len(d.get('updated', []))
print(c)
") || true
  n=${n:-0}
  [ "$n" -gt 0 ] || { echo "FAIL $s: no unit events"; exit 1; }
  echo "  $s: $n unit events"
done

echo "ALL VALIDATIONS PASSED"

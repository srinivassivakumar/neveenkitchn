#!/bin/bash
# Menu API works: returns a numeric version and an items array.
curl -fsS -m 8 http://127.0.0.1:3000/api/menu | jq -e '(.version|type=="number") and (.items|type=="array")' >/dev/null

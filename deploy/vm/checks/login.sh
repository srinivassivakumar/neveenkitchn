#!/bin/bash
# Owner login path is alive: a wrong password must be refused with 401 (not 5xx, not a hang).
code=$(curl -s -m 8 -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"healthcheck","password":"wrong"}')
[ "$code" = "401" ]

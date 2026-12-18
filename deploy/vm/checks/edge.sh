#!/bin/bash
# What customers use works end to end: CloudFront -> Funnel -> this app.
curl -fsS -m 15 https://d142zvqo4sj9pg.cloudfront.net/api/health | jq -e '.status=="ok"' >/dev/null

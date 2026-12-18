#!/bin/bash
# A database backup younger than 26 hours exists (the nightly timer runs at 03:30).
find /var/backups/naveens-kitchen -name 'kitchen-*.db' -mmin -1560 2>/dev/null | grep -q .

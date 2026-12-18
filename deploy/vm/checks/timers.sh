#!/bin/bash
# The nightly-backup and auto-update timers are running.
systemctl is-active --quiet nk-backup.timer && systemctl is-active --quiet nk-update.timer

#!/bin/bash
cd "$(dirname "$0")"
while true; do
  echo "[$(date)] Starting maritime-agent service..." >> service.log
  bun index.ts >> service.log 2>&1
  EXIT_CODE=$?
  echo "[$(date)] Service exited with code $EXIT_CODE, restarting in 2s..." >> service.log
  sleep 2
done

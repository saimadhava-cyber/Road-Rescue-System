#!/usr/bin/env bash
set -uo pipefail

nohup appium --address 127.0.0.1 --port 4723 --allow-insecure chromedriver_autodownload > /tmp/appium.log 2>&1 &
APPIUM_PID=$!

cleanup() {
  kill "$APPIUM_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:4723/status >/dev/null 2>&1; then
    echo "Appium server ready on 127.0.0.1:4723"
    break
  fi
  sleep 1
done

export NODE_ENV=test
export ENABLE_TEST_FIXTURES=true
export APPIUM_HOST=127.0.0.1
export APPIUM_PORT=4723
export APPIUM_BASE_URL=http://10.0.2.2:8096
export REQUIRE_APPIUM_EXECUTION=true

node appium-tests/run-all.js
exit $?

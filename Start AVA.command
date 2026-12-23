#!/bin/bash
# Double-click to start Vodafone AI and open it in the browser. Close the window to stop it.
cd "$(dirname "$0")" || exit 1
URL=http://localhost:8040
up() { curl -s -m 2 "$URL/" | grep -q "<title>Vodafone AI"; }

if up; then
  echo "Vodafone AI is already running. Opening it now."
  open "$URL"
  exit 0
fi

if [ ! -x .venv/bin/python ]; then
  echo "First run: setting up. This needs the internet and can take a minute."
  python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt || {
    echo "Setup failed. The message above says why."; read -r -p "Press Return to close."; exit 1; }
fi

echo "Starting Vodafone AI. Keep this window open while you use it; close it to stop Vodafone AI."
( for _ in $(seq 40); do up && open "$URL" && break; sleep 0.25; done ) &
.venv/bin/python -m server.app --port 8040
echo "Vodafone AI has stopped."
read -r -p "Press Return to close."

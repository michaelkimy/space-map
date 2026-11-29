#!/bin/sh
# Rebuild every model (skips dev-only ones starting with "_").
#   sh models/build_all.sh
set -e
cd "$(dirname "$0")/.."
for script in models/build_[!_]*.py; do
  echo "== $script"
  blender --background --python "$script" 2>&1 | grep -E "^\[|Error|Traceback" || true
done

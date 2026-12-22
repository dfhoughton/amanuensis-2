#!/bin/sh
set -eu

# Compatibility wrapper for the original direct build invocation.
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$SCRIPT_DIR/build.mjs" "$@"

#!/bin/sh
# Runs the MPR tests against the stand-in viewer (tests/mock.html).
# Needs Node and Playwright with Chromium.
set -e
cd "$(dirname "$0")"
for t in run obl four release toggle idle skin zones levels split corners slab exp compare cmpicon match cmpbar active later ident imgtext version keep search nav lock fourth tools coreg; do echo "== $t"; node "$t.js"; done

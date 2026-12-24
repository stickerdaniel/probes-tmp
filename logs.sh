#!/bin/bash
# usage: logs.sh <prefix> <job:name>...
p=$1; shift
for j in "$@"; do gh api --allow-escape-sequences repos/stickerdaniel/probes-tmp/actions/jobs/${j%%:*}/logs | sed 's/\x1b\[[0-9;]*m//g; s/^[0-9TZ:.-]* //; s/\r$//' > $p-${j##*:}.log; done

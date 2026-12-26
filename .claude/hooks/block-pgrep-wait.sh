#!/bin/bash

# A loop that waits on `pgrep -f <pattern>` never ends on Linux: the pattern is
# part of the loop's own command line, so pgrep always finds the shell that runs
# the loop. In the Sandcastle sandbox such loops sat until the 10 minute limit
# while the awaited command had finished in seconds.

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command')

if echo "$COMMAND" | grep -qE '\b(until|while)\b[^;|]*\bpgrep\b[^;|]* -[a-zA-Z]*f'; then
  echo "BLOCKED: a loop on 'pgrep -f' matches its own shell and never ends. Start the command with run_in_background and wait for its completion notification, or wait on its process id with 'wait \$pid'." >&2
  exit 2
fi

exit 0

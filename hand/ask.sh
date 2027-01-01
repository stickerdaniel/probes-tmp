#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
. "$here/questions.sh"
[ -x "$claude" ] || stop "$claude is missing."
cd "$home" || stop "the test folder is gone."
strict=(--strict-mcp-config --no-session-persistence --setting-sources project --permission-mode dontAsk --tools "")
[ "$(echo 'Answer with the two letters OK and nothing else.' | "$claude" -p "${strict[@]}" 2>/dev/null)" = OK ] || stop "Claude Code does not answer. No question was asked."
"$here/limit.sh" || exit 1
rule='Use exactly one OwnMCP tool, exactly one time. Then answer with one line and nothing else. On success: OK|<number>|<identifier>. On an error of the tool: ERROR|<name of the error>. Do not write any name or any text of a message.'
ask() {
  from=$SECONDS
  line=$(printf '%s\n%s\n' "$rule" "$3" | "$claude" -p "${strict[@]}" --mcp-config "$home/mcp.json" --allowedTools "mcp__ownmcp__$2" 2>/dev/null | tail -n 1)
  took=$((SECONDS - from))
  if [[ "$line" =~ ^OK\|([0-9]{1,4})\|([A-Za-z0-9:_=,%().+-]{0,200})$ ]]; then
    number=${BASH_REMATCH[1]}
    id=${BASH_REMATCH[2]}
    echo "Question $1: worked, number $number, $took s. $("$here/limit.sh")"
  else
    [[ "$line" =~ ^ERROR\|([A-Za-z_]{1,40}) ]] && name=${BASH_REMATCH[1]} || name="no answer in the agreed form"
    echo "Question $1: $name, $took s. $("$here/limit.sh")"
    return 1
  fi
}
ask 1 "$tool1" "$text1" && [ -n "$id" ] || stop "no question after this one."
ask 2 "$tool2" "${text2//IDENTIFIER/$id}" || stop "no question after this one."
ask 3 "$tool3" "$text3" || stop "no question after this one."
[ -n "$id" ] && [ "$number" != 0 ] || { echo "Question 4: skipped, there is no conversation."; exit 0; }
last=$id
echo "Waiting a minute, the site is asked 3 times a minute at most."
sleep 61
ask 4 "$tool4" "${text4//IDENTIFIER/$last}" || stop "no question after this one."
echo "READY: all four questions worked."

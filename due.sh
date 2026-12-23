set -euo pipefail
if [ "$GITHUB_EVENT_NAME" = pull_request ]; then
  case "$HEAD_REPO:$HEAD_REF" in
    "$GITHUB_REPOSITORY:probe/train-run-"*) echo due=true ;;
    *) echo due=false ;;
  esac
  exit
fi
sleep 90
tip=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/${GITHUB_REF#refs/heads/}" --jq .object.sha)
if [ "$tip" != "$GITHUB_SHA" ]; then echo due=false; echo reason=replaced; exit; fi
tree=$(git rev-parse 'HEAD^{tree}')
run=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/train-probe.yml/runs?event=pull_request&status=success&per_page=50" --jq "[.workflow_runs[] | select(.head_repository.full_name == \"$GITHUB_REPOSITORY\") | select(.head_branch | startswith(\"probe/train-run-\")) | select(.head_commit.tree_id == \"$tree\") | .id][0] // empty")
if [ -n "$run" ]; then echo due=false; echo "reason=tested in run $run"; else echo due=true; echo reason=untested; fi

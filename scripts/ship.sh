#!/usr/bin/env bash
# Commit, build, and only then push.
#
# Why this exists: on 25 Dec a revert was committed, the build in the same
# command failed on article facts, and the push ran anyway because nothing tied
# the two together. The commit that was supposed to remove a wrong redirect could
# not deploy, and the redirect stayed live for another ten minutes while the
# report said it was gone.
#
# A build that fails must stop the push. Run this instead of a bare
# `git commit && git push`, or keep the build and the push in separate calls and
# read the exit code in between.
set -u
cd "$(dirname "$0")/.." || exit 1

msg=${1:-}
if [ -z "$msg" ]; then
  echo "usage: scripts/ship.sh \"commit message\"   (commits nothing if the tree is clean)"
  exit 2
fi

if [ -n "$(git status --porcelain)" ]; then
  git add -A || exit 1
  git commit -q -m "$msg" || exit 1
  echo "committed: $(git log --oneline -1)"
else
  echo "nothing to commit; building the current tree"
fi

echo "building..."
if ! npm run build > /tmp/ship-build.log 2>&1; then
  echo "BUILD FAILED - nothing was pushed. Last lines:"
  tail -20 /tmp/ship-build.log
  exit 1
fi

echo "build ok; pushing"
git push origin main || exit 1
echo "pushed: $(git log --oneline -1)"

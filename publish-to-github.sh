#!/usr/bin/env bash
# Publish this folder as a GitHub repository, in one command.
#
# One-time setup:
#   1. Install the GitHub CLI:  https://cli.github.com
#   2. Log in:                  gh auth login
#
# Then, from this folder:
#   ./publish-to-github.sh                  # creates "gbp-inr-lab"
#   ./publish-to-github.sh my-repo-name     # or choose your own name
#   ./publish-to-github.sh my-name --private
#
# Afterwards, for a live page: repo → Settings → Pages → main / (root) → Save.

set -euo pipefail
cd "$(dirname "$0")"

NAME="${1:-gbp-inr-lab}"
VISIBILITY="${2:---public}"

command -v gh >/dev/null || { echo "GitHub CLI not found — install it from https://cli.github.com"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Not logged in — run: gh auth login"; exit 1; }

[ -d .git ] || git init -b main

git add -A
git commit -m "GBP/INR lab: transfer costs, tax brackets, six months of rates" || echo "Nothing new to commit."

if git remote get-url origin >/dev/null 2>&1; then
  git push -u origin main
else
  gh repo create "$NAME" "$VISIBILITY" --source=. --remote=origin --push
fi

echo
echo "Repository: https://github.com/$(gh api user -q .login)/$NAME"

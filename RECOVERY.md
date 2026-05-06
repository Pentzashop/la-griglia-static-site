# RECOVERY.md

## Check current state
git status
git diff --stat

## Undo uncommitted changes
git restore .

## Return to previous commit
git reset --hard HEAD~1

## Restore specific file from last commit
git restore path/to/file

## Create manual folder backup
Copy-Item -Recurse -Force . '..\la-griglia-backup'

## Emergency rule
If something breaks:
1. Stop.
2. Do not patch randomly.
3. Check git status.
4. Identify changed files.
5. Restore only the broken file or rollback.

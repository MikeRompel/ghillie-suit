# Merges a new upstream Skins into a sync branch, re-applies the rename and our patches, and runs every test.
#
#   powershell -ExecutionPolicy Bypass -File scripts/ghillie/sync.ps1
#
# It never pushes and never touches main. It leaves a branch sync/<date>-<upstream commit> to push and open a pull
# request from (against MikeRompel/ghillie-suit, never against upstream).
#
# How a sync stays mechanical: upstream's files are never edited by hand here. Where upstream and we changed the same
# lines, upstream's side is taken (-X theirs), and scripts/ghillie/rename.mjs then puts our rename and patches back.
# scripts/ghillie/verify.mjs guards that: it runs before the merge (no hand edits to lose) and after it (the result
# is exactly upstream plus the script).
# The one thing that needs a person is a patch whose anchor upstream moved: the script stops, names the patch, and
# the sync log gets a "needs a person" line. Those lines are the count behind the decision to stop tracking upstream.

# -From names what to merge; it is upstream/main unless a test passes another ref.
param([string]$From = "upstream/main")

$ErrorActionPreference = "Stop"

function Invoke-Git {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed with exit code $LASTEXITCODE" }
}

function Add-LogLine([string]$line) {
    $path = Join-Path (Get-Location) "docs\ghillie\sync-log.md"
    [System.IO.File]::AppendAllText($path, $line + "`n", (New-Object System.Text.UTF8Encoding($false)))
}

function Invoke-Check([string]$what, [scriptblock]$run) {
    Write-Host "sync: $what"
    & $run
    if ($LASTEXITCODE -ne 0) { throw "$what failed" }
}

Set-Location (& git rev-parse --show-toplevel)
if (& git status --porcelain) { throw "The working tree is not clean. Commit or stash first." }

Invoke-Git fetch --quiet upstream
& git rev-parse --verify --quiet "$From^{commit}" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "There is no ref named $From to merge." }

# Taking upstream's side of a conflict is only safe while no upstream file carries a hand edit. Check first.
& node scripts/ghillie/verify.mjs
if ($LASTEXITCODE -ne 0) { throw "Upstream files were edited by hand (listed above). Turn those edits into patches before syncing." }
$behind = [int](& git rev-list --count "HEAD..$From")
if ($behind -eq 0) {
    Write-Host "sync: nothing to merge, $From is already in this branch."
    exit 0
}

$upstream = (& git rev-parse --short $From)
$date = Get-Date -Format "yyyy-MM-dd"
$branch = "sync/$date-$upstream"
Invoke-Git checkout --quiet -b $branch

Write-Host "sync: merging $behind upstream commit(s), up to $upstream, into $branch"
& git merge --no-edit -X theirs $From
if ($LASTEXITCODE -ne 0) {
    $stuck = @(& git diff --name-only --diff-filter=U)
    Add-LogLine "| $date | $upstream | $behind | needs a person | git could not merge: $($stuck -join ', ') |"
    Write-Host "sync: git could not merge these by itself: $($stuck -join ', ')"
    Write-Host "sync: resolve them on $branch, commit, then run: node scripts/ghillie/rename.mjs"
    exit 1
}

# Our rename and patches go back on top of whatever upstream changed.
$renamed = & node scripts/ghillie/rename.mjs
if ($LASTEXITCODE -ne 0) {
    Add-LogLine "| $date | $upstream | $behind | needs a person | rename.mjs stopped: a patch's anchor moved (run it to see which) |"
    Write-Host "sync: rename.mjs stopped. Run it to see which patch lost its anchor, fix that patch in scripts/ghillie/patches.mjs, and run it again."
    exit 1
}
$renamed | ForEach-Object { Write-Host $_ }

try {
    Invoke-Check "rename script tests" { & node --test scripts/ghillie/rename.test.mjs | Out-Null }
    Invoke-Check "rename is idempotent" { & node scripts/ghillie/rename.mjs --check | Out-Null }
    Invoke-Check "the merged tree is upstream $upstream plus the script, nothing else" { & node scripts/ghillie/verify.mjs --ref $From | Out-Null }
    Invoke-Check "Ghillie Suit tests (upstream's suite and ours)" { & claude plugin test . | Out-Null }
    Invoke-Check "plan-tax tests" { & claude plugin test .mods/plan-tax | Out-Null }
    Invoke-Check "Ghillie Suit manifest" { & claude plugin validate . | Out-Null }
    Invoke-Check "plan-tax manifest" { & claude plugin validate .mods/plan-tax | Out-Null }
    Invoke-Check "the installed copy of Ghillie Suit" { & claude plugin validate .mods/ghillie-suit | Out-Null }
}
catch {
    Add-LogLine "| $date | $upstream | $behind | needs a person | merged and renamed, but: $($_.Exception.Message) |"
    Write-Host "sync: $($_.Exception.Message). The merge is on $branch, uncommitted changes included; fix and commit there."
    exit 1
}

Add-LogLine "| $date | $upstream | $behind | clean | merged, renamed and patched by script; every test passed |"
Invoke-Git add -A
Invoke-Git commit --quiet -m "Ghillie Suit: rename and patches re-applied after upstream $upstream"

Write-Host ""
Write-Host "sync: done, on branch $branch. Nothing was pushed."
Write-Host "sync: next, push it and open a pull request against MikeRompel/ghillie-suit:"
Write-Host "  git push -u origin $branch"
Write-Host "  gh pr create --repo MikeRompel/ghillie-suit --base main --head $branch --title `"Sync upstream Skins $upstream`" --body-file <file>"

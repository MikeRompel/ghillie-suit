# Upstream sync log

One line per sync of upstream Skins (`hellosverre/claude-skins`) into this fork, written by
`scripts/ghillie/sync.ps1`. "clean" means the merge, the rename and every patch were applied by script and every
test passed. "needs a person" means git could not merge something, a patch's anchor moved, or a test failed.

This is the evidence for one decision: if "needs a person" becomes the usual result, stop tracking upstream and
develop Ghillie Suit on its own (Mike, 2026-11-28).

| Date | Upstream commit | Commits merged | Result | Notes |
| --- | --- | --- | --- | --- |
| 2026-11-28 | a4cdb19 | fork point | clean | forked at upstream's main (0.5.16 plus three fixes); 269 upstream tests green after the rename |

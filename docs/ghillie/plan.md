# Ghillie Suit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn this fork of hellosverre/claude-skins into the plugin `ghillie-suit`, with our skins, words and two
small drawing patches, shipped with the companion mod `plan-tax` from one marketplace, while staying mergeable with
upstream.

**Architecture:** Upstream's files are renamed by an idempotent script, never by hand. Our own content lives in new
files. Two one-line patches and a handful of one-line edits are the only hand changes to upstream files. Defaults are
seeded by plan-tax through Skins' own `/skin` command, so upstream's defaults and the tests that pin them stay.

**Tech Stack:** TypeScript hooks modules for Claude Code 2.1.288+, `claude plugin test` and `claude plugin validate`,
Node 22+ for the scripts and their `node --test` tests.

**Spec:** `docs/ghillie/design.md` (copied from the AIOS note on 2026-11-28).

## Global Constraints

- Repo `H:\git\ghillie-suit`, origin `MikeRompel/ghillie-suit` (public), upstream `hellosverre/claude-skins`. Work on
  branch `ghillie-overlay`; never commit to or push `main`; finish with a PR **against `MikeRompel/ghillie-suit`**
  (`gh pr create --repo MikeRompel/ghillie-suit --body-file <tempfile>`), never against upstream. Mike merges.
- Commit messages single-line, no AI attribution, no `Co-Authored-By`. PR title and body likewise.
- Files UTF-8 without BOM. PowerShell 5.1: no `&&`.
- Plugin name `ghillie-suit`; marketplace name `ghillie-mods`; command stays `/skin`; noun stays `$.skins`.
- Upstream's suite must stay green after every task: `claude plugin test .` (269 tests at baseline a4cdb19).
- Card surface: plum `#1f1630`, zebra `#180f27`. `ii-board` and `night-owl-plum` both use it.
- Colour rules (design, "Colour rules"): red, orange, yellow and green families are statuses only; accents and
  charts are cool hues, their tints and hot pink. Skin palettes, exactly:
  - `ii-board`: user `#7aa2ff`, fg `#e6e9ef`, muted `#9aa4b5`, ok `#4ade80`, warn `#facc15`, err `#f87171`,
    read `#7aa2ff`, write `#8892cd`, run `#e876a0`, search `#b794f6`, web `#66b8b0`, mcp `#c4b5fd`, other `#94a3b8`.
  - `night-owl-plum`: Night Owl's palette with ok `#addb67`, warn `#ecc48d`, err `#ef5350`, read `#7fdbca`,
    write `#82aaff`, run `#ff8bc0`, search `#c792ea`, web `#82aaff`, mcp `#7fdbca`, other `#d6deeb`.
- plan-tax bar presets: orchid, purple, blue, blue-green, periwinkle, hot-pink (values in plan-tax's `plan.ts`).

## Rulings made before Task 1

- **Defaults are not edits to `DEFAULT_PREFS`.** Measured: changing the default skin fails 14 upstream tests, the
  band default 12. plan-tax seeds them instead (Task 5). Cost if wrong: a fresh install shows `noir` and rings for
  one session start where `/skin` cannot be run by another mod.
- **The "bars in Skins' band" patch is dropped.** Mike designed the band in plan-tax after approving that patch
  (two rows, Recap, Colour, Hide, Compact); drawing bars in Skins' band too would duplicate it. Skins' band is
  switched off by the seed. Cost if wrong: one new file and an import swap later.
- **Upstream's update notice and star notice stay as they are.** With a `-ghillie.N` version, upstream's `isNewer`
  (plain x.y.z only) never fires, so the notice cannot appear; the star notice credits the upstream author once.
  Only the fetched URL changes, to our repo. Cost if wrong: one toast.

## Review Focus

1. Running the rename script twice, or on a tree upstream has moved on, must not corrupt files: second run changes
   nothing; a missing anchor fails loudly with the file and rule named, never silently.
2. A session with upstream Skins installed and plan-tax seeding: `/skin ii-board` fails there; it must fail quietly
   and not retry every turn.
3. The card fill must not hide card content (it goes behind the body, inside the clip) on every card type: code,
   diff, table, shell, chart, math.
4. A step with a description on the desktop keeps that description; only the bare engine word is replaced, and
   `/skin words claude` still restores the engine's.
5. A word longer than upstream's 24-character cap, or a duplicate, in `ghillie-words.ts`.

---

### Task 1: Rename by script

**Files:**
- Create: `scripts/ghillie/rename.mjs`, `scripts/ghillie/rename.test.mjs`, `scripts/ghillie/marketplace.json`,
  `scripts/ghillie/release.json` (`{ "n": 1 }`)
- Modified by the script only: `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `hooks/**`, `tests/**`,
  `bench/**`, `skills/**`, `types/index.d.ts`

**Interfaces:**
- Produces: `node scripts/ghillie/rename.mjs [--check] [--root <dir>]`. Exit 0 and prints each file it changed;
  `--check` changes nothing and exits 1 if anything would change. Exported `rename(root, { check })` returns
  `{ changed: string[] }` and throws `Error("<rule>: anchor missing in <file>")` when a required anchor is absent
  from an un-renamed file.

Rules, each idempotent:
1. `plugin.json`: `"name": "skins"` → `"name": "ghillie-suit"`; a plain `x.y.z` version gains `-ghillie.<n>`.
2. `plugin: 'skins'` → `plugin: 'ghillie-suit'` in every `.ts`/`.tsx` under `hooks`, `tests`, `bench`.
3. `types/index.d.ts`: inside `interface PluginState {`, the key `skins:` → `'ghillie-suit':`. The `skins` noun in
   `EngineInterface` is untouched.
4. `mcp__skins__` → `mcp__ghillie-suit__` in `hooks`, `tests`, `skills`.
5. `hooks/updates.ts`: `hellosverre/claude-skins/main/.claude-plugin/plugin.json` → `MikeRompel/ghillie-suit/main/...`.
6. `.claude-plugin/marketplace.json` is replaced by `scripts/ghillie/marketplace.json`.
7. `tests/logic.test.ts`: `expect(SKINS.length).toBe(16)` → `toBe(16 + <number of files matching hooks/themes/ghillie-*.ts>)`.

- [ ] **Step 1:** Write `rename.test.mjs` (`node:test`): builds a small fixture tree in a temp dir with one file per
  rule; asserts each rule's result; asserts a second run returns `changed: []`; asserts `--check` on a renamed tree
  exits clean; asserts a fixture missing rule 3's anchor throws naming the rule and file.
- [ ] **Step 2:** Run `node --test scripts/ghillie/`. Expected: FAIL, `rename.mjs` not found.
- [ ] **Step 3:** Implement `rename.mjs`.
- [ ] **Step 4:** `node --test scripts/ghillie/` → PASS. Then `node scripts/ghillie/rename.mjs`, then
  `node scripts/ghillie/rename.mjs --check` → exit 0, and `claude plugin test .` → 269 pass, `claude plugin validate .` passes.
- [ ] **Step 5:** Commit `Ghillie Suit: rename by script`.

### Task 2: Card fill and the desktop spinner word

**Files:**
- Modify: `hooks/svg-kit.ts` (`svgCard`: one filled rect behind the body, inside the clip group, `fill` = `palette.surface`)
- Modify: `hooks/register.tsx` (Spinner hook, non-terminal branch: the word shown when a step has no message)
- Test: `tests/ghillie.test.tsx` (new)

- [ ] **Step 1:** Tests: (a) `svgCard(100, 40, palette, '', '<text>x</text>')` contains
  `<rect width="100" height="40" fill="${palette.surface}"/>` before the body and still ends with the outline;
  (b) on the desktop a Spinner with `message: null` and the engine word `Thinking` draws one of the active skin's
  spinner words, with `message: 'Creating notes.md'` draws that message, and after `/skin words claude` draws `Thinking`.
- [ ] **Step 2:** `claude plugin test .` → the new tests FAIL for the right reason.
- [ ] **Step 3:** Make the two edits. In the Spinner hook the word is
  `e.props.message ?? (active.prefs.words === 'claude' ? e.props.word : (pick(active.skin.spinner, e.props.word) ?? e.props.word))`.
- [ ] **Step 4:** `claude plugin test .` → all pass. Any upstream test that pins `fill="none"` on the shell or the
  engine word on the desktop is a ruling: patch it by a rename-script rule if mechanical, else record it.
- [ ] **Step 5:** Commit `Ghillie Suit: filled cards and skin words on the desktop`.

### Task 3: Our skins and words

**Files:**
- Create: `hooks/ghillie-words.ts` (`export const SPINNER: readonly string[]`, `export const DONE: readonly string[]`,
  the lists from the design, Hooting first)
- Create: `hooks/themes/ghillie-ii-board.ts` (name `ii-board`), `hooks/themes/ghillie-night-owl-plum.ts` (name `night-owl-plum`)
- Modify: `hooks/themes/index.ts` (two imports, two entries appended after upstream's sixteen)
- Modify: `hooks/custom.ts` (`MAX_WORDS` 12 → 200), `hooks/designer.ts` (both `maxItems: 12` → 200)
- Test: `tests/ghillie.test.tsx`

- [ ] **Step 1:** Tests: every word in both lists is 1 to 24 characters and unique; `SPINNER[0] === 'Hooting'`;
  `SPINNER.length >= 100`, `DONE.length >= 30`; `resolveSkin('ii-board', {})` and `('night-owl-plum', {})` exist with
  `palette.surface === '#1f1630'` and `zebra === '#180f27'`; `night-owl-plum` keeps Night Owl's `fg` and `user`;
  both skins' `spinner` is `SPINNER`; the design tool's schema allows 200 words.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; re-run the rename script (rule 7 moves 16 → 18).
- [ ] **Step 4:** `claude plugin test .` and `node scripts/ghillie/rename.mjs --check` → pass.
- [ ] **Step 5:** Commit `Ghillie Suit: ii-board and night-owl-plum, long word lists`.

### Task 4: plan-tax moves in and seeds the look

**Files:**
- Create: `plan-tax/**`, copied from `C:\Users\admin\.claude\dev-mods\097394b4-6ac9-45c7-9b75-0c692fd4ba21\plan-tax\`
  (without its `.claude-plugin/types/` laid by the engine)
- Modify: `plan-tax/hooks/register.tsx`, `plan-tax/hooks/register.test.tsx`, `plan-tax/README.md`, `plan-tax/DESIGN.md`

**Interfaces:**
- Produces: at `session.start`, when plan-tax's store has no `seeded` key: `$.command.run({ command: 'skin', args: 'ii-board' })`
  then `$.command.run({ command: 'skin', args: 'band off' })`, each failure swallowed; then `store.set('seeded', 1)`.
  `/plan-tax seed` clears the key and seeds again.

- [ ] **Step 1:** Tests: a fresh store runs both commands once, in that order, and a second `session.start` runs
  none; a rejecting `/skin` still sets `seeded` and draws the band; `/plan-tax seed` runs them again.
- [ ] **Step 2:** `claude plugin test plan-tax` → FAIL. **Step 3:** Implement. **Step 4:** → all pass (28 + new),
  `claude plugin validate plan-tax` passes.
- [ ] **Step 5:** Commit `plan-tax: ships with Ghillie Suit and seeds its look`.

### Task 5: Marketplace, docs, sync

**Files:**
- Create: `docs/ghillie/sync-log.md`, `scripts/ghillie/sync.ps1`
- Modify: `scripts/ghillie/marketplace.json` (name `ghillie-mods`; plugins `ghillie-suit` at `./` and `plan-tax` at `./plan-tax`)
- Modify: `README.md` (a "Ghillie Suit" section at the very top; the rest untouched)

- [ ] **Step 1:** `sync.ps1`: `git fetch upstream`; branch `sync/<date>` from `main`... merges `upstream/main`;
  for each conflicted file, if `rename.mjs` owns it, `git checkout --theirs` it; runs `rename.mjs`; runs both test
  suites; prints conflicted files that are not script-owned and appends a line to `docs/ghillie/sync-log.md`. It never pushes.
- [ ] **Step 2:** Dry run: on a throwaway branch, `sync.ps1` against the current `upstream/main` (already merged)
  reports "nothing to merge" and exits 0.
- [ ] **Step 3:** `claude plugin validate .` and `claude plugin validate plan-tax` pass; `rename.mjs --check` exits 0.
- [ ] **Step 4:** Commit `Ghillie Suit: marketplace, README, upstream sync script`.

### Task 6: Install on the PC and verify

- [ ] **Step 1:** `claude plugin marketplace add H:\git\ghillie-suit` (the working tree, until the PR merges), install
  `ghillie-suit@ghillie-mods` and `plan-tax@ghillie-mods`, uninstall `skins@hellosverre-mods`, and remove the
  dev-mods copy of plan-tax so two copies do not load.
- [ ] **Step 2:** `claude plugin list` shows both enabled and Skins gone. In a new session Mike checks: cards filled
  with plum, skin words beside the desktop spinner, the band, `/skin list` showing `ii-board` and `night-owl-plum`.
- [ ] **Step 3:** Push `ghillie-overlay`, open the PR against `MikeRompel/ghillie-suit`.

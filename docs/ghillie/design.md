# Ghillie Suit: our own Claude Code look, forked from Skins

Status: draft for Mike's approval. Written 2026-11-28. Moves into the repository (`docs/design.md`) once the
repository exists.

## Intent

Mike uses Claude Code all day, mostly in cloud sessions viewed from the desktop app on an ultrawide monitor. He
installed the Skins mod (hellosverre/claude-skins, MIT) and likes what it draws, but wants it to be his: his colour
scheme (the Project status board's), code blocks that stand off a black background, spinner words he chose and
enough of them that they do not repeat, his plan limits as bars, and all of it in cloud sessions too, where
plugins installed on the PC do not reach. A skin saved inside Skins cannot do the last three: Skins caps a skin at
12 words, draws limits as rings, and its saved skins live in a private store on one machine.

So: a fork of Skins under our own name, in our own repository, that is also a plugin marketplace. One line
installs it on the PC; one "Add marketplace" on claude.ai carries it into cloud sessions.

## Goals

- A plugin named `ghillie-suit` that replaces `skins` on Mike's machines and in his cloud sessions.
- Ships our skins as built-ins: `ii-board` (default) and the Night Owl variant Mike picks.
- A long spinner and done word list (about 120 and 40), so the same word rarely shows twice in a session.
- Plan limits as rounded bars with a shimmer, including any model-specific window, through the companion mod
  `plan-tax`, which ships from the same marketplace.
- Stays a tracking fork: each upstream Skins release merges in with little or no hand work.

## Non-goals

- New card types, new renderers, or changes to how Skins draws rows. Upstream's job; we take theirs.
- Publishing to the public plugin directory. A marketplace of our own is enough.
- Supporting Skins and Ghillie Suit installed together. Both would draw every row; Ghillie Suit replaces Skins.

## Anti-goals

- A fork that drifts: hand edits scattered through upstream files, so every merge is a fight. If merges become a
  regular fight anyway, Mike's stated fallback is to cut loose and develop on our own; the design keeps that a
  one-step decision (stop merging), not a rewrite.
- Anything that spends tokens or sends data anywhere new. Upstream's update check is repointed or removed, not
  left calling home to a repo that is no longer ours.

## Constraints

- Upstream moves fast (0.5.16 was its hundredth pull request) and is about 17,000 lines across 60 files.
- A plugin's session state is keyed by the plugin's own name: Skins declares 20-odd atoms as
  `{ plugin: 'skins', key }`, and its type contract declares state under `'skins'`. A renamed plugin must rename
  those, or its writes are refused. That is about 55 one-word changes in 8 files.
- Cloud sessions get plugins only from the claude.ai account (Add marketplace, GitHub URL) or a setup script;
  whether a synced mod draws its UI in the cloud is not promised by the docs and gets tested first (step 0).
- Mike's rules: repo under `H:\git\ghillie-suit`, feature work on branches with a pull request he merges, no AI
  attribution in commits or PRs, PowerShell 5.1 quirks.

## Approaches considered

1. **Our skin inside Skins.** One `design` call. Keeps the 12-word cap, the rings, and stays on one machine.
   Already done as a stopgap (`ii-board` is applied now).
2. **Tracking fork with the rename done by a script (chosen).** Upstream's files are never hand-edited for the
   rename. A small idempotent script applies it; our real changes live in new files plus a handful of one-line
   edits. A merge conflict in a renamed file is resolved mechanically: take upstream's file, run the script again.
3. **Cut loose.** Copy once and own it. Simplest today, frozen at 0.5.16. Kept as the fallback.

Mike picked 2 on 2026-11-28.

## Design

### Repository and branches

- Repository `ghillie-suit` (owner and visibility: Mike's call, see the end). Local clone at
  `H:\git\ghillie-suit`, remotes `origin` (ours) and `upstream` (hellosverre/claude-skins).
- `main` is upstream's `main` plus our overlay. Syncing is: fetch `upstream`, merge its `main` into a branch,
  run the rename script, run the tests, open a pull request. Mike merges.
- `scripts/ghillie/sync.ps1` does that sequence up to the push and prints what conflicted. A conflict in a file
  the rename script owns is resolved by taking upstream's side and re-running the script; any other conflict
  stops and is reported. A running tally of non-mechanical conflicts goes in `docs/sync-log.md`, which is the
  evidence for the cut-loose decision.

### The overlay, in three kinds

**Scripted (never edited by hand):** `scripts/ghillie/rename.mjs`, idempotent, covered by a test that runs it
twice on a fixture and on the real tree:

- plugin name `skins` → `ghillie-suit` in `.claude-plugin/plugin.json`, the atom declarations, the state contract
  key in `types/index.d.ts`, the prompt-section id, and `PLUGIN_ID` in `hooks/updates.ts`;
- the update check's URL → our repository's `plugin.json`; the "star on GitHub" notice removed;
- the version gets our suffix: upstream `0.5.16` becomes `0.5.16-ghillie.N`, N bumped by hand per our release.

Kept as upstream has them, on purpose: the command `/skin` (muscle memory, and Skins will be uninstalled), and the
`$.skins.markdown` noun other mods call. The builder confirms a plugin named `ghillie-suit` may add a noun named
`skins`; if the engine refuses, the script renames the noun to `ghillie` as well.

**New files (cannot conflict):** `hooks/themes/ii-board.ts`, `hooks/themes/night-owl-<variant>.ts`,
`hooks/ghillie-words.ts` (the two word lists, exported), `scripts/ghillie/*`, `docs/design.md`,
`docs/sync-log.md`, `plan-tax/` (the companion mod, moved in from this session's dev folder).

**One-line edits to upstream files (the only real conflict surface):**

- `hooks/themes/index.ts`: two imports and two entries, ours first so `ii-board` is what a fresh install shows.
- `hooks/command.ts`: `DEFAULT_PREFS.skin` to `ii-board`, and `band` to `false` (plan-tax draws the limits).
- `hooks/custom.ts` `MAX_WORDS` and `hooks/designer.ts` `maxItems` (both): 12 → 200.
- `.claude-plugin/marketplace.json`: ours outright (see below). On conflict, ours wins.
- `README.md`: a short section at the top naming the fork and its upstream; the rest is upstream's.

### Skins shipped

- `ii-board`: the Project status page's dark tokens. Surface `#1a2029`, zebra `#161b23`, text `#e6e9ef`, muted
  `#9aa4b5`, accent `#7aa2ff`, finished `#4ade80`, failed `#f87171`, interrupted `#fb923c`; tool kinds: read
  `#7aa2ff`, write `#fb923c`, run `#4ade80`, search `#b794f6`, web `#38bdf8`, MCP `#c4b5fd`, other `#94a3b8`.
  A light variant from the page's light tokens.
- `night-owl-<variant>`: Night Owl's own text and accents with the card surface Mike picks from the six shown
  (navy as shipped, neutral gray `#1e2227`, warm gray `#262329`, slate `#152238`, teal `#0f2a2a`, plum `#1f1630`).
- Both use the word lists in `hooks/ghillie-words.ts`.

### Words

Upstream picks a skin's word with `pick(skin.spinner, …)`; a longer array is all it needs. The lists, Hooting
first, three themes Mike asked for:

Spinner, coding and hacking: Hooting, Compiling, Rubber-ducking, Yak-shaving, Git-blaming, Refactoring, Grepping,
Bikeshedding, Segfaulting, Stack-overflowing, Monkey-patching, Hot-fixing, Force-pushing, Rebasing,
Cherry-picking, Linting, Transpiling, Minifying, Dockerizing, Sudo-ing, Pinging, Port-scanning, Brute-forcing,
Decrypting, Fuzzing, Jailbreaking, Rooting, Hacking the mainframe, Reticulating splines, Dereferencing,
Garbage-collecting, Unit-testing, Mocking, Shipping it, Reverting, Bisecting, Regexing, Off-by-one-ing,
Invalidating caches, Naming things, Turning it off and on, Reading the docs, Blaming DNS, Printf-debugging,
Works-on-my-machining.

Spinner, business irony: Synergizing, Circling back, Touching base, Leveraging, Pivoting, Ideating, Aligning
stakeholders, Moving the needle, Boiling the ocean, Picking low-hanging fruit, Taking it offline, Double-clicking
on that, Right-sizing, Thought-leading, Disrupting, Operationalizing, Blue-sky thinking, Running it up the
flagpole, Per-my-last-emailing, Onboarding, Value-adding, Deep-diving, Parking-lotting, Checking bandwidth,
Scheduling a sync, Socializing the deck.

Spinner, D&D and gaming: Rolling initiative, Casting Fireball, Rolling for perception, Checking for traps,
Grinding XP, Respawning, Speedrunning, Looting, Long-resting, Short-resting, Saving vs. death, Counterspelling,
Rules-lawyering, Metagaming, Min-maxing, Murder-hoboing, Splitting the party, Consulting the DM, Fudging the
dice, Wild-shaping, Sneak-attacking, Bardic-inspiring, Raging, Smiting, Detecting magic, Identifying loot,
Attuning, Leveling up, Save-scumming, Button-mashing, Rage-quitting, Farming gold, Kiting mobs, Pulling aggro,
Tanking, Buffing, Nerfing, Fast-traveling, Side-questing, Fetch-questing, Praising the sun, Rolling a d20,
Doing a barrel roll, Entering the Konami code, Pressing F, Blowing on the cartridge, Gitting gud.

Done: Hooted, Spotted, Shipped, Merged, Deployed, Compiled, Patched, Rebased, Pwned, It compiles, Synergized,
Circled back, Aligned, Pivoted, Needle moved, Taken offline, Critted, Nat 20, Looted, Leveled up, Quest complete,
Boss down, Respawned, Rested, Smote, Counterspelled, Achievement unlocked, GG, Flawless victory, Saved the game,
Party unsplit, Trap disarmed, Loot identified, Speedrun done, Fanfare.

Every word is at most 24 characters (upstream's `MAX_WORD`). Mike edits the file to taste; it is a plain list.

### Limits as bars: plan-tax

Already built this session and working locally (21 tests): after each turn it reads the engine's plan windows,
draws one rounded, outlined bar per window with a shimmer on the filled part, stacks what a cold cache send would
add in a second colour, and states that share in basis points, calibrated from this account's own usage. Every
window the engine reports gets a bar, so a model-specific weekly window appears as `7d fable` when the engine
sends one. For Ghillie Suit it gains a context bar (the engine's context percent) so the band replaces Skins'
rings outright, and its three bar colours become options with the `ii-board` colours as defaults. It moves into
the repository as `plan-tax/` and is listed in the same marketplace. It depends on Cache Tax only for the "cold
now" word; without Cache Tax it still draws.

### Marketplace

`.claude-plugin/marketplace.json`, name `ghillie-mods`, two plugins: `ghillie-suit` (source `./`) and `plan-tax`
(source `./plan-tax`). Local install: `claude plugin marketplace add <owner>/ghillie-suit`, then install both,
and uninstall `skins@hellosverre-mods`. Cloud: claude.ai/customize/plugins, Add, Add marketplace, the same
repository, add both plugins, start a new cloud session.

## Build order

0. **Cloud spike before anything else:** Mike adds upstream Skins itself on claude.ai (Add marketplace,
   `hellosverre/claude-skins`) and starts a new cloud session. If Skins' rows and cards draw there, the cloud goal
   is reachable and the rest proceeds. If nothing draws, the cloud goal is dropped from this design and Mike
   decides whether a PC-only fork is still worth it.
1. Repository, remotes, design doc in place.
2. Rename script with its tests; the renamed tree passes upstream's own test suite (`claude plugin test`).
3. Our skins, the word lists, the caps, the defaults.
4. plan-tax moved in, context bar and colour options added.
5. Marketplace file, README section, sync script and sync log.
6. Install on the PC in place of Skins; verify; then Mike adds the marketplace on claude.ai.

## Verification

- `claude plugin validate` and `claude plugin test` pass for both plugins; upstream's suite stays green after the
  rename.
- Running the rename script twice changes nothing the second time.
- A dry-run sync against upstream's current `main` merges clean or with only script-owned conflicts.
- On the PC: `/skin list` shows `ii-board` and the Night Owl variant; a fresh install starts on `ii-board`; over
  twenty turns the spinner shows at least fifteen different words; the plan bars draw above the prompt and the
  rings do not.
- In a new cloud session after adding the marketplace: the same rows, cards and bars draw.

## Left to the builder

- The exact set of literals the rename script rewrites, found by reading the tree, and the fixture for its test.
- Whether the `$.skins` noun can stay under the new plugin name.
- How plan-tax learns the context percent and where the context bar sits in its row.
- The light variant's exact tokens for `ii-board`.

## Builder check, 2026-11-28: what it changed

A fresh reviewer read this design against upstream 0.5.16. Verified in the source afterwards.

**Found: three wants do not reach the desktop app through a palette and a word list.**

- Desktop cards have no fill (`svg-kit.ts`: "Cards have no background of their own ... the page shows through";
  the shell is `fill="none"`). The `surface` slot only paints terminal table and shell headers. So a card surface
  colour, `ii-board`'s or any Night Owl variant's, changes nothing on the desktop as upstream draws it. The
  six-variant Night Owl page sent on 2026-11-28 could not show a difference for this reason.
- On non-terminal surfaces the spinner keeps the app's own text; skin words show in the terminal only.
- Done words draw in the turn footer, which the engine raises on the terminal only. No mod can put them on the
  desktop. On the terminal the word is picked by hashing the engine's own word, so a long done list shows no more
  variety than the engine has words; list order has no effect.

**My calls (builder-level):**

- Upstream's defaults and its `SKINS` length stay as they are, because its tests pin them (`SKINS.length` 16,
  current skin `noir`, band on). Ours arrive through a new file, `hooks/ghillie-defaults.ts`, that seeds the prefs
  when the store is empty, and our skins are appended after upstream's sixteen with the pinned count patched by
  the script. This replaces the `DEFAULT_PREFS` and "ours first" edits above.
- Step 0 also checks whether a plugin's store survives between cloud sessions: change a setting in one cloud
  session and see what the next one starts with. If it does not survive, the seeded defaults are Mike's cloud
  settings for good and plan-tax ships plain bars there (no account-derived rate in a public repository).

**Mike's call (it bends the non-goal "no changes to how Skins draws"):** to get the look on the desktop, the fork
needs a few real patches to upstream drawing code. Each is kept as small as it can be:

- card fill: one value in `svg-kit.ts`'s card shell, `fill="none"` → the skin's `surface`;
- desktop spinner word: one expression in `register.tsx`, so when a step has no description the skin's word shows
  instead of the app's generic one (a step's own description, such as "Creating notes.md", stays);
- bars in the band: a new file `hooks/ghillie-usage.ts` drawing bars where upstream draws rings, swapped in by one
  import, so the band keeps its Compact button, reset countdowns and 80% / 95% warning colours. plan-tax then
  stops drawing its own bars when Ghillie Suit is present and contributes the cold-send share and its text line.

These three are the fork's real conflict surface. Without them Ghillie Suit is, on the desktop, Skins with a
different accent palette.

## Decided 2026-11-28

- **Repository:** public.
- **Card background:** plum, `#1f1630` (zebra `#180f27`), for code and the other cards. It becomes the surface of
  the shipped skins: `ii-board` on plum, and Night Owl on plum as `night-owl-plum`.
- **The band (plan-tax), as built and tested this day:** row one is a "Current context" bar (amber from 80 %, red
  from 90 %), then "5-hour usage" and "7-day usage" bars, each with the cold-send share in basis points and a
  "full in 1h20m" / "lasts to reset" estimate from the window's own average rate; Recap, Colour and Hide sit in the
  top right. Row two is the prompt cache: hit rate, a countdown to cold, what a cold send re-writes, and Compact.
  Bar colours rotate orchid `#da70d6`, purple `#a855f7`, blue `#7aa2ff`. A per-model weekly bar is not possible:
  the engine reports only the 5-hour and 7-day windows to mods.

## Colour rules (Mike, 2026-11-28)

These bind every colour either mod draws, and every skin we ship.

- **Status colours are reserved.** Red, red-orange, orange, yellow-orange, yellow, yellow-green and green mean a
  status and nothing else: **green** success, **yellow** a warning (it went on, with an error or caution),
  **orange** needs input (it stopped for information, not on an error), **red** an error. **Pink** may mark a
  partial failure. A failed run is red wherever it is drawn.
- **Everything else is cool.** Charts, bars, indicators and tool-kind accents use blue-green, blue, blue-violet and
  violet and their tints, plus hot pink. Not red-violet itself.
- **Tints carry amounts.** A second quantity on the same mark, such as what a cold send adds to a usage bar, is a
  lighter tint of that mark's own colour, never a status colour.
- **Upstream's drawing follows the rule under our skins (Mike, 2026-11-28).** Upstream colours four things that
  are not statuses with a status colour: a number in a code card (warn), the path of a file the turn edited (warn)
  or created (ok), in rows and in prose, and a decision node in a Mermaid chart (warn). A palette may now name
  `number`, `created`, `edited` and `decision`; our two skins do, in cool hues, and a skin that names none is
  drawn exactly as upstream draws it. Six patches in `scripts/ghillie/patches.mjs`, and one to upstream's test
  that pins the palette's keys.
- **Code cards (Mike, 2026-11-28).** Under our skins a number is hot pink (the violet first chosen blended into
  plum), and a palette may name `keyword`, which ours do in a lighter, brighter blue than the accent. The Copy
  control on a card is an icon (`⧉`), still named Copy; "Copy as text" and "copy reply" keep their words.

Applied so far:

- plan-tax bars rotate orchid `#da70d6`, purple `#a855f7`, blue `#7aa2ff`, blue-green `#66b8b0`, periwinkle
  `#8892cd`, hot pink `#e876a0`; the cold segment is the bar colour tinted halfway to white; the context bar turns
  yellow `#facc15` at 80 % and red `#f87171` at 90 %; the sparkline is orchid.
- `ii-board`: accent and Read blue `#7aa2ff`, Edit and Write periwinkle `#8892cd`, shell hot pink `#e876a0`,
  search violet tint `#b794f6`, web blue-green `#66b8b0`, MCP lavender `#c4b5fd`, other slate `#94a3b8`; finished
  green `#4ade80`, interrupted yellow `#facc15`, failed red `#f87171`; cards on plum.
- `night-owl-plum`: Night Owl's text with its tool kinds moved onto its own cool hues (teal `#7fdbca`, blue
  `#82aaff`, purple `#c792ea`, pink `#ff8bc0`); finished `#addb67`, interrupted yellow `#ecc48d`, failed `#ef5350`.
- Skins has three status slots (finished, interrupted, failed). "Needs input" (orange) and "partly failed" (pink)
  have no slot in its rows yet; adding them is a drawing change of its own, noted and not built.

The band, as built: row one "Context", "Usage (5h)", "Usage (7d)" with "full in 1h20m" only when a window would
fill before it resets (nothing otherwise), Recap, Colour, Hide in the top right; row two the prompt cache and
Compact; row three "Last 5h", a sparkline of this session's spend in twenty 15-minute slots.

## Mike's calls before building

0. **The desktop patches above:** yes to all three, some, or none.
1. **Owner and visibility.** A true GitHub fork of a public repository is public. Public under `MikeRompel` is
   the simplest for claude.ai and cloud sessions and nothing in it is secret. Private is possible as a plain
   repository with an `upstream` remote, and then needs the Claude GitHub App granted on it.
2. **Night Owl surface.** Which of the six card backgrounds.
3. **Step 0.** Whether Skins draws in a cloud session once added on claude.ai.

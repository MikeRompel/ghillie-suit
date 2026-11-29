# plan-tax

A Claude Code mod for subscriptions: your context and plan limits as bars above the prompt, with what a cold prompt
cache would cost you shown in plan terms, not dollars. The companion to Ghillie Suit; it works without it too.
It reads figures the engine already has and spends no tokens by itself.

## What it draws

A row of buttons above the prompt, and three lines beneath it:

```
                                  [Recap] [Compact] [Colour] [Hide]
Context ▕████████            ▏ 42%   Usage (5h) ▕████████████▓▓      ▏ 60% +400 bp · full in 1h20m   Usage (7d) ▕██████ ▏ 31%
cache hit 97% · cold in 42m · a send re-writes ≈ 180k tok (≈ 9 warm turns)
Last 5h ▁▂▂▃▅▇█▆▃▂▁▁▂▄▆▅▃▂▁▁
```

- **The buttons,** centred on a row of their own at any width, so they never squeeze the bars. `Recap` asks Claude
  for a short recap of the session (this starts a turn). `Compact` runs `/compact`; it is not shown while a turn
  runs. `Colour` cycles the bar colour: orchid, purple, blue, blue-green, periwinkle, hot pink. `Hide` hides the
  band for the session and says so in a toast; `/plan-tax show` brings it back, and a new session starts with it
  shown.
  - **With Replay Theater.** Where the Replay Theater mod is installed and loads beneath plan-tax, the buttons leave
    their own row and sit at the far end of Replay Theater's row, beside its hint, so the band is one line shorter;
    that row is placed directly above the bars. While there is nothing to replay the buttons hold that row alone,
    centred. In a window too narrow for both, the buttons wrap beneath the hint. A mod draws beside another mod's
    row only from above it in the load order, and plan-tax must stay beneath Cache Tax to re-word its warnings, so
    list Replay Theater in user settings (`~/.claude/settings.json`) to pin it beneath every installed mod:

    ```json
    { "appendPlugins": ["replay-theater@claude-code-playground-mods"] }
    ```

    Without that line nothing changes: the buttons keep their own row.
- **The bars.** `Context`, then one bar per plan window the engine reports: `Usage (5h)` and `Usage (7d)`. On the
  desktop each is a rounded, outlined bar with a band of light moving across the filled part. In a narrow window
  the bars wrap onto a second line.
  - The lighter segment on a usage bar (`▓▓` above; a tint of the bar's colour) is what a send into a cold prompt
    cache would add, with its share in basis points (`+400 bp` is 4 % of that window). The rate behind it is
    measured on your account: after each turn the mod compares how far the window moved with what the turn cost
    at list price. Until eight turns have contributed it shows no share and the prompt-cache line says
    `calibrating n/8`.
  - `full in 1h20m` appears only when the window would fill before it resets, at the rate it has been used so far,
    and not in a window's first twentieth, where one turn would extrapolate to an alarm.
  - The context bar turns yellow at 80 % and red at 90 %.
- **The prompt cache.** Its hit rate this session, the time until it goes cold (an hour after the last turn, or
  `kept warm 2h10m` while Cache Tax's keepwarm runs), and what a cold send would re-write in tokens and in this
  session's ordinary turns.
- **The sparkline.** Spend in twenty 15-minute slots across the last five hours, from the turns of the
  sessions on this computer (they share one store). Sessions elsewhere, cloud sessions included, are not in it.

The band is hidden where the engine reports no plan windows (not a subscription, or before the first reading).
Everything is an estimate from the engine's own figures, never a bill.

## What the figures can and cannot know

- **The plan windows are your whole account's; the dollars are this session's.** With one session working, the
  measured rate is yours. With several working at once, each sees the others' use move the window during its own
  turns, so the rate and every "+bp" figure read high, roughly by the number of busy sessions. A turn that moves a
  window a whole percent beyond what its own spend explains is left out, which removes the worst of it, not all.
  `/plan-tax reset` after a crowded day starts the measurement over.
- **A new conversation starts its own figures.** After `/clear`, `/resume` or `/branch` the hit rate, the cache
  countdown and the warm-turn figure start over; the measured rate is kept.
- **The price a cold send is worked out at is the main conversation's model.** A subagent's model does not change it.

## Colours

Red, orange, yellow and green are kept for statuses: red an error, orange needs input, yellow a warning, green
success. So the bars are cool hues or pinks, and a second amount on a bar is a lighter tint of the bar's own colour.

## Cache Tax's warnings, in plan units

Cache Tax prices a cold send in dollars at list price: its question before a cold send, and the lines it writes
after one. On a subscription nothing is billed, so where the session has plan windows this mod shows each of those
dollar figures as its share of them instead: `$3.60` reads `290 bp of 5h · 40 bp of 7d`, and the button reads
`Send anyway (290 bp of 5h)`.

- The first figure in a text names every measured window; the ones after it name the first, so a sentence with
  five figures stays readable.
- Until a window has a measured rate (eight turns) the dollars stay, marked "list price, not a bill".
- Where the session has no plan windows (an API key) the dollars are the bill, and stay.
- The dollar floor of `/cache-tax guard refuse 5` is a setting typed in dollars, and stays in dollars.
- Cache Tax gets its answer back in its own words, so its guard works as before. `/cache-tax guard test` asks
  the question on your next message without the cache being cold: the safe way to see it.
- Not covered: the one line Cache Tax prints after "Keep the cache cold" (`nothing paid ($3.60 saved)`) is its
  answer to the prompt, which no mod beneath it sees.

## Commands

- `/plan-tax` prints the full state: each window's reading and measured rate, the context, the model's one-hour
  cache-write price, the cache hit rate, the session's cost estimate.
- `/plan-tax hide`, `/plan-tax show`.
- `/plan-tax color orchid | purple | blue | blue-green | periwinkle | hot-pink`.
- `/plan-tax gap none | xs | sm | md | lg` sets the space between the band's rows (`xs` to start with), and
  `/plan-tax text caption | footnote | body | heading` its text size (`heading` to start with). Both change the
  band at once and are remembered. They are steps the app maps to its own measures; the terminal has one text
  size and whole lines, and ignores both.
- `/plan-tax reset` clears the measured rates.
- `/plan-tax seed` applies Ghillie Suit's look again (below).

## With Ghillie Suit

On a fresh store the mod runs `/skin ii-board` and `/skin band off` once, shortly after the session starts: our
skin, and Skins' own ring band off because this mod draws the band. After that it leaves your choices alone. Where
there is no `/skin` command it does nothing and tries again next session.

## With Cache Tax

Optional. When Cache Tax is installed the cache countdown follows its keepwarm window and its cold flag; without it
the countdown is the plain hour since the last turn.

## What it cannot show

The engine reports only the 5-hour and 7-day windows to mods, so a per-model weekly limit has no bar. A model's own
window would get one automatically if the engine ever reported it (`Usage (7d fable)`).

## Install

From the Ghillie Suit marketplace:

    claude plugin marketplace add MikeRompel/ghillie-suit
    claude plugin install plan-tax@ghillie-mods

## Tests

    claude plugin test .mods/plan-tax
    claude plugin validate .mods/plan-tax

## Prices

The one-hour cache-write rows in `hooks/plan.ts` are copied from Cache Tax (MIT, karanb192/cache-tax) so both mods
compute the same dollars. A model version the table does not list gets its token count and no share.

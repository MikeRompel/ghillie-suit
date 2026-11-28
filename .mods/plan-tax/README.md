# plan-tax

A Claude Code mod for subscriptions: your context and plan limits as bars above the prompt, with what a cold prompt
cache would cost you shown in plan terms, not dollars. The companion to Ghillie Suit; it works without it too.
It reads figures the engine already has and spends no tokens by itself.

## What it draws

Three rows above the prompt:

```
Context ▕████████            ▏ 42%   Usage (5h) ▕████████████░░      ▏ 60% +400 bp · full in 1h20m   Usage (7d) ▕██████ ▏ 31%   [Recap] [Colour] [Hide]
cache hit 97% · cold in 42m · a send re-writes ≈ 180k tok (≈ 9 warm turns)                                                              [Compact]
Last 5h ▁▂▂▃▅▇█▆▃▂▁▁▂▄▆▅▃▂▁▁
```

- **Row one, the bars.** `Context`, then one bar per plan window the engine reports: `Usage (5h)` and `Usage (7d)`.
  On the desktop each is a rounded, outlined bar with a band of light moving across the filled part.
  - The lighter segment on a usage bar is what a send into a cold prompt cache would add, with its share in basis
    points (`+400 bp` is 4 % of that window). The rate behind it is measured on your account: after each turn the
    mod compares how far the window moved with what the turn cost at list price. Until eight turns have
    contributed it shows no share and row two says `calibrating n/8`.
  - `full in 1h20m` appears only when the window would fill before it resets, at the rate it has been used so far.
  - The context bar turns yellow at 80 % and red at 90 %.
  - `Recap` asks Claude for a short recap of the session (this starts a turn). `Colour` cycles the bar colour:
    orchid, purple, blue, blue-green, periwinkle, hot pink. `Hide` hides the band for the session.
- **Row two, the prompt cache.** Its hit rate this session, the time until it goes cold (an hour after the last
  turn, or `kept warm 2h10m` while Cache Tax's keepwarm runs), what a cold send would re-write in tokens and in this
  session's ordinary turns, and `Compact`, which runs `/compact`.
- **Row three, the sparkline.** This session's spend in twenty 15-minute slots across the last five hours. It only
  knows this session's turns.

The band is hidden where the engine reports no plan windows (not a subscription, or before the first reading).
Everything is an estimate from the engine's own figures, never a bill.

## Colours

Red, orange, yellow and green are kept for statuses: red an error, orange needs input, yellow a warning, green
success. So the bars are cool hues or pinks, and a second amount on a bar is a lighter tint of the bar's own colour.

## Commands

- `/plan-tax` prints the full state: each window's reading and measured rate, the context, the model's one-hour
  cache-write price, the cache hit rate, the session's cost estimate.
- `/plan-tax hide`, `/plan-tax show`.
- `/plan-tax color orchid | purple | blue | blue-green | periwinkle | hot-pink`.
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

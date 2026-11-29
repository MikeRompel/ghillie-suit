# plan-tax: design

The design for plan-tax is part of Ghillie Suit's: `../../docs/ghillie/design.md`, sections "Colour rules" and
"Decided 2026-11-28", and the plan beside it. In short:

- **Why:** on a subscription, dollars are a yardstick and not the bill. What is spent is a share of the 5-hour and
  7-day plan windows, so that is the unit shown.
- **How the share is found:** how a cache write weighs against the plan windows is not documented, so the rate is
  measured. After each turn: the change in each window's percent over the change in the engine's own list-price
  cost estimate. Kept per window in the mod's store as `{ dp, dusd, turns }`; trusted from eight turns.
- **What it must not do:** spend tokens by itself, call anything outside the engine, or present an estimate as a bill.
- **Where the logic lives:** `hooks/plan.ts` is pure and tested by `hooks/plan.test.ts`; `hooks/register.tsx` reads
  the engine, keeps the store and draws, tested by `hooks/register.test.tsx` on terminal and desktop.

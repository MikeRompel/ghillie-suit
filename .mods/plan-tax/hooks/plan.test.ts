import { expect, test } from 'claude-code/testing'

import {
  BAR_PRESETS,
  addSample,
  barCells,
  barSvg,
  cacheNote,
  cacheRow,
  coldUsd,
  contextTone,
  fmtDuration,
  figureOf,
  formatBp,
  fullNote,
  hitRate,
  inPlanUnits,
  isCacheTaxLine,
  label,
  median,
  nextPreset,
  planShare,
  rateOf,
  rowText,
  sparkSlots,
  sparkSvg,
  sparkText,
  tint,
  writePerMTok,
  type Calibration,
  rowAbove,
  rowBeneath,
} from './plan'

const fresh = (): Calibration => ({ dp: 0, dusd: 0, turns: 0 })
const lim = (kind: string, percentUsed: number, cal: Calibration) => ({ kind, percentUsed, cal })
const MIN = 60000
const HOUR = 60 * MIN

test('addSample: a positive percent step over spent dollars counts', async () => {
  expect(addSample(fresh(), { dp: 0.3, dusd: 0.12 })).toEqual({ dp: 0.3, dusd: 0.12, turns: 1 })
})

test('addSample: a percent drop is a window reset and is skipped; so is a free turn', async () => {
  expect(addSample({ dp: 1, dusd: 0.5, turns: 3 }, { dp: -40, dusd: 0.1 })).toEqual({ dp: 1, dusd: 0.5, turns: 3 })
  expect(addSample(fresh(), { dp: 0.1, dusd: 0 }).turns).toBe(0)
})

test('rateOf: percent per dollar, null until eight turns', async () => {
  expect(rateOf({ dp: 2, dusd: 1, turns: 7 })).toBe(null)
  expect(rateOf({ dp: 2, dusd: 1, turns: 8 })).toBe(2)
})

test('writePerMTok and coldUsd: known families, unknown is null, never a borrowed row', async () => {
  expect(writePerMTok('claude-fable-5-1')).toBe(20)
  expect(writePerMTok('claude-sonnet-5')).toBe(4)
  expect(writePerMTok('claude-future-9')).toBe(null)
  expect(coldUsd(200000, 'claude-fable-5-1')).toBe(4)
  expect(coldUsd(200000, 'claude-future-9')).toBe(null)
})

test('formatBp: tens of basis points, a floor below ten', async () => {
  expect(formatBp(0.3512)).toBe('40 bp')
  expect(formatBp(0.004)).toBe('< 10 bp')
  expect(formatBp(1.5)).toBe('150 bp')
})

test('median: odd, even, empty', async () => {
  expect(median([3, 1, 2])).toBe(2)
  expect(median([1, 2, 3, 4])).toBe(2.5)
  expect(median([])).toBe(null)
})

test('barCells: used, the cold write on top, the rest free; never past the width', async () => {
  expect(barCells(23.4, 14.4, 20)).toEqual({ used: 5, cold: 3, free: 12 })
  expect(barCells(23.4, null, 20)).toEqual({ used: 5, cold: 0, free: 15 })
  expect(barCells(95, 30, 20)).toEqual({ used: 19, cold: 1, free: 0 })
  expect(barCells(0.4, null, 20)).toEqual({ used: 1, cold: 0, free: 19 })
  expect(barCells(0, null, 20)).toEqual({ used: 0, cold: 0, free: 20 })
})

test('barSvg: rounded outline, solid fill, cold segment on top, shimmer, no texture', async () => {
  const svg = barSvg(25, 10)
  expect(svg).toContain('width="120" height="14"')
  expect(svg).toContain('rx="5.5" fill="none" stroke=')
  expect(svg).toContain('class="used" x="0" y="0" width="30"')
  expect(svg).toContain('class="cold" x="30" y="0" width="12"')
  expect(svg).toContain('@keyframes shimmer')
  expect(svg).toContain('prefers-reduced-motion')
  expect(svg).not.toContain('pattern')
})

test('barSvg: nothing used has no shimmer; a cold write past the end is clipped', async () => {
  const empty = barSvg(0, null)
  expect(empty).toContain('class="used" x="0" y="0" width="0"')
  expect(empty).not.toContain('class="shine"')
  expect(barSvg(95, 30)).toContain('class="cold" x="114" y="0" width="6"')
})

test('bar colours: orchid by default, presets cycle and wrap', async () => {
  expect(barSvg(25, null)).toContain('#da70d6')
  expect(Object.keys(BAR_PRESETS)).toEqual(['orchid', 'purple', 'blue', 'blue-green', 'periwinkle', 'hot-pink'])
  expect(barSvg(25, null, BAR_PRESETS.purple)).toContain('#a855f7')
  expect(BAR_PRESETS['blue-green'].used).toBe('#66b8b0')
  expect(BAR_PRESETS.periwinkle.used).toBe('#8892cd')
  expect(BAR_PRESETS['hot-pink'].used).toBe('#e876a0')
  expect(nextPreset('orchid')).toBe('purple')
  expect(nextPreset('hot-pink')).toBe('orchid')
  expect(nextPreset('nonsense')).toBe('orchid')
  // Orange, yellow, green and red are status colours, so the cold segment is a tint of the bar's own colour.
  expect(tint('#000000', 0.5)).toBe('#808080')
  for (const preset of Object.values(BAR_PRESETS)) expect(preset.cold).toBe(tint(preset.used, 0.5))
})

test('label: full words, and a model window reads as its window and the model', async () => {
  expect(label('five_hour')).toBe('Usage (5h)')
  expect(label('seven_day')).toBe('Usage (7d)')
  expect(label('seven_day_fable')).toBe('Usage (7d fable)')
  expect(label('spend_limit')).toBe('spend_limit')
})

test('rowText: what a send re-writes, in tokens and warm turns', async () => {
  const text = rowText({ tokens: 180000, model: 'claude-fable-5-1', limits: [lim('five_hour', 23.4, { dp: 8, dusd: 1, turns: 10 }), lim('seven_day', 11.2, { dp: 1.6, dusd: 1, turns: 10 })], warmMedianBp: 3.2 })
  expect(text).toBe('a send re-writes ≈ 180k tok (≈ 900 warm turns)')
})

test('rowText: calibrating shows the count; unknown model says so; no model yet shows the count', async () => {
  expect(rowText({ tokens: 50000, model: 'claude-fable-5-1', limits: [lim('five_hour', 5, { dp: 0.2, dusd: 0.1, turns: 3 })], warmMedianBp: null })).toBe('a send re-writes ≈ 50k tok · calibrating 3/8')
  expect(rowText({ tokens: 50000, model: 'claude-future-9', limits: [lim('five_hour', 5, { dp: 8, dusd: 1, turns: 10 })], warmMedianBp: null })).toBe('a send re-writes ≈ 50k tok · no price row for claude-future-9')
  expect(rowText({ tokens: 50000, model: null, limits: [lim('five_hour', 5, fresh())], warmMedianBp: null })).toBe('a send re-writes ≈ 50k tok · calibrating 0/8')
})

test('fmtDuration: minutes, hours, days', async () => {
  expect(fmtDuration(20000)).toBe('<1m')
  expect(fmtDuration(42 * MIN)).toBe('42m')
  expect(fmtDuration(80 * MIN)).toBe('1h20m')
  expect(fmtDuration(2 * HOUR)).toBe('2h')
  expect(fmtDuration(27 * HOUR)).toBe('1d3h')
})

test('fullNote: time until 100% at the window\'s own average rate; nothing when the reset comes first', async () => {
  const now = 1_000_000_000_000
  // A 5-hour window that resets in 3 h is 2 h old. 60 % in 2 h is 30 %/h, so the last 40 % takes 1 h 20 m.
  expect(fullNote('five_hour', 60, now + 3 * HOUR, now)).toBe('full in 1h20m')
  // 20 % in 2 h would need 8 more hours; the reset comes first.
  expect(fullNote('five_hour', 20, now + 3 * HOUR, now)).toBe('')
  expect(fullNote('five_hour', 0, now + 3 * HOUR, now)).toBe('')
  expect(fullNote('five_hour', 100, now + 3 * HOUR, now)).toBe('full')
  // A 7-day window, a model's own included: 6 days old, 90 % used, one day left; 10 % more takes 16 h.
  expect(fullNote('seven_day_fable', 90, now + 24 * HOUR, now)).toBe('full in 16h')
  // No reset time, or a window of unknown length: nothing to say.
  expect(fullNote('five_hour', 50, undefined, now)).toBe('')
  expect(fullNote('spend_limit', 50, now + HOUR, now)).toBe('')
})

test('contextTone: yellow (a warning) from 80 %, red from 90 %', async () => {
  expect(contextTone(79.9)).toBe(null)
  expect(contextTone(80)).toBe('yellow')
  expect(contextTone(89)).toBe('yellow')
  expect(contextTone(90)).toBe('red')
})

test('hitRate: the share of prompt tokens read from cache', async () => {
  expect(hitRate(970, 1000)).toBe(97)
  expect(hitRate(0, 0)).toBe(null)
})

test('cacheNote: kept warm, cold now, or the minutes until the hour is up', async () => {
  const now = 1_000_000_000_000
  expect(cacheNote({ cold: null, keepWarmLeftMs: 130 * MIN, lastTurnAt: now, now })).toBe('kept warm 2h10m')
  expect(cacheNote({ cold: true, keepWarmLeftMs: 0, lastTurnAt: now - 5 * MIN, now })).toBe('cold now')
  expect(cacheNote({ cold: null, keepWarmLeftMs: 0, lastTurnAt: now - 18 * MIN, now })).toBe('cold in 42m')
  expect(cacheNote({ cold: null, keepWarmLeftMs: 0, lastTurnAt: now - 61 * MIN, now })).toBe('cold now')
  expect(cacheNote({ cold: null, keepWarmLeftMs: 0, lastTurnAt: null, now })).toBe('')
})

test('cacheRow: hit rate, the countdown, then what a send re-writes', async () => {
  expect(cacheRow(97, 'cold in 42m', 'a send re-writes ≈ 180k tok')).toBe('cache hit 97% · cold in 42m · a send re-writes ≈ 180k tok')
  expect(cacheRow(null, '', 'a send re-writes ≈ 50k tok · calibrating 0/8')).toBe('a send re-writes ≈ 50k tok · calibrating 0/8')
})

test('sparkSlots: the last twenty 15-minute slots, oldest first, gaps as zero', async () => {
  const SLOT = 15 * MIN
  const now = 1000 * SLOT + 5 * MIN
  const values = sparkSlots({ '1000': 0.3, '998': 0.1, '981': 0.5, '980': 9 }, now)
  expect(values.length).toBe(20)
  expect(values[19]).toBe(0.3)
  expect(values[17]).toBe(0.1)
  expect(values[0]).toBe(0.5)
  expect(values.filter(v => v > 0).length).toBe(3)
})

test('sparkText: one block per slot, scaled to the tallest; an empty window is flat', async () => {
  expect(sparkText([0, 1, 2, 4, 8])).toBe('▁▂▃▅█')
  expect(sparkText([0, 0, 0])).toBe('▁▁▁')
})

test('sparkSvg: one rounded bar per slot in the given colour, the tallest full height', async () => {
  const svg = sparkSvg([0, 1, 4], '#da70d6')
  expect(svg).toContain('width="24" height="16"')
  expect((svg.match(/<rect /g) ?? []).length).toBe(3)
  expect(svg).toContain('height="16" rx="1.5" fill="#da70d6"')
  expect(svg).toContain('fill-opacity="0.35"')
})

test('addSample: once calibrated, a turn that cannot be this session\'s own is left out', async () => {
  // Calibrated at 4 % per dollar over ten turns of $0.05.
  const cal: Calibration = { dp: 2, dusd: 0.5, turns: 10 }
  // Another session (or an in-process resume) moved the window a whole 3 % during a 5-cent turn: 15 times the rate.
  expect(addSample(cal, { dp: 3, dusd: 0.05 })).toEqual(cal)
  // A resumed session's restored cost arrives as one turn of $40: 800 times an ordinary turn.
  expect(addSample(cal, { dp: 0.2, dusd: 40 })).toEqual(cal)
  // Ordinary turns still count, a coarse one-tenth step on a tiny turn included.
  expect(addSample(cal, { dp: 0.2, dusd: 0.05 }).turns).toBe(11)
  expect(addSample(cal, { dp: 0.1, dusd: 0.004 }).turns).toBe(11)
  // Before calibration there is no rate to judge by, so everything counts.
  expect(addSample({ dp: 0.2, dusd: 0.05, turns: 1 }, { dp: 3, dusd: 0.05 }).turns).toBe(2)
})

test('fullNote: says nothing in a window\'s first twentieth, where one turn would extrapolate to an alarm', async () => {
  const now = 1_000_000_000_000
  // A 5-hour window one minute old, 1 % used: "full in 1h39m" would be noise.
  expect(fullNote('five_hour', 1, now + 5 * HOUR - MIN, now)).toBe('')
  // Fifteen minutes in (a twentieth of the window) it speaks: 10 % in 15 minutes fills in 2h15m, before the reset.
  expect(fullNote('five_hour', 10, now + 5 * HOUR - 15 * MIN, now)).toBe('full in 2h15m')
})

// 8 % of the 5-hour window per dollar, 1 % of the week.
const RATES = [
  { kind: 'five_hour', rate: 8 },
  { kind: 'seven_day', rate: 1 },
]

test('planShare: a list-price figure as its share of each measured window', async () => {
  expect(planShare(3.6, RATES)).toBe('2880 bp of 5h · 360 bp of 7d')
  // A button has room for one window: the first measured one.
  expect(planShare(3.6, RATES, true)).toBe('2880 bp of 5h')
  expect(planShare(0.005, RATES)).toBe('< 10 bp of 5h · < 10 bp of 7d')
  // A window still calibrating is left out; with none measured there is nothing to say.
  expect(planShare(3.6, [{ kind: 'five_hour', rate: null }, { kind: 'seven_day', rate: 1 }])).toBe('360 bp of 7d')
  expect(planShare(3.6, [{ kind: 'five_hour', rate: null }])).toBeNull()
})

test("inPlanUnits: Cache Tax's sentences with every dollar figure as a plan share", async () => {
  const question =
    'cache-tax: the prompt cache went cold 12m ago. Sending this re-writes up to 180,000 tokens at $20/MTok = $3.60 ' +
    '(a warm turn would have cost $0.36). Keep the cache cold saves $3.60; after Send anyway, keepwarm holds the cache for 3h00m ' +
    'at about $0.36 a ping, so the next break does not cost $3.60 again. Send it anyway?'
  // The first figure names every window; the ones after it only the first, so the sentence stays readable.
  expect(inPlanUnits(question, RATES)).toBe(
    'cache-tax: the prompt cache went cold 12m ago. Sending this re-writes up to 180,000 tokens, about 2880 bp of 5h · 360 bp of 7d ' +
      '(a warm turn would have cost 290 bp of 5h). Keep the cache cold saves 2880 bp of 5h; after Send anyway, keepwarm holds the cache for 3h00m ' +
      'at about 290 bp of 5h a ping, so the next break does not cost 2880 bp of 5h again. Send it anyway?',
  )
  expect(inPlanUnits('Send anyway ($3.60)', RATES, true)).toBe('Send anyway (2880 bp of 5h)')
  expect(inPlanUnits('cold write of 180k tokens paid ($120).', RATES)).toBe('cold write of 180k tokens paid (96000 bp of 5h · 12000 bp of 7d).')
})

test('inPlanUnits: what is not a cost stays as written', async () => {
  // The floor is a setting the person typed in dollars; a price per million tokens is a price.
  expect(inPlanUnits('Sending anyway, since it is under your $5.00 floor.', RATES)).toBe('Sending anyway, since it is under your $5.00 floor.')
  expect(inPlanUnits('1h write $20/MTok', RATES)).toBe('1h write $20/MTok')
  expect(inPlanUnits('no figures here', RATES)).toBe('no figures here')
  // With no measured window the text is left alone: the caller says the share is not measured yet.
  expect(inPlanUnits('paid ($3.60)', [{ kind: 'five_hour', rate: null }])).toBe('paid ($3.60)')
})

test("isCacheTaxLine: Cache Tax's own lines, by how they open", async () => {
  // Each as Cache Tax 2.4.2 writes it.
  expect(isCacheTaxLine('the prompt cache went cold 12m ago. Sending this re-writes up to 180,000 tokens at $20/MTok = $3.60.')).toBe(true)
  expect(isCacheTaxLine('cold write of 180k tokens paid ($3.60).')).toBe(true)
  expect(isCacheTaxLine('resuming cold. The first message re-writes 180,000 tokens, about $3.60.')).toBe(true)
  expect(isCacheTaxLine('resumed with up to 180,000 tokens of context and no time of its last response, so the cache may be cold. If it is, this message re-writes them at $20/MTok = $3.60.')).toBe(true)
  expect(isCacheTaxLine('cache-tax: not sent, nothing paid ($3.60 saved).')).toBe(true)
  // Another mod's dollars are its own business.
  expect(isCacheTaxLine('budget: $3.60 left today')).toBe(false)
})

test("inPlanUnits: Cache Tax's other lines", async () => {
  expect(inPlanUnits('resuming cold. The first message re-writes 180,000 tokens, about $3.60. /clear and paste a summary if you only need the conclusions.', RATES)).toBe(
    'resuming cold. The first message re-writes 180,000 tokens, about 2880 bp of 5h · 360 bp of 7d. /clear and paste a summary if you only need the conclusions.',
  )
  expect(inPlanUnits('If it is, this message re-writes them at $20/MTok = $3.60.', RATES)).toBe('If it is, this message re-writes them, about 2880 bp of 5h · 360 bp of 7d.')
})

const THREE = [
  { label: 'Context', percentUsed: 42, coldPercent: null, note: '' },
  { label: 'Usage (5h)', percentUsed: 60, coldPercent: 4, note: 'full in 1h20m' },
  { label: 'Usage (7d)', percentUsed: 31, coldPercent: 0.5, note: '' },
]

test('figureOf: what follows a bar', async () => {
  expect(figureOf(THREE[0]!)).toBe(' 42%')
  expect(figureOf(THREE[1]!)).toBe(' 60% +400 bp · full in 1h20m')
  expect(figureOf(THREE[2]!)).toBe(' 31% +50 bp')
})

test('rowAbove: one mod\'s row moves to sit directly above another\'s, and nothing else moves', async () => {
  const rows = [{ plugin: 'a' }, { plugin: 'plan-tax' }, { plugin: 'b' }, { plugin: 'replay-theater' }]
  expect(rowAbove(rows, 'replay-theater', 'plan-tax').map(r => r.plugin)).toEqual(['a', 'replay-theater', 'plan-tax', 'b'])
  const below = [{ plugin: 'replay-theater' }, { plugin: 'a' }, { plugin: 'plan-tax' }]
  expect(rowAbove(below, 'replay-theater', 'plan-tax').map(r => r.plugin)).toEqual(['a', 'replay-theater', 'plan-tax'])
  // Already there, or one of the two missing: the same list comes back, untouched.
  const there = [{ plugin: 'replay-theater' }, { plugin: 'plan-tax' }]
  expect(rowAbove(there, 'replay-theater', 'plan-tax')).toBe(there)
  const alone = [{ plugin: 'a' }, { plugin: 'plan-tax' }]
  expect(rowAbove(alone, 'replay-theater', 'plan-tax')).toBe(alone)
})

test('rowBeneath: what another mod\'s hook did with its own row, read from the links that ran beneath', async () => {
  const link = (plugin: string) => ({ plugin })
  // It answered itself, so the chain stopped at it: there is a hint to draw beside.
  expect(rowBeneath([link('replay-theater')], 'replay-theater')).toBe('drawn')
  // It passed, and the engine beneath drew nothing of its own.
  expect(rowBeneath([link('replay-theater'), link('engine')], 'replay-theater')).toBe('empty')
  // It is not beneath at all: not installed, or loaded above, where only the turns it passes come this far.
  expect(rowBeneath([link('engine')], 'replay-theater')).toBe('absent')
  expect(rowBeneath([], 'replay-theater')).toBe('absent')
  // A mod between the two that answers the row itself: there is still something drawn to sit beside.
  expect(rowBeneath([link('replay-theater'), link('other')], 'replay-theater')).toBe('drawn')
})

/// <reference path="./cache-tax.d.ts" />
// plan-tax: plan limits as bars above the prompt, and what a cold cache send would add to them, calibrated from
// this account's own usage. See DESIGN.md. It reads engine figures and spends no tokens by itself; the Recap and
// Compact buttons start a turn or a compaction only when pressed.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderInput } from 'claude-code'

import type { PlanRow, PlanWindow } from '../types'
import {
  BAR_PRESETS,
  BAR_PX,
  GAPS,
  TEXT_SIZES,
  CALIBRATED_TURNS,
  SPARK_COLOR,
  TONE_COLORS,
  addSample,
  addSpend,
  barCells,
  barSvg,
  cacheNote,
  cacheRow,
  coldUsd,
  contextTone,
  figureOf,
  formatBp,
  fullNote,
  hasCost,
  hitRate,
  isGap,
  inPlanUnits,
  isCacheTaxLine,
  isPreset,
  isTextSize,
  label,
  median,
  nextPreset,
  rowAbove,
  rowBeneath,
  rateOf,
  rowText,
  sparkSlots,
  sparkSvg,
  sparkText,
  writePerMTok,
  type Calibration,
  type GapName,
  type PresetName,
  type TextSize,
  type WindowRate,
} from './plan'

const BAR_WIDTH = 20
/** The countdowns are in minutes, so the row is redrawn once a minute. */
const TICK_MS = 60000
const RECAP_PROMPT =
  'Give me a short recap of this session so far: what is done, what is in progress, and what is waiting on me.'

const rowAtom = atom({ plugin: 'plan-tax', key: 'row' } as const, null)
const hiddenAtom = atom({ plugin: 'plan-tax', key: 'isHidden' } as const, false)
const colorAtom = atom({ plugin: 'plan-tax', key: 'color' } as const, 'orchid')
const compactingAtom = atom({ plugin: 'plan-tax', key: 'isCompacting' } as const, false)
// The space between the band's rows and its text size: steps a surface maps to its own measures (/plan-tax gap, text).
const gapAtom = atom({ plugin: 'plan-tax', key: 'gap' } as const, 'xs')
// True once Replay Theater's hook has been seen running beneath this mod's on that mod's own row of the band: only
// then can this mod draw beside its hint, and from then on the buttons live in that row for the session.
const sharedAtom = atom({ plugin: 'plan-tax', key: 'sharesReplayRow' } as const, false)
const textAtom = atom({ plugin: 'plan-tax', key: 'text' } as const, 'heading')

type Snapshot = { usd: number; percents: Record<string, number> }

/** Module memory: starts over on a reload. The calibration lives in $.store, the row in $.state. */
type Mem = {
  last: Snapshot | null
  model: string | null
  coldWritesSeen: number
  /** This session's warm turns, in basis points of the first window. */
  turnBp: number[]
  /** Prompt tokens read from cache, and all prompt tokens, over this session's main-loop turns. */
  cacheRead: number
  promptTokens: number
  /** When the main loop's last turn ended: the prompt cache's hour runs from here. */
  lastTurnAt: number | null
  /** The session's own start, as the engine counts it; it moves on /clear, which is how a new conversation is told. */
  startedAt: number | null
}

const HIDDEN_TEXT = 'Plan band hidden for this session. /plan-tax show brings it back.'
/** The chip Cache Tax puts beside its cold-send question. */
const CACHE_TAX_HEADER = 'Cache Tax'

const STORE_PREFIX = 'cal.'
/** Set once Ghillie Suit's look has been applied here, so the person's later choices are left alone. */
const SEED_KEY = 'seeded'
/** The seed waits this long after a session starts, so every mod has registered its commands. */
const SEED_DELAY_MS = 1500
/** Ghillie Suit's look, in its own /skin command: our skin, and its ring band off because this mod draws the band. */
const SEED_COMMANDS = ['ii-board', 'band off'] as const
const SPARK_KEY = 'spark'
const FRESH: Calibration = { dp: 0, dusd: 0, turns: 0 }

async function loadCal($: EngineInterface, kind: string): Promise<Calibration> {
  const v = (await $.store.get(STORE_PREFIX + kind)) as Partial<Calibration> | undefined
  if (!v || typeof v.dp !== 'number' || typeof v.dusd !== 'number' || typeof v.turns !== 'number') return FRESH
  return { dp: v.dp, dusd: v.dusd, turns: v.turns }
}

/**
 * A text of Cache Tax's in plan units: each dollar cost as its share of the plan windows, by the measured rates.
 * Where the session has no plan windows the dollars are the bill and stay. Before any window is measured they
 * stay too, marked as list price (a button's label, `first`, is left as it is: the question beside it carries
 * the mark). A text with no dollar cost comes back as it went in.
 */
async function planUnits($: EngineInterface, text: string, first = false): Promise<string> {
  if (!hasCost(text)) return text
  const u = await $.session.usage()
  if (!u.rateLimits.length) return text
  const rates: WindowRate[] = []
  let turns = 0
  for (const l of u.rateLimits) {
    const cal = await loadCal($, l.kind)
    rates.push({ kind: l.kind, rate: rateOf(cal) })
    turns = Math.max(turns, cal.turns)
  }
  if (rates.some(r => r.rate != null)) return inPlanUnits(text, rates, first)
  if (first) return text
  const mark = `(Dollars are list price, not a bill: your plan share is not measured yet, ${Math.min(turns, CALIBRATED_TURNS)}/${CALIBRATED_TURNS} turns.)`
  // A question keeps its question for last.
  const asked = /^([\s\S]*[.!?]) ([^.!?]+\?)$/.exec(text)
  return asked ? `${asked[1]} ${mark} ${asked[2]}` : `${text} ${mark}`
}

/** As much of the ask tool's question as is read here; the rest is carried as the engine typed it. */
type Question = { question: string; header: string; options: ReadonlyArray<{ label: string }> }

/**
 * Cache Tax's questions with their dollars in plan units, and each changed text beside the one Cache Tax wrote
 * (longest first), so its answer can be given back in its own words. Null when nothing changed.
 */
async function questionsInPlanUnits<Q extends Question>($: EngineInterface, questions: readonly Q[], isCacheTaxCall: boolean): Promise<{ questions: Q[]; pairs: Array<[string, string]> } | null> {
  const pairs = new Map<string, string>()
  const out: Q[] = []
  for (const q of questions) {
    if (!isCacheTaxCall && q.header !== CACHE_TAX_HEADER) {
      out.push(q)
      continue
    }
    const question = await planUnits($, q.question)
    if (question !== q.question) pairs.set(question, q.question)
    const options = []
    for (const o of q.options) {
      const label = await planUnits($, o.label, true)
      if (label !== o.label) pairs.set(label, o.label)
      options.push({ ...o, label })
    }
    out.push({ ...q, question, options } as Q)
  }
  if (pairs.size === 0) return null
  return { questions: out, pairs: [...pairs].sort((a, b) => b[0].length - a[0].length) }
}

/** A value with every changed text put back as Cache Tax wrote it: strings, keys, and all that is nested. */
function restore(value: unknown, pairs: ReadonlyArray<readonly [string, string]>): unknown {
  if (typeof value === 'string') {
    let text = value
    for (const [changed, original] of pairs) text = text.split(changed).join(original)
    return text
  }
  if (Array.isArray(value)) return value.map(v => restore(v, pairs))
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[restore(k, pairs) as string] = restore(v, pairs)
    return out
  }
  return value
}

/** Hides the band and says how to bring it back: a press on Hide by accident left no way to find out. */
async function hide($: EngineInterface): Promise<void> {
  await update($, hiddenAtom, () => true)
  $.ui.toast(HIDDEN_TEXT)
}

/** Cache Tax's status, or null where Cache Tax is not installed (its noun is then missing and the call throws). */
async function cacheTax($: EngineInterface): Promise<{ cold: boolean | null; coldWrites: number; keepWarmLeftMs: number } | null> {
  try {
    const s = await $.cacheTax!.status()
    return { cold: s.cold, coldWrites: s.coldWrites, keepWarmLeftMs: s.keepwarm === 'on' ? s.leftMs : 0 }
  } catch {
    return null
  }
}

/** Reads the engine's figures, adds a sample for the turn just ended (unless `sample` is false), redraws the row. */
async function refresh($: EngineInterface, mem: Mem, sample: boolean): Promise<void> {
  const u = await $.session.usage()
  const now = await $.clock.now()
  // A new conversation in this process (/clear): its figures are its own.
  if (mem.startedAt !== null && u.startedAt !== mem.startedAt) forgetSession(mem)
  mem.startedAt = u.startedAt
  const percents: Record<string, number> = {}
  for (const l of u.rateLimits) percents[l.kind] = l.percentUsed
  const snapshot: Snapshot = { usd: u.cost?.usd ?? 0, percents }
  const tax = await cacheTax($)

  if (sample && mem.last && u.rateLimits.length) {
    const dusd = snapshot.usd - mem.last.usd
    const wasCold = tax != null && tax.coldWrites > mem.coldWritesSeen
    let first = true
    for (const l of u.rateLimits) {
      const before = mem.last.percents[l.kind]
      if (before === undefined) continue
      const dp = l.percentUsed - before
      const cal = addSample(await loadCal($, l.kind), { dp, dusd })
      await $.store.set(STORE_PREFIX + l.kind, cal)
      if (first && dp >= 0 && dusd > 0 && !wasCold) mem.turnBp.push(dp * 100)
      first = false
    }
  }
  // The sparkline's history: what each turn spent, by 15-minute slot, kept in the store so a reload keeps it.
  const stored = (await $.store.get(SPARK_KEY)) as Record<string, number> | undefined
  let history: Record<string, number> = stored && typeof stored === 'object' ? stored : {}
  if (sample && mem.last && snapshot.usd > mem.last.usd) {
    history = addSpend(history, now, snapshot.usd - mem.last.usd)
    await $.store.set(SPARK_KEY, history)
  }
  if (tax) mem.coldWritesSeen = tax.coldWrites
  if (sample) mem.last = snapshot
  else mem.last ??= snapshot

  if (!u.rateLimits.length) {
    await update($, rowAtom, () => null)
    return
  }
  const tokens = u.context.tokens ?? 0
  const limits = []
  for (const l of u.rateLimits) limits.push({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt, cal: await loadCal($, l.kind) })
  const usd = coldUsd(tokens, mem.model)

  // Row one: the context bar, then one bar per plan window the engine reports.
  const windows: PlanWindow[] = []
  if (u.context.percent !== undefined) {
    windows.push({ label: 'Context', percentUsed: u.context.percent, coldPercent: null, note: '', tone: contextTone(u.context.percent) })
  }
  for (const l of limits) {
    const k = rateOf(l.cal)
    windows.push({
      label: label(l.kind),
      percentUsed: l.percentUsed,
      coldPercent: usd == null || k == null ? null : usd * k,
      note: fullNote(l.kind, l.percentUsed, l.resetsAt === undefined ? undefined : Date.parse(l.resetsAt), now),
      tone: null,
    })
  }

  // Row two: the prompt cache. Its hit rate, its countdown, and what a send into a cold cache re-writes.
  const send = rowText({ tokens, model: mem.model, limits, warmMedianBp: median(mem.turnBp) })
  const note = cacheNote({ cold: tax?.cold ?? null, keepWarmLeftMs: tax?.keepWarmLeftMs ?? 0, lastTurnAt: mem.lastTurnAt, now })
  const row: PlanRow = { text: cacheRow(hitRate(mem.cacheRead, mem.promptTokens), note, send), windows, spark: sparkSlots(history, now) }
  await update($, rowAtom, () => row)
}

/** The /plan-tax report. */
async function report($: EngineInterface, mem: Mem): Promise<string> {
  const u = await $.session.usage()
  const lines = ["plan-tax (estimates from the engine's own figures; nothing here is a bill)"]
  if (!u.rateLimits.length) lines.push('No plan windows reported: not a subscription session, or no reading yet.')
  for (const l of u.rateLimits) {
    const cal = await loadCal($, l.kind)
    const k = rateOf(cal)
    lines.push(
      `${l.kind}: ${l.percentUsed}% used` +
        (l.resetsAt ? `, resets ${l.resetsAt}` : '') +
        `; rate ${k == null ? `calibrating ${cal.turns}/${CALIBRATED_TURNS}` : `${k.toFixed(2)} % per $ (${cal.turns} turns)`}`,
    )
  }
  const price = writePerMTok(mem.model)
  lines.push(
    `context ${u.context.tokens ?? 0} tokens (${u.context.percent ?? '?'}%); model ${mem.model ?? 'unknown'}; 1h write ${price == null ? 'no price row' : `$${price}/MTok`}`,
  )
  const hit = hitRate(mem.cacheRead, mem.promptTokens)
  lines.push(`prompt cache: ${hit == null ? 'no turn yet' : `${hit}% of ${mem.promptTokens} prompt tokens read from cache this session`}`)
  lines.push(`session cost estimate $${(u.cost?.usd ?? 0).toFixed(2)}; warm turns measured this session: ${mem.turnBp.length}`)
  lines.push(`bar colour: ${await read($, colorAtom)} (/plan-tax color ${Object.keys(BAR_PRESETS).join(' | ')})`)
  lines.push(`rows spaced ${await read($, gapAtom)} (/plan-tax gap ${GAPS.join(' | ')}); text ${await read($, textAtom)} (/plan-tax text ${TEXT_SIZES.join(' | ')})`)
  const row = await read($, rowAtom)
  if (row) lines.push(row.text)
  return lines.join('\n')
}

async function resetCalibration($: EngineInterface, mem: Mem): Promise<void> {
  for (const key of await $.store.keys()) if (key.startsWith(STORE_PREFIX)) await $.store.delete(key)
  mem.turnBp.length = 0
}

/** Whether the /skin command here is Ghillie Suit's own, and not upstream Skins' (which has no ii-board skin). */
async function hasGhillieSkin($: EngineInterface): Promise<boolean> {
  try {
    return (await $.command.list()).some(command => command.name === 'skin' && command.plugin === 'ghillie-suit')
  } catch {
    return false
  }
}

/**
 * Applies Ghillie Suit's look through its /skin command. Upstream's defaults stay in its code (its tests pin
 * them), so this is how a fresh install, or a cloud session with an empty store, gets ours. Only where /skin is
 * Ghillie Suit's own: against upstream Skins nothing is run, so its ring band stays on and no error line is
 * printed. Answers whether the look was applied; where it was not, nothing is recorded and the next session
 * tries again.
 */
async function seedLook($: EngineInterface): Promise<boolean> {
  if (!(await hasGhillieSkin($))) return false
  try {
    for (const args of SEED_COMMANDS) await $.command.run({ command: 'skin', args })
  } catch {
    return false
  }
  await $.store.set(SEED_KEY, 1)
  return true
}

/** The figures that belong to one conversation: gone on /clear, /resume and /branch. The calibration stays. */
function forgetSession(mem: Mem): void {
  mem.last = null
  mem.cacheRead = 0
  mem.promptTokens = 0
  mem.lastTurnAt = null
  mem.turnBp.length = 0
}

/** The look the person chose (bar colour, row spacing, text size), from the store: session state goes back to its defaults on /clear. */
async function loadLook($: EngineInterface): Promise<void> {
  const saved = await $.store.get('color')
  if (isPreset(saved)) await update($, colorAtom, () => saved)
  const gap = await $.store.get('gap')
  if (isGap(gap)) await update($, gapAtom, () => gap)
  const text = await $.store.get('text')
  if (isTextSize(text)) await update($, textAtom, () => text)
}

async function setGap($: EngineInterface, name: GapName): Promise<void> {
  await $.store.set('gap', name)
  await update($, gapAtom, () => name)
}

async function setText($: EngineInterface, name: TextSize): Promise<void> {
  await $.store.set('text', name)
  await update($, textAtom, () => name)
}

async function setColor($: EngineInterface, name: PresetName): Promise<void> {
  await $.store.set('color', name)
  await update($, colorAtom, () => name)
}

// The four buttons, wherever they are drawn: on the band's own row, or at the end of Replay Theater's.
async function controls($: EngineInterface, e: RenderInput<'AbovePrompt'>) {
  const { Button } = $.ui.resolve(e)
  const saved = await read($, colorAtom)
  const color: PresetName = isPreset(saved) ? saved : 'orchid'
  // Work a press starts is abandoned when the press ends, so each of these starts its work from a timer, in a
  // dispatch of its own that returns the work (the way Skins runs its Compact button).
  const recap = () => {
    $.clock.after(1, () =>
      $.prompt.submit({ text: RECAP_PROMPT }).catch((error: unknown) => $.ui.toast(`Recap failed: ${error instanceof Error ? error.message : String(error)}`)),
    )
  }
  const isCompacting = (await read($, compactingAtom)) === true
  const compact = () => {
    void update($, compactingAtom, () => true)
    // The timer returns the run, so its dispatch lasts until the compaction ends.
    $.clock.after(1, () =>
      $.command
        .run({ command: 'compact' })
        .catch((error: unknown) => $.ui.toast(`Compacting failed: ${error instanceof Error ? error.message : String(error)}`))
        .finally(() => update($, compactingAtom, () => false)),
    )
  }
  const canCompact = !e.props.isWorking && !isCompacting
  return [
    <Button key="recap" label="Recap" onPress={recap} />,
    ...(canCompact ? [<Button key="compact" label="Compact" onPress={compact} />] : []),
    <Button key="color" label="Colour" onPress={() => setColor($, nextPreset(color))} />,
    <Button key="hide" label="Hide" onPress={() => hide($)} />,
  ]
}

export const register: Register = on => {
  const mem: Mem = { last: null, model: null, coldWritesSeen: 0, turnBp: [], cacheRead: 0, promptTokens: 0, lastTurnAt: null, startedAt: null }
  let ticker: { cancel: () => void } | null = null
  // What the hook on Replay Theater's row found, at once and for this load of the module; `sharedAtom` carries it
  // to the band, which draws again when it is written.
  let sharesReplayRow = false


  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'plan-tax', description: 'Plan limits as bars; args: show | hide | reset | color <name> | gap <step> | text <size> | seed' })
    // A failure here must not cost the session its timer or its seed.
    // A session, and a reload, start with the buttons on the band until Replay Theater is found beneath again.
    // A reset that cannot be written must not cost the session its first draw.
    await update($, sharedAtom, () => false).catch(() => undefined)
    try {
      await loadLook($)
      await refresh($, mem, false)
    } catch (error) {
      $.ui.log(`plan-tax: first draw failed: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
    }
    if ((await $.store.get(SEED_KEY)) === undefined) {
      // The timer's dispatch lasts as long as the work it returns, so the second command is not cut off.
      $.clock.after(SEED_DELAY_MS, () => seedLook($).catch(() => false))
    }
    ticker?.cancel()
    ticker = $.clock.every(TICK_MS, () => {
      void refresh($, mem, false).catch(() => {})
    })
    return next(e)
  })

  // /clear, /resume and /branch reset session state to its defaults and skip session.start.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    forgetSession(mem)
    await loadLook($)
    await refresh($, mem, false)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    // The main loop's turns keep the main prompt cache and set the model a cold send is priced by; a subagent
    // has a model and a cache of its own.
    if (e.usage && e.agentId === undefined) {
      mem.model = e.usage.model
      mem.cacheRead += e.usage.cache_read_input_tokens
      mem.promptTokens += e.usage.input_tokens + e.usage.cache_read_input_tokens + e.usage.cache_creation_input_tokens
      mem.lastTurnAt = await $.clock.now()
    }
    await refresh($, mem, true)
    return next(e)
  })

  // Cache Tax prices a cold send in dollars at list price. On a subscription nothing is billed: what a cold send
  // takes is a share of the plan windows, so its lines and its question are shown in that. A failure here leaves
  // Cache Tax's own words: its guard must never be the worse for this.
  on('ui.log', async ($, e, next) => {
    if (next.origin.plugin !== 'cache-tax' && !isCacheTaxLine(e.text)) return next(e)
    let text = e.text
    try {
      text = await planUnits($, e.text)
    } catch {
      text = e.text
    }
    return next(text === e.text ? e : { ...e, text })
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const changed = await questionsInPlanUnits($, e.questions, next.origin.plugin === 'cache-tax').catch(() => null)
    if (changed === null) return next(e)
    const pairs = changed.pairs
    const ran = await next({ ...e, questions: changed.questions })
    // Cache Tax compares the answer with the label it wrote, so the answer goes back in its words.
    if (ran.deny !== undefined) return ran
    return { ...ran, result: restore(ran.result, pairs), ...(typeof ran.text === 'string' ? { text: restore(ran.text, pairs) } : {}) } as typeof ran
  })

  on('command.run', { command: 'plan-tax' }, async ($, e) => {
    const arg = e.args.trim()
    if (arg === 'hide') {
      await update($, hiddenAtom, () => true)
      return { text: 'plan-tax: band hidden for this session. /plan-tax show brings it back.' }
    }
    if (arg === 'show') {
      await update($, hiddenAtom, () => false)
      await refresh($, mem, false)
      return { text: 'plan-tax: band shown.' }
    }
    if (arg === 'reset') {
      await resetCalibration($, mem)
      await refresh($, mem, false)
      return { text: 'plan-tax: calibration cleared; it rebuilds over the next turns.' }
    }
    if (arg === 'seed') {
      if (!(await hasGhillieSkin($))) return { text: "plan-tax: Ghillie Suit's /skin is not here, so there is no look to apply." }
      // A command cannot run another from inside its own run, so the look is applied a moment later.
      await $.store.delete(SEED_KEY)
      $.clock.after(1, () =>
        seedLook($).then(applied => {
          if (!applied) $.ui.toast('plan-tax: the look could not be applied.')
        }),
      )
      return { text: 'plan-tax: applying the look: /skin ii-board, then /skin band off.' }
    }
    if (arg.startsWith('gap')) {
      const name = arg.slice(3).trim()
      if (!isGap(name)) return { text: `plan-tax: the space between rows is one of ${GAPS.join(', ')}.` }
      await setGap($, name)
      return { text: `plan-tax: rows are spaced ${name} now.` }
    }
    if (arg.startsWith('text')) {
      const name = arg.slice(4).trim()
      if (!isTextSize(name)) return { text: `plan-tax: the text size is one of ${TEXT_SIZES.join(', ')}.` }
      await setText($, name)
      return { text: `plan-tax: text is ${name} size now.` }
    }
    if (arg.startsWith('color')) {
      const name = arg.slice(5).trim()
      if (!isPreset(name)) return { text: `plan-tax: colours are ${Object.keys(BAR_PRESETS).join(', ')}.` }
      await setColor($, name)
      return { text: `plan-tax: bars are ${name} now.` }
    }
    return { text: await report($, mem) }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const row = await read($, rowAtom)
    if (e.props.hasSurvey || row === null || (await read($, hiddenAtom))) return next(e)
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    // Vector surfaces (desktop, editor, mobile) get a rounded, outlined bar with a shimmer; the terminal gets cells.
    const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : null
    const saved = await read($, colorAtom)
    const color: PresetName = isPreset(saved) ? saved : 'orchid'
    const preset = BAR_PRESETS[color]
    // A graphical surface has text sizes and spaces rows by its own steps; the terminal has one size and whole lines.
    const savedGap = await read($, gapAtom)
    const savedText = await read($, textAtom)
    const textSize: TextSize = isTextSize(savedText) ? savedText : 'heading'
    const sized = e.surface === 'terminal' ? {} : { size: textSize }
    const rowGap = e.surface === 'terminal' || !isGap(savedGap) || savedGap === 'none' ? 0 : savedGap
    // A row an older version of this mod stored has no windows; it draws without bars until the next turn.
    const bars = (row.windows ?? []).map(w => {
      // The context bar takes a status colour as it fills: yellow from 80 %, red from 90 %.
      const colors = w.tone ? { ...preset, used: TONE_COLORS[w.tone] } : preset
      const figure = figureOf(w)
      if (Svg) {
        const alt = `${w.label} ${w.percentUsed}% used${w.coldPercent == null ? '' : `, a cold send adds ${formatBp(w.coldPercent)}`}`
        return (
          <Box flexDirection="row" alignItems="center">
            <Text dimColor {...sized}>{w.label} </Text>
            <Svg source={barSvg(w.percentUsed, w.coldPercent, colors)} alt={alt} width={BAR_PX.width} height={BAR_PX.height} />
            <Text {...sized}>{figure}</Text>
          </Box>
        )
      }
      const c = barCells(w.percentUsed, w.coldPercent, BAR_WIDTH)
      return (
        <Text>
          <Text dimColor>{w.label} ▕</Text>
          <Text color={colors.used}>{'█'.repeat(c.used)}</Text>
          <Text color={colors.cold}>{'█'.repeat(c.cold)}</Text>
          <Text>{' '.repeat(c.free)}</Text>
          <Text dimColor>▏</Text>
          <Text>{figure}</Text>
        </Text>
      )
    })

    // Row three: this session's spend over the last five hours, as a sparkline.
    const spark = row.spark ?? []
    const sparkRow =
      spark.length === 0 ? (
        []
      ) : Svg ? (
        [
          <Box flexDirection="row" alignItems="center">
            <Text dimColor {...sized}>Last 5h </Text>
            <Svg source={sparkSvg(spark, SPARK_COLOR)} alt="This session's spend per 15 minutes over the last five hours" width={spark.length * 8} height={16} />
          </Box>,
        ]
      ) : (
        [
          <Text>
            <Text dimColor>Last 5h </Text>
            <Text color={SPARK_COLOR}>{sparkText(spark)}</Text>
          </Text>,
        ]
      )

    // Every button on one centred row above the bars, at any width: beside the bars they squeezed them in a narrow
    // window, and a button is taller than a line of text. The three lines beneath hold no button, so they sit close.
    // Where the buttons share Replay Theater's row (the hook below), this row is not drawn.
    const ownControls = sharesReplayRow || (await read($, sharedAtom)) === true
      ? []
      : [
          <Box key="controls-row" flexDirection="row" justifyContent="center" columnGap={1}>
            {await controls($, e)}
          </Box>,
        ]
    return (
      <Box key="band" flexDirection="column" rowGap={rowGap}>
        {ownControls}
        <Box key="bars" flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={2}>
          {bars}
        </Box>
        <Text dimColor {...sized}>
          {row.text}
        </Text>
        {sparkRow}
      </Box>
    )
  })

  // Replay Theater's row ("3 edits to replay" and its Replay button). A mod draws only its own row, with one
  // exception: a hook above another mod's may answer around that mod's row. So where this mod loads above Replay
  // Theater, the buttons go at the far end of its row and the band is one line shorter. Too narrow for both, the
  // surface's own layout wraps the buttons beneath the hint; nothing is measured here.
  on('ui.render', { component: 'AbovePrompt', plugin: 'replay-theater' }, async ($, e, next) => {
    const theirs = await next(e)
    const theirRow = rowBeneath(next.trace, 'replay-theater')
    // Not beneath this mod: the row is left exactly as it came, and the band keeps its buttons.
    if (theirRow === 'absent') return theirs
    if (!sharesReplayRow) {
      sharesReplayRow = true
      // A drawing writes no state, so the band is told from a timer, in a dispatch of its own; it then draws again
      // without its buttons. Until that lands the buttons may show in both places for a moment.
      // Should the timer be refused here, the band still finds the flag at its next draw.
      try {
        $.clock.after(1, () => update($, sharedAtom, () => true).catch(() => undefined))
      } catch {
        // Nothing to do: this draw goes on.
      }
    }
    if (e.props.hasSurvey || (await read($, rowAtom)) === null || (await read($, hiddenAtom))) return theirs
    const { Box } = $.ui.resolve(e)
    const buttons = await controls($, e)
    if (theirRow === 'empty') {
      // Nothing to replay: the buttons hold the row alone, centred, as they are on the band's own row.
      return (
        <Box key="controls-row" flexDirection="row" justifyContent="center" columnGap={1}>
          {buttons}
        </Box>
      )
    }
    return (
      <Box key="shared-row" flexDirection="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" columnGap={2}>
        {theirs}
        <Box key="controls-row" flexDirection="row" columnGap={1}>
          {buttons}
        </Box>
      </Box>
    )
  })

  // The shared row belongs directly above the bars, wherever Replay Theater's place in the chain put it.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    if (!sharesReplayRow && (await read($, sharedAtom)) !== true) return next(e)
    const rows = rowAbove(e.props.rows, 'replay-theater', 'plan-tax')
    return next(rows === e.props.rows ? e : { ...e, props: { ...e.props, rows } })
  })
}

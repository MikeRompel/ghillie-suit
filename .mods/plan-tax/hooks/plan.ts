// Pure logic for plan-tax: calibration, prices, text. No engine calls, tested in plan.test.ts.

/** Running calibration for one plan window: percent moved over dollars spent, across contributing turns. */
export type Calibration = { dp: number; dusd: number; turns: number }

/** One turn's observation for a window: how far its percent moved and what the turn cost at list price. */
export type Sample = { dp: number; dusd: number }

/** Turns a window needs before its rate is trusted (readings come to one decimal). */
export const CALIBRATED_TURNS = 8

/** Adds a turn to a window's calibration. A percent drop is a window reset; a free turn says nothing. Both are skipped. */
export function addSample(c: Calibration, s: Sample): Calibration {
  if (!(s.dusd > 0) || s.dp < 0) return c
  if (c.turns >= CALIBRATED_TURNS && c.dusd > 0) {
    // The window is the whole account's; the dollars are this session's. Once there is a rate to judge by, a
    // turn that cannot be this session's own is left out rather than averaged in:
    // a whole percent or more in one turn, several times what the turn's spend explains (another session's use),
    if (s.dp >= 1 && s.dp > 5 * (c.dp / c.dusd) * s.dusd) return c
    // or far more spend than a turn makes (a resumed session's restored cost arriving at once).
    if (s.dusd > 20 * (c.dusd / c.turns)) return c
  }
  return { dp: c.dp + s.dp, dusd: c.dusd + s.dusd, turns: c.turns + 1 }
}

/** Percent of the window per dollar at list price, or null until calibrated. */
export function rateOf(c: Calibration): number | null {
  if (c.turns < CALIBRATED_TURNS || !(c.dusd > 0)) return null
  return c.dp / c.dusd
}

// One-hour cache-write price per million tokens, list prices November 2026. The rows and the family matching are
// Cache Tax's (MIT, karanb192/cache-tax), so the dollars here agree with the ones it prints. An unlisted version
// gets no price, never an older row's.
const WRITE_PER_MTOK: Record<string, number> = {
  'fable-5-2': 16,
  'mythos-5-2': 16,
  'fable-5-1': 20,
  'mythos-5-1': 20,
  'fable-5': 20,
  'mythos-5': 20,
  'opus-5-5': 8,
  'opus-5': 10,
  'opus-4-8': 10,
  'opus-4-7': 10,
  'opus-4-6': 10,
  'opus-4-5': 10,
  'opus-4-1': 30,
  'opus-4-0': 30,
  'opus-4': 30,
  'sonnet-5-5': 4,
  'sonnet-5': 4,
  'sonnet-4-6': 6,
  'sonnet-4-5': 6,
  'sonnet-4-0': 6,
  'sonnet-4': 6,
  'haiku-5-5': 0.2,
  'haiku-4-5': 2,
  '3-5-haiku': 1.6,
  '3-5-haiku-latest': 1.6,
  'haiku-3-5': 1.6,
}

function familyOf(model: string | null): string {
  let m = (model ?? '').trim().toLowerCase().replace(/\[1m\]$/, '')
  const wrapper = /^(?:(?:us|eu|apac|global)\.)?anthropic\./
  if (wrapper.test(m)) m = m.replace(wrapper, '').replace(/-v\d+(?::\d+)?$/, '')
  return m.replace(/[\s.]+/g, '-').replace(/^claude-/, '').replace(/[-@]20\d{6}$/, '')
}

/** The one-hour cache-write price for a model id, or null when the table has no row for that version. */
export function writePerMTok(model: string | null): number | null {
  const family = familyOf(model)
  return WRITE_PER_MTOK[family] ?? null
}

/** What re-writing `tokens` of context costs at list price, or null without a price row. */
export function coldUsd(tokens: number, model: string | null): number | null {
  const rate = writePerMTok(model)
  return rate == null ? null : (tokens * rate) / 1e6
}

/** A share of a window given in percent, shown in basis points to the nearest ten (the reading's resolution). */
export function formatBp(percent: number): string {
  const bp = percent * 100
  if (bp < 10) return '< 10 bp'
  return `${Math.round(bp / 10) * 10} bp`
}

/**
 * Cells of a bar `width` wide: what the window has used, what the cold write would add on top, and what is free.
 * Any use at all shows at least one cell; the cold segment is clipped at the end of the bar.
 */
export function barCells(percentUsed: number, coldPercent: number | null, width: number): { used: number; cold: number; free: number } {
  const clamp = (n: number) => Math.max(0, Math.min(width, n))
  let used = clamp(Math.round((percentUsed / 100) * width))
  if (percentUsed > 0 && used === 0) used = 1
  const cold = coldPercent == null ? 0 : clamp(Math.round((coldPercent / 100) * width))
  const coldShown = Math.min(cold, width - used)
  return { used, cold: coldShown, free: width - used - coldShown }
}

/** The colours of the drawn bar: what is used, the cold write stacked on it, and the outline. */
export type BarColors = { used: string; cold: string; outline: string }
/** The bar colours a person can cycle through; the first is the default. */
export const BAR_PRESETS = {
  orchid: preset("#da70d6"),
  purple: preset("#a855f7"),
  blue: preset("#7aa2ff"),
  "blue-green": preset("#66b8b0"),
  periwinkle: preset("#8892cd"),
  "hot-pink": preset("#e876a0"),
} satisfies Record<string, BarColors>

/** A colour the bars can take. */
export type PresetName = keyof typeof BAR_PRESETS
export const isPreset = (name: unknown): name is PresetName => typeof name === "string" && Object.hasOwn(BAR_PRESETS, name)

/** A colour mixed toward white: `amount` 0 leaves it as it is, 1 makes it white. */
export function tint(hex: string, amount: number): string {
  const channel = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + 255 * amount)
  return "#" + [1, 3, 5].map(i => channel(i).toString(16).padStart(2, "0")).join("")
}

// Red, orange, yellow and green are kept for statuses (error, needs input, warning, success), so a bar is one
// of the cool hues or a pink, and what a cold send would add is drawn as a lighter tint of that same colour.
function preset(used: string): BarColors {
  return { used, cold: tint(used, 0.5), outline: "#8b95a7" }
}
const BAR_COLORS: BarColors = BAR_PRESETS.orchid

/** The preset after `name`, wrapping; an unknown name starts over at the first. */
export function nextPreset(name: string): PresetName {
  const names = Object.keys(BAR_PRESETS) as PresetName[]
  return names[(names.indexOf(name as PresetName) + 1) % names.length] ?? "orchid"
}
/** The drawn bar's size in CSS pixels. */
export const BAR_PX = { width: 120, height: 14 }

/**
 * One plan window as an SVG bar for the surfaces that draw vectors: a rounded outline, the used share filled solid,
 * the cold write stacked after it, the rest empty (no texture), and a band of light sweeping the filled part.
 */
export function barSvg(percentUsed: number, coldPercent: number | null, colors: BarColors = BAR_COLORS): string {
  const { width: W, height: H } = BAR_PX
  const clamp = (n: number) => Math.max(0, Math.min(W, n))
  let used = clamp(Math.round((percentUsed / 100) * W))
  if (percentUsed > 0 && used < 2) used = 2
  const cold = coldPercent == null ? 0 : Math.min(clamp(Math.round((coldPercent / 100) * W)), W - used)
  const filled = used + cold
  const outline = `x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="5.5"`
  const shine = filled > 0 ? `<g clip-path="url(#f)"><rect class="shine" x="-40" y="0" width="40" height="${H}" fill="url(#g)"/></g>` : ""
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><clipPath id="c"><rect ${outline}/></clipPath><clipPath id="f"><rect x="0" y="0" width="${filled}" height="${H}"/></clipPath>` +
    `<linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `<style>.shine{animation:shimmer 2.6s ease-in-out infinite}@keyframes shimmer{from{transform:translateX(0)}to{transform:translateX(${filled + 40}px)}}` +
    `@media (prefers-reduced-motion:reduce){.shine{animation:none;opacity:0}}</style>` +
    `<g clip-path="url(#c)"><rect class="used" x="0" y="0" width="${used}" height="${H}" fill="${colors.used}"/>` +
    `<rect class="cold" x="${used}" y="0" width="${cold}" height="${H}" fill="${colors.cold}"/>${shine}</g>` +
    `<rect ${outline} fill="none" stroke="${colors.outline}"/></svg>`
  )
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2
}

/** What follows a bar: its percentage, what a cold send would add to it, and when it fills. */
export function figureOf(w: { percentUsed: number; coldPercent: number | null; note: string }): string {
  return ` ${w.percentUsed}%` + (w.coldPercent == null ? "" : ` +${formatBp(w.coldPercent)}`) + (w.note ? ` · ${w.note}` : "")
}

/** The space between the band's rows, as a step the surface maps to its own spacing. */
export const GAPS = ["none", "xs", "sm", "md", "lg"] as const
export type GapName = (typeof GAPS)[number]
export const isGap = (name: unknown): name is GapName => typeof name === "string" && (GAPS as readonly string[]).includes(name)

/** The band's text size, as a step the surface maps to its own type sizes. */
export const TEXT_SIZES = ["caption", "footnote", "body", "heading"] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const isTextSize = (name: unknown): name is TextSize => typeof name === "string" && (TEXT_SIZES as readonly string[]).includes(name)

/** `five_hour` reads as `Usage (5h)`, `seven_day` as `Usage (7d)`, a model's window as `Usage (7d fable)`; any other kind as itself. */
export function label(kind: string): string {
  for (const [prefix, short] of [["five_hour", "5h"], ["seven_day", "7d"]] as const) {
    if (kind === prefix) return `Usage (${short})`
    if (kind.startsWith(prefix + "_")) return `Usage (${short} ${kind.slice(prefix.length + 1).replace(/_/g, " ")})`
  }
  return kind
}

/** A window's short name, as the bars' labels have it: `5h`, `7d`, `7d fable`. */
export function shortLabel(kind: string): string {
  return /^Usage \((.+)\)$/.exec(label(kind))?.[1] ?? kind
}

/** A plan window and its measured rate, percent of the window per dollar at list price; null until calibrated. */
export type WindowRate = { kind: string; rate: number | null }

/**
 * A list-price dollar figure as its share of each measured plan window: "290 bp of 5h · 40 bp of 7d". With
 * `first`, the first measured window alone (a button has room for one). Null while no window is measured.
 */
export function planShare(usd: number, rates: readonly WindowRate[], first = false): string | null {
  const parts: string[] = []
  for (const r of rates) if (r.rate != null) parts.push(`${formatBp(usd * r.rate)} of ${shortLabel(r.kind)}`)
  if (parts.length === 0) return null
  return first ? (parts[0] ?? null) : parts.join(' · ')
}

// A dollar figure that is a cost: not a price per million tokens, not the floor the person set in dollars.
const COST = /\$(\d+(?:\.\d+)?)(?!\d|\.\d|\/MTok| floor)/g
// Cache Tax's "at $20/MTok = $3.60": the rate is how the dollars were reached, and says nothing once they are gone.
const AT_RATE = / at \$\d+(?:\.\d+)?\/MTok = (?=\$\d)/g

/**
 * A text of Cache Tax's with every dollar cost replaced by its share of the plan windows. The first figure names
 * every measured window and the ones after it the first alone, so a sentence with five figures stays readable;
 * with `first`, all of them name one. Unchanged while no window is measured.
 */
export function inPlanUnits(text: string, rates: readonly WindowRate[], first = false): string {
  if (!rates.some(r => r.rate != null)) return text
  let seen = 0
  return text.replace(AT_RATE, ', about ').replace(COST, (whole, figure: string) => planShare(Number(figure), rates, first || seen++ > 0) ?? whole)
}

// How Cache Tax's own lines open (2.4.2). The plugin that raised a line is the surer sign; this covers a host that does not say.
const CACHE_TAX_LINE = /prompt cache went cold|^cold write of|^resuming cold|the cache may be cold|^cache-tax/

/** Whether a transcript line reads as one of Cache Tax's. */
export function isCacheTaxLine(text: string): boolean {
  return CACHE_TAX_LINE.test(text)
}

/** Whether a text carries a dollar cost that inPlanUnits would replace. */
export function hasCost(text: string): boolean {
  COST.lastIndex = 0
  return COST.test(text)
}

function fmtTokens(n: number): string {
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

export type RowInput = {
  /** Context tokens a cold send re-writes. */
  tokens: number
  model: string | null
  limits: Array<{ kind: string; percentUsed: number; cal: Calibration }>
  /** Median basis points a warm turn moved the first window this session, or null before any. */
  warmMedianBp: number | null
}

/**
 * The line under the bars: what a cold send re-writes, in tokens and in this session's ordinary turns. The windows'
 * percentages and the cold share are on the bars, so they are not repeated here.
 */
export function rowText(input: RowInput): string {
  let head = `a send re-writes ≈ ${fmtTokens(input.tokens)} tok`
  const usd = coldUsd(input.tokens, input.model)
  const first = input.limits[0]
  const k = first ? rateOf(first.cal) : null
  if (usd != null && k != null && input.warmMedianBp != null && input.warmMedianBp > 0) {
    head += ` (≈ ${Math.round((usd * k * 100) / input.warmMedianBp)} warm turns)`
  }
  const parts = [head]
  if (input.model != null && usd == null) {
    parts.push(`no price row for ${input.model}`)
  } else {
    // Before the first turn the model is not known yet: say how far the calibration is, nothing about prices.
    const calibrating = input.limits.find(l => rateOf(l.cal) == null)?.cal
    if (calibrating) parts.push(`calibrating ${calibrating.turns}/${CALIBRATED_TURNS}`)
  }
  return parts.join(" · ")
}

/** A span of time as a person reads it: 42m, 1h20m, 2h, 1d3h. */
export function fmtDuration(ms: number): string {
  const m = Math.round(ms / 60000)
  if (m < 1) return "<1m"
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h}h${m % 60}m` : `${h}h`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d}d${h % 24}h` : `${d}d`
}

const HOUR_MS = 3600000

/** How long a plan window is, by its kind (a model's own window is as long as its family's), or null. */
function windowMs(kind: string): number | null {
  if (kind === "five_hour" || kind.startsWith("five_hour_")) return 5 * HOUR_MS
  if (kind === "seven_day" || kind.startsWith("seven_day_")) return 7 * 24 * HOUR_MS
  return null
}

/**
 * When a window fills at the rate it has been used so far (its percent over the time since it opened): "full in
 * 1h20m" when that comes before the reset; "" when the reset comes first or it cannot be told.
 */
export function fullNote(kind: string, percentUsed: number, resetsAt: number | undefined, now: number): string {
  const length = windowMs(kind)
  if (length == null || resetsAt === undefined || !Number.isFinite(resetsAt)) return ""
  if (percentUsed >= 100) return "full"
  const left = resetsAt - now
  const elapsed = length - left
  if (left <= 0 || elapsed <= 0) return ""
  // In a window's first twentieth one turn extrapolates to an alarm; say nothing until there is a rate worth the name.
  if (elapsed < length / 20) return ""
  if (percentUsed <= 0) return ""
  const toFull = ((100 - percentUsed) / percentUsed) * elapsed
  return toFull < left ? `full in ${fmtDuration(toFull)}` : ""
}

/** The context bar's status tone: yellow (a warning) from 80 %, red from 90 %. */
export type Tone = "yellow" | "red"
export const TONE_COLORS: Record<Tone, string> = { yellow: "#facc15", red: "#f87171" }
export function contextTone(percent: number): Tone | null {
  if (percent >= 90) return "red"
  if (percent >= 80) return "yellow"
  return null
}

/** The share of prompt tokens read from cache, as a whole percent, or null before any prompt. */
export function hitRate(read: number, total: number): number | null {
  return total > 0 ? Math.round((read / total) * 100) : null
}

/** A subscription's main prompt cache lives an hour past the last request. */
export const CACHE_TTL_MS = 60 * 60000

/** Where the prompt cache stands: kept warm by Cache Tax, cold, or the time left of its hour. "" before any turn. */
export function cacheNote(input: { cold: boolean | null; keepWarmLeftMs: number; lastTurnAt: number | null; now: number }): string {
  if (input.keepWarmLeftMs > 0) return `kept warm ${fmtDuration(input.keepWarmLeftMs)}`
  if (input.cold === true) return "cold now"
  if (input.lastTurnAt == null) return ""
  const left = input.lastTurnAt + CACHE_TTL_MS - input.now
  return left <= 0 ? "cold now" : `cold in ${fmtDuration(left)}`
}

/** The second row: the cache's hit rate, its countdown, then what a cold send re-writes. */
export function cacheRow(hit: number | null, note: string, send: string): string {
  const parts: string[] = []
  if (hit != null) parts.push(`cache hit ${hit}%`)
  if (note) parts.push(note)
  parts.push(send)
  return parts.join(" · ")
}

/** The sparkline: this session's spend in 15-minute slots across a 5-hour window, twenty slots in all. */
export const SPARK_SLOT_MS = 15 * 60000
export const SPARK_SLOTS = 20
export const SPARK_COLOR = "#da70d6"

/** Adds a turn's spend to the slot `now` falls in and drops the slots that have left the window. */
export function addSpend(history: Readonly<Record<string, number>>, now: number, usd: number): Record<string, number> {
  const current = Math.floor(now / SPARK_SLOT_MS)
  const next: Record<string, number> = {}
  for (const [slot, value] of Object.entries(history)) {
    if (Number(slot) > current - SPARK_SLOTS && Number(slot) <= current && typeof value === "number") next[slot] = value
  }
  next[String(current)] = (next[String(current)] ?? 0) + usd
  return next
}

/** The window's slots, oldest first, a slot with nothing recorded as zero. */
export function sparkSlots(history: Readonly<Record<string, number>>, now: number): number[] {
  const current = Math.floor(now / SPARK_SLOT_MS)
  const values: number[] = []
  for (let i = 0; i < SPARK_SLOTS; i++) values.push(history[String(current - (SPARK_SLOTS - 1) + i)] ?? 0)
  return values
}

/** The sparkline in cells: one block per slot, scaled to the tallest; nothing spent is the lowest block. */
export function sparkText(values: readonly number[]): string {
  const blocks = "▁▂▃▄▅▆▇█"
  const max = Math.max(0, ...values)
  return values.map(v => (v <= 0 || max <= 0 ? blocks[0] : blocks[Math.max(1, Math.round((v / max) * 7))])).join("")
}

/** The sparkline as an SVG: one rounded bar per slot, the tallest full height, an empty slot a faint stub. */
export function sparkSvg(values: readonly number[], color: string): string {
  const step = 8
  const height = 16
  const max = Math.max(0, ...values)
  const bars = values
    .map((v, i) => {
      const h = v <= 0 || max <= 0 ? 2 : Math.max(3, Math.round((v / max) * height))
      return `<rect x="${i * step + 1}" y="${height - h}" width="6" height="${h}" rx="1.5" fill="${color}"${v <= 0 || max <= 0 ? ' fill-opacity="0.35"' : ""}/>`
    })
    .join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${values.length * step}" height="${height}" viewBox="0 0 ${values.length * step} ${height}">${bars}</svg>`
}

/**
 * The rows of the band with `theirs`' row moved to sit directly above `mine`'s. Where either is missing, or it
 * sits there already, the same list comes back, so a caller can tell that nothing is to be rearranged.
 */
export function rowAbove<R extends { plugin: string }>(rows: readonly R[], theirs: string, mine: string): readonly R[] {
  const their = rows.find(r => r.plugin === theirs)
  const at = rows.findIndex(r => r.plugin === mine)
  if (their === undefined || at < 0 || rows[at - 1] === their) return rows
  const rest = rows.filter(r => r !== their)
  const to = rest.findIndex(r => r.plugin === mine)
  return [...rest.slice(0, to), their, ...rest.slice(to)]
}

/**
 * What another mod's hook did with its own row of the band, read from the links that ran beneath the caller
 * (`next.trace`: nearest first, the engine's last, and ending early at a link that answered by itself).
 *
 * - `absent`: no hook of that mod ran beneath. It is not installed, or it loads above the caller, where only the
 *   draws it passes on come this far; nothing may be concluded from those.
 * - `drawn`: it ran and the chain ended at a mod's own answer, so there is a row to draw beside.
 * - `empty`: it ran and passed to the engine, which draws nothing of its own there.
 */
export function rowBeneath(trace: readonly { plugin: string }[], plugin: string): 'absent' | 'drawn' | 'empty' {
  if (!trace.some(link => link.plugin === plugin)) return 'absent'
  return trace[trace.length - 1]?.plugin === 'engine' ? 'empty' : 'drawn'
}

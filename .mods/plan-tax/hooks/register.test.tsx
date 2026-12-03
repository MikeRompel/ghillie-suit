import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const BAND = {
  plugin: 'plan-tax',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

// A slash command as a person types it.
const runPlanTax = ($: Engine, args: string) =>
  $.command.run({ command: 'plan-tax', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })

const T0 = 1_000_000_000_000
const HOUR = 3_600_000

const usageAt = (percent5: number, usd: number, context = 42, resetsAt?: string) => ({
  value: {
    startedAt: 0,
    context: { window: 200000, tokens: 180000, percent: context },
    rateLimits: [{ kind: 'five_hour', percentUsed: percent5, ...(resetsAt ? { resetsAt } : {}) }],
    cost: { usd },
  },
})

// A warm turn: 990 of 1000 prompt tokens read from cache.
const turn = (model = 'claude-fable-5-1') => ({
  answer: 'ok',
  durationMs: 10,
  isAborted: false,
  turnId: 't',
  reason: 'answer' as const,
  usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 990, cache_creation_input_tokens: 0, model },
})

/** Nothing sits beneath the plugin, so the test plays the store: a Map that survives the test's turns. */
function mockStore(on: On): Map<string, unknown> {
  const store = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    store.delete(e.key)
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...store.keys()] }))
  return store
}

/** The engine beneath the mod: a store, a clock that moves only when told, the command list and the session. */
function world(on: On, options: { seeded?: boolean; skinFrom?: string } = {}) {
  const store = mockStore(on)
  // Most tests are about the band, so the look counts as already seeded unless a test says otherwise.
  if (options.seeded !== false) store.set('seeded', 1)
  const clock = mock.clock(on, { now: T0 })
  on('command.register', () => ({ value: { command: 'plan-tax' } }))
  on('command.list', () => ({ value: [{ name: 'skin', description: 'Skins', source: 'plugin', plugin: options.skinFrom ?? 'ghillie-suit' }] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // What reaches the screen: toasts and transcript lines, as the engine beneath would draw them.
  const toasts: string[] = []
  const logs: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  return { store, clock, toasts, logs }
}

const svgOf = async (ui: { find: (q: { type: 'Svg' }) => Promise<unknown> }) =>
  ((await ui.find({ type: 'Svg' })) as { props: { source: string } } | undefined)?.props.source ?? ''

test('bars and the cache row, calibrated over turns, on every surface', async ($, on) => {
  let percent = 10
  let usd = 1
  world(on)
  on('session.usage', () => usageAt(percent, usd))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // Eight turns, each 0.2 % for $0.05: 4 % per dollar.
  for (let i = 0; i < 8; i++) {
    percent = Math.round((percent + 0.2) * 10) / 10
    usd += 0.05
    await $.turn.complete(turn())
  }

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    // The second row is the cache's: hit rate, the countdown to the hour, and what a cold send re-writes.
    // 180k tokens at $20/MTok = $3.60; 4 %/$ is 1440 bp of the window; a warm turn moved 20 bp, so 72 turns.
    const row = await ui.find({ type: 'Text', text: /re-writes/ })
    expect(row?.text).toBe('cache hit 99% · cold in 1h · a send re-writes ≈ 180k tok (≈ 72 warm turns)')
    if (surface === 'terminal') {
      // 20 cells: 2 used and 3 for the cold write, inside an outline, no texture.
      const bar = await ui.find({ type: 'Text', text: /Usage \(5h\)/ })
      expect(bar?.text).toBe('Usage (5h) ▕█████               ▏ 11.6% +1440 bp')
      expect((await ui.find({ type: 'Text', text: /Context/ }))?.text).toContain('Context ▕')
    } else {
      // The first bar is the context bar: 42 % of 120 px, in the default orchid, with the shimmer.
      const source = await svgOf(ui)
      expect(source).toContain('class="used" x="0" y="0" width="50"')
      expect(source).toContain('#da70d6')
      expect(source).toContain('@keyframes shimmer')
    }
    await ui.unmount()
  }
})

test('the calibration an earlier session stored is read back', async ($, on) => {
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 8, dusd: 1, turns: 10 })
  on('session.usage', () => usageAt(10, 1))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(turn())

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // $3.60 at 8 %/$ = 28.8 % = 2880 bp on the bar; no warm-turn figure yet (the one turn moved nothing).
  expect((await ui.find({ type: 'Text', text: /Usage \(5h\)/ }))?.text).toContain('10% +2880 bp')
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toBe('cache hit 99% · cold in 1h · a send re-writes ≈ 180k tok')
  await ui.unmount()
})

test('a usage bar says when it fills at the window\'s rate, and the countdown moves with the clock', async ($, on) => {
  const { clock } = world(on)
  // A 5-hour window 2 h old, 60 % used: full in 1 h 20 m.
  on('session.usage', () => usageAt(60, 1, 42, new Date(T0 + 3 * HOUR).toISOString()))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.complete(turn())
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Usage \(5h\)/ }))?.text).toBe('Usage (5h) ▕████████████        ▏ 60% · full in 1h20m')
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toContain('cold in 1h')

  // Eighteen minutes on, the minute timer has redrawn the row.
  await clock.advance(18 * 60000)
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toContain('cold in 42m')
  await ui.unmount()
})

test('the context bar turns yellow at 80 % and red at 90 %', async ($, on) => {
  let context = 85
  world(on)
  on('session.usage', () => usageAt(10, 1, context))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await svgOf(ui)).toContain('#facc15')
  context = 92
  await $.turn.complete(turn())
  expect(await svgOf(ui)).toContain('#f87171')
  await ui.unmount()
})

test('no plan windows: the row is left to the engine', async ($, on) => {
  world(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

test('Hide removes the row; /plan-tax show brings it back', async ($, on) => {
  world(on)
  on('session.usage', () => usageAt(10, 1))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toBe('a send re-writes ≈ 180k tok · calibrating 0/8')
  await ui.press({ key: 'hide' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  const shown = await runPlanTax($, 'show')
  expect(shown.text).toContain('shown')
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toContain('calibrating 0/8')
  await ui.unmount()
})

test('the Colour button cycles the bar colour and remembers it', async ($, on) => {
  const { store } = world(on)
  on('session.usage', () => usageAt(10, 1))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await svgOf(ui)).toContain('#da70d6')
  await ui.press({ key: 'color' })
  expect(await svgOf(ui)).toContain('#a855f7')
  expect(store.get('color')).toBe('purple')
  await ui.unmount()
})

test('Recap asks for a recap; Compact runs /compact', async ($, on) => {
  const { clock } = world(on)
  const sent: string[] = []
  const ran: string[] = []
  on('session.usage', () => usageAt(10, 1))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })
  on('command.run', (_, e) => {
    ran.push(e.command)
    return { text: '' }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'recap' })
  await clock.advance(5)
  expect(sent.length).toBe(1)
  expect(sent[0]).toContain('recap')
  await ui.press({ key: 'compact' })
  await clock.advance(5)
  expect(ran).toEqual(['compact'])
  await ui.unmount()
})

test('a row an earlier version stored, without windows, still draws', async ($, on) => {
  world(on)
  on('state.get', () => ({ value: { value: { text: 'plan · old row' }, version: 1 } }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // The engine may keep the old value (then it draws without bars) or decline it (then the engine draws); neither throws.
  const drawn = await ui.find({ type: 'Text', text: /plan · old row|engine/ })
  expect(drawn?.text).toMatch(/plan · old row|engine/)
  await ui.unmount()
})

test('the third row is a sparkline of this session\'s spend over the last five hours', async ($, on) => {
  let usd = 1
  const { clock } = world(on)
  on('session.usage', () => usageAt(10, usd))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  usd += 0.2
  await $.turn.complete(turn())
  await clock.advance(30 * 60000)
  usd += 0.8
  await $.turn.complete(turn())

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // Twenty slots: the turn half an hour ago two slots back, the larger one now.
  expect((await ui.find({ type: 'Text', text: /Last 5h/ }))?.text).toBe('Last 5h ▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▃▁█')
  await ui.unmount()
})

test('a fresh store seeds the look once: /skin ii-board, then /skin band off', async ($, on) => {
  const { store, clock } = world(on, { seeded: false })
  const ran: string[] = []
  on('session.usage', () => usageAt(10, 1))
  on('command.run', (_, e) => {
    ran.push(`${e.command} ${e.args}`)
    return { text: '' }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The seed waits a moment, so every mod has registered its commands first.
  expect(ran).toEqual([])
  await clock.advance(3000)
  expect(ran).toEqual(['skin ii-board', 'skin band off'])
  expect(store.get('seeded')).toBe(1)

  // The next session leaves the person's own choices alone.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(3000)
  expect(ran.length).toBe(2)
})

test('where /skin cannot be run the seed fails quietly, the band still draws, and the next session tries again', async ($, on) => {
  const { store, clock } = world(on, { seeded: false })
  let calls = 0
  on('session.usage', () => usageAt(10, 1))
  on('command.run', () => {
    calls += 1
    throw new Error('no such command: skin')
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3000)
  expect(calls).toBe(1)
  expect(store.get('seeded')).toBeUndefined()
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Usage \(5h\)/ }))?.text).toContain('Usage (5h)')
  await ui.unmount()

  // Not again on the minute timer, only at the next session start.
  await clock.advance(5 * 60000)
  expect(calls).toBe(1)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3000)
  expect(calls).toBe(2)
})

test('/plan-tax seed applies the look again', async ($, on) => {
  const { store, clock } = world(on)
  const ran: string[] = []
  on('session.usage', () => usageAt(10, 1))
  on('command.run', (_, e) => {
    ran.push(`${e.command} ${e.args}`)
    return { text: '' }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const answer = await runPlanTax($, 'seed')
  await clock.advance(5)
  expect(ran).toEqual(['skin ii-board', 'skin band off'])
  expect(answer.text).toContain('ii-board')
  expect(store.get('seeded')).toBe(1)
})

test('the look is seeded only where /skin is Ghillie Suit\'s own: upstream Skins is left exactly as it is', async ($, on) => {
  const { store, clock } = world(on, { seeded: false, skinFrom: 'skins' })
  const ran: string[] = []
  on('session.usage', () => usageAt(10, 1))
  on('command.run', (_, e) => {
    ran.push(`${e.command} ${e.args}`)
    return { text: 'unknown skin "ii-board"' }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(5 * 60000)
  // Nothing was run, so their ring band is still on and no error line was printed; nothing is recorded either,
  // so the look is applied the first session after they switch to Ghillie Suit.
  expect(ran).toEqual([])
  expect(store.get('seeded')).toBeUndefined()

  const answer = await runPlanTax($, 'seed')
  await clock.advance(5)
  expect(ran).toEqual([])
  expect(answer.text).toContain('Ghillie Suit')
})

test('/clear and /resume start the session figures over, and a resumed cost is not taken for one turn\'s spend', async ($, on) => {
  let usd = 1
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 2, dusd: 0.5, turns: 10 })
  on('session.usage', () => usageAt(10, usd))
  on('classic.SessionStart', () => ({}) as never)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  usd = 1.05
  await $.turn.complete(turn())
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /re-writes/ }))?.text).toContain('cache hit 99%')

  // The person resumes another conversation in this process: its restored cost is far higher.
  usd = 50
  await $.classic.SessionStart({ source: 'resume' } as never)
  const fresh = (await ui.find({ type: 'Text', text: /re-writes/ }))?.text ?? ''
  expect(fresh).not.toContain('cache hit')
  expect(fresh).not.toContain('cold in')

  // Its first turn is measured from the resumed figure, not from the old session's.
  usd = 50.05
  await $.turn.complete(turn())
  const cal = store.get('cal.five_hour') as { dusd: number; turns: number }
  expect(cal.turns).toBe(12)
  expect(cal.dusd).toBeLessThan(1)
  await ui.unmount()
})

test('a subagent\'s turn does not change the model the cold send is priced by', async ($, on) => {
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 8, dusd: 1, turns: 10 })
  on('session.usage', () => usageAt(10, 1))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.complete(turn())
  await $.turn.complete({ ...turn('claude-haiku-4-5'), agentId: 'a1' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // Still Fable's $20 per million: 180k tokens is $3.60, 2880 bp at 8 % per dollar.
  expect((await ui.find({ type: 'Text', text: /Usage \(5h\)/ }))?.text).toContain('+2880 bp')
  await ui.unmount()
})

test('Hide says how to bring the band back', async ($, on) => {
  const { toasts } = world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'hide' })
  expect(await ui.find({ type: 'Button', key: 'hide' })).toBeUndefined()
  expect(toasts.join(' ')).toContain('/plan-tax show')
  await ui.unmount()
})

const ASKED = {
  question:
    'cache-tax: the prompt cache went cold 12m ago. Sending this re-writes up to 180,000 tokens at $20/MTok = $3.60 (a warm turn would have cost $0.36). Keep the cache cold saves $3.60; after Send anyway, keepwarm stays off (/keepwarm to arm it). Send it anyway?',
  header: 'Cache Tax',
  options: [
    { label: 'Send anyway ($3.60)', description: '' },
    { label: 'Keep the cache cold', description: '' },
  ],
  multiSelect: false,
}

test("Cache Tax's question is asked in plan units, and its answer comes back in the words Cache Tax used", async ($, on) => {
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 8, dusd: 1, turns: 10 })
  on('session.usage', () => usageAt(10, 1))
  // The dialog beneath: it draws what it is given and answers with the first option's label, keyed by the question.
  const drawn: Array<{ question: string; labels: string[] }> = []
  on('tool.call', (_, e) => {
    const questions = (e as unknown as { questions: Array<typeof ASKED> }).questions
    const first = questions[0]!
    drawn.push({ question: first.question, labels: first.options.map(o => o.label) })
    return { result: { questions, answers: { [first.question]: first.options[0]!.label } } } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const answered = await $.tool.call({ tool: 'AskUserQuestion', questions: [ASKED] })

  expect(drawn[0]?.question).toContain('about 2880 bp of 5h (a warm turn would have cost 290 bp of 5h)')
  expect(drawn[0]?.question).not.toContain('$')
  expect(drawn[0]?.labels).toEqual(['Send anyway (2880 bp of 5h)', 'Keep the cache cold'])
  // Cache Tax compares the answer with its own label, so it gets its own words back, under its own question.
  const result = answered.result as { questions: Array<typeof ASKED>; answers: Record<string, string> }
  expect(result.answers).toEqual({ [ASKED.question]: 'Send anyway ($3.60)' })
  expect(result.questions[0]?.options[0]?.label).toBe('Send anyway ($3.60)')
})

test("a question that is not Cache Tax's is asked as written", async ($, on) => {
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 8, dusd: 1, turns: 10 })
  on('session.usage', () => usageAt(10, 1))
  const drawn: string[] = []
  on('tool.call', (_, e) => {
    const questions = (e as unknown as { questions: Array<typeof ASKED> }).questions
    drawn.push(questions[0]!.question)
    return { result: { questions, answers: {} } } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const mine = { ...ASKED, header: 'Budget', question: 'Spend $3.60 on this?' }
  await $.tool.call({ tool: 'AskUserQuestion', questions: [mine] })
  expect(drawn).toEqual(['Spend $3.60 on this?'])
})

// The dialog beneath: it records what it is asked to draw and answers with the first option's label.
function dialog(on: On) {
  const drawn: Array<{ question: string; labels: string[] }> = []
  on('tool.call', (_, e) => {
    const questions = (e as unknown as { questions: Array<typeof ASKED> }).questions
    const first = questions[0]!
    drawn.push({ question: first.question, labels: first.options.map(o => o.label) })
    return { result: { questions, answers: { [first.question]: first.options[0]!.label } } } as never
  })
  return drawn
}

test("before the plan share is measured, Cache Tax's dollars are marked as list price and not a bill", async ($, on) => {
  const { store } = world(on)
  store.set('cal.five_hour', { dp: 0.3, dusd: 0.1, turns: 3 })
  on('session.usage', () => usageAt(10, 1))
  const drawn = dialog(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const answered = await $.tool.call({ tool: 'AskUserQuestion', questions: [ASKED] })

  // The dollars stay, the mark says what they are, and the question is still the last thing read.
  expect(drawn[0]?.question).toContain('= $3.60 (a warm turn would have cost $0.36)')
  expect(drawn[0]?.question).toContain('list price, not a bill')
  expect(drawn[0]?.question).toContain('3/8 turns.) Send it anyway?')
  expect(drawn[0]?.labels).toEqual(['Send anyway ($3.60)', 'Keep the cache cold'])
  expect((answered.result as { answers: Record<string, string> }).answers).toEqual({ [ASKED.question]: 'Send anyway ($3.60)' })
})

test('where there are no plan windows the dollars are the bill, and stay', async ($, on) => {
  world(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 180000, percent: 42 }, rateLimits: [], cost: { usd: 1 } } }))
  const drawn = dialog(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'AskUserQuestion', questions: [ASKED] })
  expect(drawn).toEqual([{ question: ASKED.question, labels: ['Send anyway ($3.60)', 'Keep the cache cold'] }])
})

type Drawn = { props: Record<string, unknown> } | undefined
const bandAt = (bodyColumns: number, surface: 'desktop' | 'terminal' = 'desktop') => ({ ...BAND, surface, props: { ...BAND.props, bodyColumns } }) as const

test('every button sits on one centred row above the bars, at any width, Compact with them', async ($, on) => {
  world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const columns of [70, 240]) {
    const ui = await $.ui.mount(bandAt(columns))
    const controls = (await ui.find({ key: 'controls-row' })) as (Drawn & { children?: readonly unknown[] }) | undefined
    expect(controls?.props.justifyContent).toBe('center')
    // All four are inside that row, in this order, and nowhere else.
    expect(JSON.stringify(controls).match(/"key":"(recap|compact|color|hide)"/g)).toEqual(['"key":"recap"', '"key":"compact"', '"key":"color"', '"key":"hide"'])
    expect((await ui.findAll({ type: 'Button' })).length).toBe(4)
    // The bars may wrap among themselves when they do not fit the width.
    expect(((await ui.find({ key: 'bars' })) as Drawn)?.props.flexWrap).toBe('wrap')
    await ui.unmount()
  }
})

test('while a turn runs there is nothing to compact, and the other three buttons stay', async ($, on) => {
  world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking: true } })
  expect(await ui.find({ type: 'Button', key: 'compact' })).toBeUndefined()
  expect((await ui.findAll({ type: 'Button' })).length).toBe(3)
  await ui.unmount()
})

test('the lines sit close under the row of buttons, and the text is a step larger where a surface has sizes', async ($, on) => {
  world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount(bandAt(240))
  expect(((await ui.find({ key: 'band' })) as Drawn)?.props.rowGap).toBe('xs')
  expect(((await ui.find({ type: 'Text', text: /re-writes/ })) as Drawn)?.props.size).toBe('heading')
  await ui.unmount()

  // The terminal has one size, and its rows are whole lines already.
  const terminal = await $.ui.mount(bandAt(240, 'terminal'))
  expect(((await terminal.find({ type: 'Text', text: /re-writes/ })) as Drawn)?.props.size).toBeUndefined()
  await terminal.unmount()
})

test('/plan-tax gap and /plan-tax text tune the spacing and the size live, and are remembered', async ($, on) => {
  const { store } = world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(bandAt(240))

  expect((await runPlanTax($, 'gap md')).text).toContain('md')
  expect(((await ui.find({ key: 'band' })) as Drawn)?.props.rowGap).toBe('md')
  expect(store.get('gap')).toBe('md')

  expect((await runPlanTax($, 'text body')).text).toContain('body')
  expect(((await ui.find({ type: 'Text', text: /re-writes/ })) as Drawn)?.props.size).toBe('body')
  expect(store.get('text')).toBe('body')

  // What is not a step or a size is answered with the list, and changes nothing.
  expect((await runPlanTax($, 'gap huge')).text).toContain('none, xs, sm, md, lg')
  expect((await runPlanTax($, 'text giant')).text).toContain('caption, footnote, body, heading')
  expect(store.get('gap')).toBe('md')
  await ui.unmount()

  // A new session draws with what was chosen.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const again = await $.ui.mount(bandAt(240))
  expect(((await again.find({ key: 'band' })) as Drawn)?.props.rowGap).toBe('md')
  await again.unmount()
})

// The kit asks a mod for its own row only, so the hook that draws beside Replay Theater's hint is not run here.
// What it decides from is tested in plan.test.ts (rowBeneath, rowAbove); what the band does once the row is shared
// is tested below, with the engine's state answering that it is.
function sharingReplayRow(on: On) {
  on('state.get', (_, e, next) => (e.plugin === 'plan-tax' && e.key === 'sharesReplayRow' ? { value: { value: true, version: 1 } } : next(e)))
}

test("once the buttons share Replay Theater's row the band draws none of its own: the bars and the lines only", async ($, on) => {
  world(on)
  sharingReplayRow(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'terminal'] as const) {
    const band = await $.ui.mount(bandAt(240, surface))
    expect((await band.findAll({ type: 'Button' })).length).toBe(0)
    expect(await band.find({ key: 'controls-row' })).toBeUndefined()
    expect((await band.find({ type: 'Text', text: /re-writes/ }))?.text).toContain('re-writes')
    await band.unmount()
  }
})

test('a session starts with the buttons on the band, until Replay Theater is found beneath again', async ($, on) => {
  world(on)
  on('session.usage', () => usageAt(10, 1))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const band = await $.ui.mount(bandAt(240))
  expect((await band.findAll({ type: 'Button' })).length).toBe(4)
  expect(((await band.find({ key: 'controls-row' })) as Drawn)?.props.justifyContent).toBe('center')
  await band.unmount()
})

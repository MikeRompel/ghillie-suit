// What Ghillie Suit adds to upstream Skins. Upstream's own suites sit beside this file, untouched.
import type { On, RenderElement } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { resolveSkin } from '../hooks/custom'
import { DESIGN_TOOL } from '../hooks/designer'
import { pick } from '../hooks/format'
import { DONE, SPINNER } from '../hooks/ghillie-words'
import { parseMermaid } from '../hooks/mermaid'
import type { Flow } from '../hooks/mermaid'
import { chartSvg } from '../hooks/svg-chart'
import { codeSvg } from '../hooks/svg-code'
import { svgCard } from '../hooks/svg-kit'
import { SKINS } from '../hooks/themes'
import iiBoard from '../hooks/themes/ghillie-ii-board'
import nightOwl from '../hooks/themes/night-owl'
import noir from '../hooks/themes/noir'

const SITE = { plugin: 'ghillie-suit', viewport: { columns: 100, rows: 30 } } as const
const STOCK: RenderElement = { type: 'Text', props: {}, children: ['stock row'] }
const PLUM = '#1f1630'

const runSkin = ($: Engine, args: string) =>
  $.command.run({ command: 'skin', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })

// The engine beneath the mod, as upstream's row tests stub it.
function stubEngine(on: On) {
  mock.clock(on, { now: 10_000 })
  on('session.cwd', () => ({ value: '/work' }))
  on('env.get', () => ({ value: undefined }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.log', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent: 42 }, rateLimits: [] } }))
  on('ui.render', () => STOCK)
}

async function startDesktop($: Engine, on: On) {
  on('session.start', () => ({ cwd: '/work' }))
  on('command.register', () => ({ value: { command: 'skin' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__ghillie-suit__design' } }))
  on('config.list', () => ({ value: [] }))
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
}

/** A colour's hue in degrees and its saturation (0 to 1), from #rrggbb. */
function hueOf(hex: string): { hue: number; saturation: number } {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const hue = d === 0 ? 0 : max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
  return { hue, saturation: max === 0 ? 0 : d / max }
}

test('a card is filled with the skin’s surface colour, behind its content and inside its corners', () => {
  const card = svgCard(100, 40, noir.palette, '', '<text>body</text>')

  // The fill is the first thing in the clipped group, so the body draws over it and the corners stay round.
  expect(card).toContain(`<g clip-path="url(#corners-100x40)"><rect width="100" height="40" fill="${noir.palette.surface}"/><text>body</text></g>`)
  // The hairline outline is still drawn last, over the fill's edge.
  expect(card).toMatch(/fill="none" stroke="[^"]+" stroke-opacity="\.16"\/><\/g><\/svg>$/)
})

test('the word lists are long, start with Hooting, and every word is short and unique', () => {
  expect(SPINNER[0]).toBe('Hooting')
  expect(SPINNER.length).toBeGreaterThanOrEqual(100)
  expect(DONE.length).toBeGreaterThanOrEqual(30)

  for (const list of [SPINNER, DONE]) {
    expect(new Set(list).size, 'no word twice').toBe(list.length)
    for (const word of list) {
      expect(word.trim(), word).toBe(word)
      expect(word.length, word).toBeGreaterThanOrEqual(1)
      expect(word.length, word).toBeLessThanOrEqual(24)
    }
  }
})

test('ii-board and night-owl-plum ship as built-in skins, on plum, with the long word lists', () => {
  const board = resolveSkin('ii-board', {})
  const owl = resolveSkin('night-owl-plum', {})

  for (const skin of [board, owl]) {
    expect(skin).toBeDefined()
    expect(skin?.palette.surface).toBe(PLUM)
    expect(skin?.palette.zebra).toBe('#180f27')
    expect(skin?.spinner).toBe(SPINNER)
    expect(skin?.done).toBe(DONE)
    expect(skin?.desktopWords).toBe(true)
  }
  // Night Owl's own text and accent, on the new surface.
  expect(owl?.palette.fg).toBe(nightOwl.palette.fg)
  expect(owl?.palette.user).toBe(nightOwl.palette.user)
  // Ours come after upstream's sixteen, so upstream's default and order stand.
  expect(SKINS[0]?.name).toBe('noir')
  expect(SKINS.slice(-2).map(skin => skin.name)).toEqual(['ii-board', 'night-owl-plum'])
})

test('our skins keep the colour rules: status hues for statuses only, cool hues and hot pink for everything else', () => {
  for (const name of ['ii-board', 'night-owl-plum']) {
    const palette = resolveSkin(name, {})?.palette

    if (palette === undefined) {
      throw new Error(`${name} is not a skin`)
    }

    // Green is success, yellow a warning, red an error.
    const ok = hueOf(palette.ok).hue
    const warn = hueOf(palette.warn).hue
    const err = hueOf(palette.err).hue
    expect(ok >= 70 && ok <= 160, `${name} ok ${palette.ok} is a green`).toBe(true)
    expect(warn >= 40 && warn <= 65, `${name} warn ${palette.warn} is a yellow`).toBe(true)
    expect(err <= 15 || err >= 345, `${name} err ${palette.err} is a red`).toBe(true)

    // Accents and tool kinds stay off the status hues: blue-green round to hot pink, or a neutral.
    for (const slot of ['user', 'read', 'write', 'run', 'search', 'web', 'mcp', 'other'] as const) {
      const { hue, saturation } = hueOf(palette[slot])
      expect(saturation < 0.25 || (hue >= 165 && hue <= 345), `${name} ${slot} ${palette[slot]} (hue ${Math.round(hue)}) is a cool hue, a pink or a neutral`).toBe(true)
    }
  }
})

test('a skin made from one of ours keeps its words on the desktop; the design tool takes long lists', () => {
  const made = resolveSkin('my-board', { 'my-board': { name: 'my-board', label: 'Mine', base: 'ii-board', palette: {}, spinner: [], done: [] } })
  expect(made?.desktopWords).toBe(true)
  expect(made?.spinner).toBe(SPINNER)
  expect(resolveSkin('mine', { mine: { name: 'mine', label: 'Mine', base: 'gruvbox', palette: {}, spinner: [], done: [] } })?.desktopWords).toBeUndefined()

  expect(DESIGN_TOOL.inputSchema.properties.spinner.maxItems).toBe(200)
  expect(DESIGN_TOOL.inputSchema.properties.done.maxItems).toBe(200)
})

test('on the desktop our skins put their word beside the spinner; a step’s own description and /skin words claude still win', async ($, on) => {
  stubEngine(on)
  await startDesktop($, on)

  // On the desktop the engine's `word` is the step's own description, or `Working` while the row has nothing to
  // say. Only that bare `Working` is ours to replace.
  const spinner = (word: string, requestId: string, message: string | null = null) =>
    ({ ...SITE, surface: 'desktop', component: 'Spinner', requestId, props: { word, message, suffix: '…', mode: 'responding' } }) as const
  const textsOf = async (ui: { findAll: (q: { type: string }) => Promise<unknown> }) =>
    ((await ui.findAll({ type: 'Text' })) as { text?: string }[]).map(node => node.text ?? '')

  // An upstream skin keeps the app's own word, as upstream draws it.
  await runSkin($, 'gruvbox')
  const stock = await $.ui.mount(spinner('Working', 's0'))
  expect(await textsOf(stock)).toContain('Working')
  await stock.unmount()

  await runSkin($, 'ii-board')
  const bare = await $.ui.mount(spinner('Working', 's1'))
  const drawn = await textsOf(bare)
  expect(drawn).not.toContain('Working')
  expect(drawn.some(text => SPINNER.includes(text)), `one of our words, got ${JSON.stringify(drawn)}`).toBe(true)
  await bare.unmount()

  // A step that says what it is doing keeps saying it.
  const described = await $.ui.mount(spinner('Creating notes.md', 's2'))
  expect(await textsOf(described)).toContain('Creating notes.md')
  await described.unmount()

  // A state's own message still overrides everything.
  const overridden = await $.ui.mount(spinner('Working', 's3', 'Compacting conversation'))
  expect(await textsOf(overridden)).toContain('Compacting conversation')
  await overridden.unmount()

  await runSkin($, 'words claude')
  const claude = await $.ui.mount(spinner('Working', 's4'))
  expect(await textsOf(claude)).toContain('Working')
  await claude.unmount()
})

test('the bare desktop word changes from turn to turn, and holds still within one', () => {
  // The seed is the turn's start time, so a turn keeps its word and the next turn draws another.
  const words = new Set(Array.from({ length: 20 }, (_, turn) => pick(SPINNER, String(1_700_000_000_000 + turn * 61_000))))
  expect(words.size).toBeGreaterThanOrEqual(15)
  expect(pick(SPINNER, '1700000000000')).toBe(pick(SPINNER, '1700000000000'))
})

test('our skins name a colour for what is not a status: a number, a touched path, a decision node', () => {
  for (const name of ['ii-board', 'night-owl-plum']) {
    const palette = resolveSkin(name, {})?.palette

    for (const slot of ['number', 'keyword', 'created', 'edited', 'decision'] as const) {
      const colour = palette?.[slot]

      if (colour === undefined) {
        throw new Error(`${name} has no ${slot} colour`)
      }

      const { hue, saturation } = hueOf(colour)
      expect(saturation < 0.25 || (hue >= 165 && hue <= 345), `${name} ${slot} ${colour} (hue ${Math.round(hue)}) is a cool hue, a pink or a neutral`).toBe(true)
    }
  }

  // A skin made from one of ours keeps them.
  expect(resolveSkin('my-board', { 'my-board': { name: 'my-board', label: 'Mine', base: 'ii-board', palette: {}, spinner: [], done: [] } })?.palette.number).toBe(iiBoard.palette.number)
})

test('a number in code and a decision node are off the status hues under our skins; upstream skins keep their own', () => {
  const ours = codeSvg('const n = 42', 'ts', iiBoard.palette, 600).source
  expect(ours).toContain(`fill:${iiBoard.palette.number}`)
  expect(ours).not.toContain(iiBoard.palette.warn)
  expect(codeSvg('const n = 42', 'ts', noir.palette, 600).source).toContain(`fill:${noir.palette.warn}`)

  const flow = parseMermaid('flowchart TD\n  A[Start] --> B{Ok?}') as Flow
  const chart = chartSvg(flow, iiBoard.palette, 640)?.source ?? ''
  expect(chart).toContain(`stroke="${iiBoard.palette.decision}"`)
  expect(chart).not.toContain(iiBoard.palette.warn)
  expect(chartSvg(flow, noir.palette, 640)?.source ?? '').toContain(`stroke="${noir.palette.warn}"`)
})

type Drawn = { props: Record<string, unknown>; children?: readonly unknown[] }

/** The colour of the run that is exactly `text`, anywhere under a drawn node. */
function colourOf(node: unknown, text: string): unknown {
  const element = node as Drawn | undefined

  if (element?.children?.length === 1 && element.children[0] === text) {
    return element.props.color
  }

  for (const child of element?.children ?? []) {
    const found = colourOf(child, text)

    if (found !== undefined) {
      return found
    }
  }

  return undefined
}

test('a file this turn created or edited is named in a cool hue under our skins, in rows and in prose', async ($, on) => {
  stubEngine(on)
  on('session.start', () => ({ cwd: '/work' }))
  on('command.register', () => ({ value: { command: 'skin' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__ghillie-suit__design' } }))
  on('config.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('tool.call', (_, e) =>
    e.tool === 'Write'
      ? { result: { type: 'create', filePath: '/work/src/new.ts', content: 'x', structuredPatch: [], originalFile: null } }
      : { result: { filePath: '/work/src/old.ts', structuredPatch: [], oldString: 'a', newString: 'b', originalFile: 'a', userModified: false, replaceAll: false } },
  )
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await runSkin($, 'ii-board')
  await $.turn.start({ text: 'go', turnId: 't1' } as never)
  await $.tool.call({ tool: 'Write', file_path: '/work/src/new.ts', content: 'x' })
  await $.tool.call({ tool: 'Edit', file_path: '/work/src/old.ts', old_string: 'a', new_string: 'b' })

  const prose = await $.ui.mount({
    ...SITE,
    surface: 'terminal',
    component: 'AssistantMessage',
    requestId: 'm1',
    props: { text: 'Made src/new.ts and changed src/old.ts:4, left src/other.ts alone.', isFirstOfReply: true },
  })
  const line = await prose.find({ type: 'Text', text: /Made/ })
  expect(colourOf(line, 'src/new.ts')).toBe(iiBoard.palette.created)
  expect(colourOf(line, 'src/old.ts:4')).toBe(iiBoard.palette.edited)
  expect(colourOf(line, 'src/other.ts')).toBe(iiBoard.palette.read)
  await prose.unmount()

  const call = { tool_use_id: 'tu9', tool: 'Read', input: { file_path: '/work/src/old.ts' }, isRunning: false, isErrored: false, isInterrupted: false }
  const row = await $.ui.mount({ ...SITE, surface: 'terminal', component: 'ToolUse', requestId: 'tu9', props: call })
  expect(colourOf(await row.find({ type: 'Text', text: /Read/ }), '  src/old.ts')).toBe(iiBoard.palette.edited)
  await row.unmount()
})

/** A colour's lightness, 0 to 1: the mean of its brightest and darkest channel. */
function lightnessOf(hex: string): number {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  return (Math.max(...channels) + Math.min(...channels)) / 2
}

test('in a code card under our skins a number is hot pink and a keyword a lighter, brighter blue than the accent', () => {
  for (const name of ['ii-board', 'night-owl-plum']) {
    const palette = resolveSkin(name, {})?.palette

    if (palette?.number === undefined || palette.keyword === undefined) {
      throw new Error(`${name} names no number or keyword colour`)
    }

    // Hot pink stands out on plum, where the violet it replaced did not.
    const number = hueOf(palette.number)
    expect(number.hue >= 320 && number.hue <= 345 && number.saturation >= 0.4, `${name} number ${palette.number} is a hot pink`).toBe(true)

    const keyword = hueOf(palette.keyword)
    expect(keyword.hue >= 200 && keyword.hue <= 235, `${name} keyword ${palette.keyword} is a blue`).toBe(true)
    expect(lightnessOf(palette.keyword)).toBeGreaterThan(lightnessOf(palette.user))

    const card = codeSvg('const n = 42', 'ts', palette, 600).source
    expect(card).toContain(`fill:${palette.keyword};font-weight:600`)
    expect(card).toContain(`fill:${palette.number}`)
  }

  // A skin that names no keyword colour keeps upstream's: its accent.
  expect(codeSvg('const n = 42', 'ts', noir.palette, 600).source).toContain(`fill:${noir.palette.user};font-weight:600`)
})

test('the Copy control on a card is an icon, and is still named Copy', async ($, on) => {
  stubEngine(on)
  on('ui.copy', () => ({ value: { isCopied: true } }))
  await startDesktop($, on)

  const ui = await $.ui.mount({
    ...SITE,
    surface: 'desktop',
    component: 'AssistantMessage',
    requestId: 'm1',
    props: { text: 'Here:\n\n\`\`\`ts\nconst n = 42\n\`\`\`\n', isFirstOfReply: true },
  })
  const button = (await ui.find({ type: 'Button' })) as { props: { label?: string }; children?: readonly unknown[] } | undefined

  expect(button?.props.label).toBe('Copy')
  expect(button?.children).toEqual(['⧉'])
  await ui.unmount()
})

test('under our skins a desktop table is text with its own copies, and code keeps its card; an upstream skin keeps the table card', async ($, on) => {
  stubEngine(on)
  const copied: string[] = []
  on('ui.copy', ($, e) => {
    copied.push(e.text)
    return { value: { isCopied: true } }
  })
  await startDesktop($, on)
  const reply = (requestId: string) =>
    ({
      ...SITE,
      surface: 'desktop',
      component: 'AssistantMessage',
      requestId,
      props: { text: '| Open | What |\n|---|---|\n| https://a.example/x | Signs in |\n\n```ts\nconst a = 1\n```', isFirstOfReply: true },
    }) as const
  const svgs = async (ui: { findAll: (q: { type: string }) => Promise<unknown> }) => ((await ui.findAll({ type: 'Svg' })) as unknown[]).length

  await runSkin($, 'gruvbox')
  const stock = await $.ui.mount(reply('tt0'))
  expect(await svgs(stock), 'upstream: the table and the code are both cards').toBe(2)
  await stock.unmount()

  await runSkin($, 'ii-board')
  const ours = await $.ui.mount(reply('tt1'))
  expect(await svgs(ours), 'ours: only the code is a card').toBe(1)
  expect(await ours.find({ type: 'Text', text: /a\.example/ })).toBeDefined()
  await ours.press({ key: 'copy-0-row-0' })
  await ours.press({ key: 'copy-0-col-1' })
  await ours.press({ key: 'copy-0-link-0-0' })
  await ours.unmount()
  expect(copied).toEqual(['https://a.example/x\tSigns in', 'Signs in', 'https://a.example/x'])

  expect(resolveSkin('night-owl-plum', {})?.textTables).toBe(true)
  expect(resolveSkin('my-board', { 'my-board': { name: 'my-board', label: 'Mine', base: 'ii-board', palette: {}, spinner: [], done: [] } })?.textTables).toBe(true)
  expect(resolveSkin('gruvbox', {})?.textTables).toBeUndefined()
})

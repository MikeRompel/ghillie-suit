// Every change Ghillie Suit makes to a file upstream owns. rename.mjs applies them, so no upstream file is ever
// edited by hand: after merging upstream, take upstream's side of such a file and run the script again.
// scripts/ghillie/verify.mjs proves it: upstream's tree plus these patches must reproduce ours exactly.
//
// Two kinds:
//   { file, name, from, to }       one replacement: the text upstream has, and what it becomes.
//   { file, name, before, block }  text of our own, put in front of an anchor between two marker lines
//                                  (`ghillie:<name>` … `/ghillie:<name>`). Use this for anything added whole, such
//                                  as the README section: when the block's text changes, the marked block is
//                                  replaced in place.
// A patch whose anchor is gone, and whose own text is not there either, stops the script and names itself:
// upstream moved the line it hangs on, and that patch needs a person.
//
// To change a `from`/`to` patch that is already applied, put upstream's file back first
// (git show upstream/main:<file> > <file>) and run rename.mjs.

const README_SECTION = `# Ghillie Suit

A tracking fork of [Skins](https://github.com/hellosverre/claude-skins) by hellosverre (MIT). Everything Skins
draws, Ghillie Suit draws; upstream's README follows below, unchanged, and its commands (\`/skin …\`) are the same.
Where upstream's text below says to install, update or remove \`skins@hellosverre-mods\`, that is upstream's own
plugin: use the lines in this section instead, and do not install both.

What the fork adds:

- **Text tables.** Under our two skins a desktop table is a grid of text you can select, with a copy button on each
  row, each column and each link. Code keeps its card. Upstream's skins keep upstream's table card.
- **Filled cards.** Code, diff, table, shell, chart and math cards get the skin's surface colour behind them.
- **Two skins:** \`ii-board\` and \`night-owl-plum\`, both on plum cards, both keeping red, orange, yellow and green
  for statuses and using cool hues and hot pink for everything else. Under them a number in code, the path of a
  file the turn created or edited, and a decision node in a chart take a cool colour too (upstream uses warning
  yellow and success green there); upstream's own skins are drawn as upstream draws them.
- **A long word list** for the spinner and the turn footer (\`hooks/ghillie-words.ts\`). On the desktop, a skin
  that asks for it shows one of those words where the app would only say "Working"; a step that says what it is
  doing keeps saying it. The design tool takes up to 200 words a skin instead of 12.
- **plan-tax**, a companion mod in \`.mods/plan-tax/\`: context and plan limits as bars above the prompt.

Install both from this repository's marketplace, in place of Skins:

    claude plugin marketplace add MikeRompel/ghillie-suit
    claude plugin install ghillie-suit@ghillie-mods
    claude plugin install plan-tax@ghillie-mods

Skins you made, pins and settings in Skins do not carry over: each plugin has its own store.
For cloud sessions, add the same repository at claude.ai/customize/plugins (Add, then Add marketplace).

How the fork stays mergeable: upstream's files are renamed and patched by \`scripts/ghillie/rename.mjs\`, never by
hand; \`scripts/ghillie/verify.mjs\` checks that; \`scripts/ghillie/sync.ps1\` merges a new upstream release. The
design, plan and sync log are in \`docs/ghillie/\`.

---

`

export const PATCHES = [
  { file: 'README.md', name: 'fork section', before: '<h1 align="center">\n  <picture>', block: README_SECTION },
  {
    file: 'hooks/svg-kit.ts',
    name: 'card fill',
    from: '    `<g class="card"><g clip-path="url(#${clip})">${body}</g>`,',
    to:
      '    // Ghillie Suit: the skin’s surface colour behind the card’s content, so a card stands off the page.\n' +
      '    `<g class="card"><g clip-path="url(#${clip})"><rect width="${width}" height="${height}" fill="${palette.surface}"/>${body}</g>`,',
  },
  {
    file: 'hooks/svg-kit.ts',
    name: 'card fill note',
    from:
      '// card shell. Cards have no background of their own: the desktop draws an Svg as an\n' +
      '// image, so the page shows through, and bands are faint tints of the text colour.',
    to:
      '// card shell. Upstream cards have no background of their own; Ghillie Suit fills them with\n' +
      '// the skin’s surface colour (svgCard). Bands are faint tints of the text colour.',
  },
  {
    file: 'hooks/skin.ts',
    name: 'desktopWords on Skin',
    from: '  readonly ansi?: Palette\n}',
    to:
      '  readonly ansi?: Palette\n' +
      "  // Ghillie Suit: on the desktop, show one of this skin's spinner words where the app would only say `Working`.\n" +
      '  readonly desktopWords?: true\n}',
  },
  { file: 'hooks/custom.ts', name: 'word cap', from: 'const MAX_WORDS = 12', to: 'const MAX_WORDS = 200' },
  {
    file: 'hooks/custom.ts',
    name: 'made skins keep desktopWords',
    from: '    ...(base.ansi === undefined ? {} : { ansi: { ...base.ansi, ...made.palette } }),\n  }',
    to:
      '    ...(base.ansi === undefined ? {} : { ansi: { ...base.ansi, ...made.palette } }),\n' +
      '    ...(base.desktopWords === undefined ? {} : { desktopWords: base.desktopWords }),\n  }',
  },
  {
    file: 'hooks/designer.ts',
    name: 'spinner word cap',
    from: "spinner: { type: 'array', items: { type: 'string' }, maxItems: 12 }",
    to: "spinner: { type: 'array', items: { type: 'string' }, maxItems: 200 }",
  },
  {
    file: 'hooks/designer.ts',
    name: 'done word cap',
    from: "done: { type: 'array', items: { type: 'string' }, maxItems: 12 }",
    to: "done: { type: 'array', items: { type: 'string' }, maxItems: 200 }",
  },
  {
    file: 'hooks/themes/index.ts',
    name: 'our skins imported',
    before: "import type { Skin } from '../skin'",
    block: "import iiBoard from './ghillie-ii-board'\nimport nightOwlPlum from './ghillie-night-owl-plum'\n",
  },
  {
    file: 'hooks/themes/index.ts',
    name: 'our skins listed',
    from: '  terminal,\n]',
    to: "  terminal,\n  // Ghillie Suit's own, after upstream's so its order and default stand.\n  iiBoard,\n  nightOwlPlum,\n]",
  },
  {
    file: 'hooks/register.tsx',
    name: 'desktop spinner word',
    from: '        : desktopSpinnerRow(look, look.svg, e.props.mode, e.props.message ?? e.props.word)',
    to:
      '        : desktopSpinnerRow(\n' +
      '            look,\n' +
      '            look.svg,\n' +
      '            e.props.mode,\n' +
      "            // Ghillie Suit: on the desktop the word is the step's own description, or `Working` while the row has\n" +
      '            // nothing to say. A skin that asks for it puts one of its own words in place of that bare `Working`,\n' +
      "            // picked by the turn's start time so a turn keeps its word and the next turn draws another.\n" +
      '            e.props.message ??\n' +
      "              (active.skin.desktopWords && active.prefs.words !== 'claude' && e.props.word === 'Working'\n" +
      '                ? (pick(active.skin.spinner, String(await read($, startedAtom))) ?? e.props.word)\n' +
      '                : e.props.word),\n' +
      '          )',
  },
  {
    file: 'hooks/skin.ts',
    name: 'colours for what is not a status',
    from: "export type Palette = Readonly<Record<ColourSlot, string>> & { readonly border?: string }",
    to:
      '// Ghillie Suit: optional colours for things that are not statuses, so a skin can keep ok, warn and err for\n' +
      '// statuses alone: a number in code, a path this turn created or edited, a decision node in a chart. And one\n' +
      '// for a keyword in a code card, which upstream draws in the accent. A skin that leaves one out gets\n' +
      "// upstream's colour for it.\n" +
      'export type Palette = Readonly<Record<ColourSlot, string>> & {\n' +
      '  readonly border?: string\n' +
      '  readonly number?: string\n' +
      '  readonly keyword?: string\n' +
      '  readonly created?: string\n' +
      '  readonly edited?: string\n' +
      '  readonly decision?: string\n' +
      '}',
  },
  {
    file: 'hooks/svg-code.ts',
    name: 'number colour',
    from: '    number: palette.warn,',
    to: '    number: palette.number ?? palette.warn,',
  },
  {
    file: 'hooks/rows.tsx',
    name: 'touched path colour in rows',
    from: "touch === 'created' ? palette.ok : touch === 'edited' ? palette.warn : palette.muted",
    to: "touch === 'created' ? (palette.created ?? palette.ok) : touch === 'edited' ? (palette.edited ?? palette.warn) : palette.muted",
  },
  {
    file: 'hooks/prose.tsx',
    name: 'touched path colour in prose',
    from: "  return touch === 'created' ? 'ok' : touch === 'edited' ? 'warn' : 'read'",
    to:
      '  const { created, edited } = look.skin.palette\n\n' +
      "  return touch === 'created' ? (created === undefined ? 'ok' : 'created') : touch === 'edited' ? (edited === undefined ? 'warn' : 'edited') : 'read'",
  },
  {
    file: 'hooks/svg-chart.ts',
    name: 'decision node colour',
    from: '  const color = palette[SHAPE_SLOT[node.shape]]',
    to: "  const color = (node.shape === 'diamond' ? palette.decision : undefined) ?? palette[SHAPE_SLOT[node.shape]]",
  },
  {
    file: 'hooks/chart-rows.tsx',
    name: 'decision node colour in the terminal',
    from: '  const color = look.skin.palette[SHAPE_SLOT[shape]]',
    to: "  const color = (shape === 'diamond' ? look.skin.palette.decision : undefined) ?? look.skin.palette[SHAPE_SLOT[shape]]",
  },
  {
    // Upstream pins every built-in palette to exactly its slots. Ours carry the optional colours as well,
    // so the pin is kept for the slots and those are let through.
    file: 'tests/logic.test.ts',
    name: 'every-slot test allows the optional colours',
    from: '      expect(Object.keys(palette).sort()).toEqual([...slots].sort())',
    to:
      "      expect(Object.keys(palette).filter(key => !['number', 'keyword', 'created', 'edited', 'decision'].includes(key)).sort()).toEqual([...slots].sort())",
  },
  {
    file: 'hooks/svg-code.ts',
    name: 'keyword colour',
    from: '    keyword: palette.user,',
    to: '    keyword: palette.keyword ?? palette.user,',
  },
  {
    // The Copy control laid over a card: the icon, with Copy kept as the control's name.
    file: 'hooks/rows.tsx',
    name: 'copy icon on a card',
    from: '          <Button key={key} label="Copy" plain dimColor onPress={() => copy(text)} />',
    to:
      '          <Button key={key} label="Copy" plain dimColor onPress={() => copy(text)}>\n' +
      "            {'⧉'}\n" +
      '          </Button>',
  },
  {
    // The Copy control under a block. One that says more than Copy ("Copy as text", "copy reply") keeps its words.
    file: 'hooks/rows.tsx',
    name: 'copy icon under a block',
    from:
      '    <Box flexDirection="row" justifyContent="flex-end">\n' +
      '      <Button key={key} label={label} plain dimColor onPress={() => copy(text)} />',
    to:
      '    <Box flexDirection="row" justifyContent="flex-end">\n' +
      '      <Button key={key} label={label} plain dimColor onPress={() => copy(text)}>\n' +
      "        {label === 'Copy' ? '⧉' : label}\n" +
      '      </Button>',
  },
  // A desktop text table copies a row, a column or a link on its own.
  {
    file: "hooks/rows.tsx",
    name: "table copies 1",
    from: "const NATURAL_SHARE = 0.55\n\n// A grid of cells, so columns line up in the terminal's monospace and in the desktop\n// app's proportional font alike. `control`, such as a Copy button, sits on the frame's",
    to: "const NATURAL_SHARE = 0.55\n\n// The cells the row's own Copy button takes at the end of a desktop row.\nconst ROW_COPY = 3\n\n// A cell as the clipboard takes it: the text a reader sees, a link as its address.\nexport const plainCell = (cell: string): string =>\n  cell\n    .replace(/\\[([^\\]]*)\\]\\((https?:\\/\\/[^\\s)]+)\\)/g, (_, label: string, url: string) => (label === '' || label === url ? url : `${label} ${url}`))\n    .replace(/<(https?:\\/\\/[^\\s>]+)>/g, '$1')\n    .replace(/(\\*\\*|__|`)/g, '')\n    .split(/\\s+/)\n    .filter(Boolean)\n    .join(' ')\n\n// The addresses in a cell, each once, without the punctuation a sentence ends one on.\nexport const linksOf = (cell: string): string[] => [\n  ...new Set((cell.match(/https?:\\/\\/[^\\s<>()[\\]`|]+/g) ?? []).map(link => link.replace(/[.,;:!?*_'\"]+$/, ''))),\n]\n\n// A grid of cells, so columns line up in the terminal's monospace and in the desktop\n// app's proportional font alike. `control`, such as a Copy button, sits on the frame's",
  },
  {
    file: "hooks/rows.tsx",
    name: "table copies 2",
    from: "// full: unlike the desktop card, the terminal has no tooltip to read a cut cell by (#59).\nexport function tableRows(look: Look, table: Table, maxWidth: number, control?: ReturnType<Ui['Button']>, foldKey = 'fold-table') {\n  const { Box, Text } = look.ui\n  const rows = table.rows.slice(0, shownCount(look, foldKey, table.rows.length, FOLD_ROWS))\n  const { palette } = look.skin\n  const widths = columnWidths(table, maxWidth - 4, CELL_PAD * 2)\n  const natural = widths.reduce((sum, width) => sum + width + CELL_PAD * 2, 2)\n  const isFluid = natural > maxWidth * NATURAL_SHARE\n  // A fluid column grows from nothing, padding included, so its share counts the padding",
    to: "// full: unlike the desktop card, the terminal has no tooltip to read a cut cell by (#59).\nexport function tableRows(look: Look, table: Table, maxWidth: number, control?: ReturnType<Ui['Button']>, foldKey = 'fold-table') {\n  const { Box, Text, Button } = look.ui\n  // The desktop's grid carries its own copies: a column from its header, a row from its\n  // end, a link from under its cell. The terminal's grid is sized by the cell and keeps none.\n  const copy = look.surface === 'terminal' ? undefined : look.copy\n  const copyKey = foldKey.replace(/^fold/, 'copy')\n  const copyOf = (key: string, label: string, text: string, face = '⧉') =>\n    copy === undefined ? (\n      ''\n    ) : (\n      <Button key={`${copyKey}-${key}`} label={label} plain dimColor onPress={() => copy(text)}>\n        {face}\n      </Button>\n    )\n  const rows = table.rows.slice(0, shownCount(look, foldKey, table.rows.length, FOLD_ROWS))\n  const { palette } = look.skin\n  const widths = columnWidths(table, maxWidth - 4, CELL_PAD * 2)\n  const natural = widths.reduce((sum, width) => sum + width + CELL_PAD * 2, 2 + (copy === undefined ? 0 : ROW_COPY))\n  const isFluid = natural > maxWidth * NATURAL_SHARE\n  // A fluid column grows from nothing, padding included, so its share counts the padding",
  },
  {
    file: "hooks/rows.tsx",
    name: "table copies 3",
    from: "      ? { width: 0, flexGrow: (widths[i] ?? 0) + CELL_PAD * 2, flexShrink: 1 }\n      : { width: (widths[i] ?? 0) + CELL_PAD * 2, flexShrink: 0 }\n  const row = (cells: readonly string[], isHeader: boolean, band: string | undefined) => (\n    <Box flexDirection=\"row\" {...(band === undefined ? {} : { backgroundColor: band })}>\n      {cells.map((cell, i) => (",
    to: "      ? { width: 0, flexGrow: (widths[i] ?? 0) + CELL_PAD * 2, flexShrink: 1 }\n      : { width: (widths[i] ?? 0) + CELL_PAD * 2, flexShrink: 0 }\n  const row = (cells: readonly string[], isHeader: boolean, band: string | undefined, at = 0) => (\n    <Box flexDirection=\"row\" {...(band === undefined ? {} : { backgroundColor: band })}>\n      {cells.map((cell, i) => (",
  },
  {
    file: "hooks/rows.tsx",
    name: "table copies 4",
    from: "              </Text>\n            ))\n          ) : (\n            // The desktop's column is narrower than the width it reports and its font is",
    to: "              </Text>\n            ))\n          ) : isHeader && copy !== undefined ? (\n            <Box flexDirection=\"row\" gap={1}>\n              <Text color={palette.fg} bold wrap=\"wrap\">\n                {cell.split(/\\s+/).filter(Boolean).join(' ')}\n              </Text>\n              {copyOf(`col-${i}`, `Copy column ${plainCell(cell)}`, table.rows.map(each => plainCell(each[i] ?? '')).join('\\n'))}\n            </Box>\n          ) : (\n            // The desktop's column is narrower than the width it reports and its font is",
  },
  {
    file: "hooks/rows.tsx",
    name: "table copies 5",
    from: "            </Text>\n          )}\n        </Box>\n      ))}\n    </Box>\n  )",
    to: "            </Text>\n          )}\n          {isHeader ? '' : linksOf(cell).map((link, n) => copyOf(`link-${at}-${i}${n === 0 ? '' : `-${n}`}`, `Copy ${link}`, link, '⧉ link'))}\n        </Box>\n      ))}\n      {copy === undefined ? (\n        ''\n      ) : (\n        <Box width={ROW_COPY} flexShrink={0} justifyContent=\"flex-end\">\n          {isHeader ? '' : copyOf(`row-${at}`, `Copy row ${at + 1}`, cells.map(plainCell).join('\\t'))}\n        </Box>\n      )}\n    </Box>\n  )",
  },
  {
    file: "hooks/rows.tsx",
    name: "table copies 6",
    from: "    <Box flexDirection=\"column\" borderStyle=\"round\" borderColor={palette.muted}>\n      {row(table.header, true, palette.surface)}\n      {rows.map((cells, i) => row(cells, false, i % 2 === 1 ? palette.zebra : undefined))}\n    </Box>,\n    { control, box: { marginY: fold === '' ? 1 : 0, ...(isFluid ? { width: '100%' } : { alignSelf: 'flex-start' }) } },",
    to: "    <Box flexDirection=\"column\" borderStyle=\"round\" borderColor={palette.muted}>\n      {row(table.header, true, palette.surface)}\n      {rows.map((cells, i) => row(cells, false, i % 2 === 1 ? palette.zebra : undefined, i))}\n    </Box>,\n    { control, box: { marginY: fold === '' ? 1 : 0, ...(isFluid ? { width: '100%' } : { alignSelf: 'flex-start' }) } },",
  },
  {
    file: "tests/rows.test.tsx",
    name: "table copies test 1",
    from: "})\n\ntest('with tables as text a long desktop cell is drawn whole for the app to wrap, never cut with … (#105)', async ($, on) => {\n  stubEngine(on)",
    to: "})\n\ntest('with tables as text a desktop table copies a row, a column and a link on their own', async ($, on) => {\n  stubEngine(on)\n  const copied: string[] = []\n  on('ui.copy', ($, e) => {\n    copied.push(e.text)\n    return { value: { isCopied: true } }\n  })\n  await runSkin($, 'tables text')\n\n  const text = '| Open | What |\\n|---|---|\\n| https://a.example/x | **Signs** in |\\n| [Docs](https://b.example/y). | `ok` |'\n  const ui = await $.ui.mount({ ...SITE, surface: 'desktop', component: 'AssistantMessage', requestId: 'tc1', props: { text, isFirstOfReply: true } })\n  await ui.press({ key: 'copy-0-row-0' })\n  await ui.press({ key: 'copy-0-col-0' })\n  await ui.press({ key: 'copy-0-col-1' })\n  await ui.press({ key: 'copy-0-link-0-0' })\n  await ui.press({ key: 'copy-0-link-1-0' })\n  await ui.unmount()\n\n  expect(copied).toEqual([\n    'https://a.example/x\\tSigns in',\n    'https://a.example/x\\nDocs https://b.example/y.',\n    'Signs in\\nok',\n    'https://a.example/x',\n    'https://b.example/y',\n  ])\n\n  // The terminal's grid is sized by the cell and keeps only the frame's two copies.\n  const terminal = await $.ui.mount({ ...SITE, surface: 'terminal', component: 'AssistantMessage', requestId: 'tc2', props: { text, isFirstOfReply: true } })\n  expect(await terminal.find({ type: 'Button', key: 'copy-0-row-0' })).toBeUndefined()\n  await terminal.unmount()\n})\n\ntest('with tables as text a long desktop cell is drawn whole for the app to wrap, never cut with … (#105)', async ($, on) => {\n  stubEngine(on)",
  },
  // Under our skins a desktop table is text, not a card.
  {
    file: "hooks/skin.ts",
    name: "textTables on Skin",
    from: "  // Ghillie Suit: on the desktop, show one of this skin's spinner words where the app would only say `Working`.\n  readonly desktopWords?: true\n}\n",
    to: "  // Ghillie Suit: on the desktop, show one of this skin's spinner words where the app would only say `Working`.\n  readonly desktopWords?: true\n  // Ghillie Suit: under this skin a table is a grid of text the desktop can select and copy from, not a card.\n  readonly textTables?: true\n}\n",
  },
  {
    file: "hooks/custom.ts",
    name: "made skins keep textTables",
    from: "    ...(base.ansi === undefined ? {} : { ansi: { ...base.ansi, ...made.palette } }),\n    ...(base.desktopWords === undefined ? {} : { desktopWords: base.desktopWords }),\n  }\n}",
    to: "    ...(base.ansi === undefined ? {} : { ansi: { ...base.ansi, ...made.palette } }),\n    ...(base.desktopWords === undefined ? {} : { desktopWords: base.desktopWords }),\n    ...(base.textTables === undefined ? {} : { textTables: base.textTables }),\n  }\n}",
  },
  {
    file: "hooks/rows.tsx",
    name: "text tables under our skins",
    from: "  }\n\n  return Svg === undefined ? (\n    tableRows(look, segment, maxWidth, tableControls(look, `copy-${i}`, segment), `fold-${i}`)\n  ) : (",
    to: "  }\n\n  // Ghillie Suit: a skin with textTables keeps its tables as text; a phone still gets the card.\n  return Svg === undefined || (look.skin.textTables === true && look.surface !== 'mobile') ? (\n    tableRows(look, segment, maxWidth, tableControls(look, `copy-${i}`, segment), `fold-${i}`)\n  ) : (",
  },
]

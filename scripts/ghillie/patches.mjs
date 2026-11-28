// Every change Ghillie Suit makes to a file upstream owns, as an anchored replacement. rename.mjs applies them, so
// no upstream file is ever edited by hand: after merging upstream, take upstream's side of such a file and run the
// script again. A patch whose `from` is no longer in the file (and whose `to` is not there either) fails loudly,
// naming itself: upstream moved the anchor, and that patch needs a person.
//
// Each patch: the file, a short name, the text upstream has (`from`), and what it becomes (`to`).
// To change a patch that is already applied, put upstream's file back first (git show upstream/main:<file> > <file>)
// and run rename.mjs: a patch whose new text contains its old text would otherwise be applied a second time.

const README_SECTION = `# Ghillie Suit

A tracking fork of [Skins](https://github.com/hellosverre/claude-skins) by hellosverre (MIT). Everything Skins
draws, Ghillie Suit draws; upstream's README follows below, unchanged, and its commands (\`/skin …\`) are the same.

What the fork adds:

- **Filled cards.** Code, diff, table, shell, chart and math cards get the skin's surface colour behind them.
- **Two skins:** \`ii-board\` and \`night-owl-plum\`, both on plum cards, both keeping red, orange, yellow and green
  for statuses and using cool hues and hot pink for everything else.
- **A long word list** for the spinner and the turn footer (\`hooks/ghillie-words.ts\`), shown beside the desktop
  spinner too for skins that ask for it. The design tool takes up to 200 words a skin instead of 12.
- **plan-tax**, a companion mod in \`.mods/plan-tax/\`: context and plan limits as bars above the prompt.

Install both from this repository's marketplace, in place of Skins:

    claude plugin marketplace add MikeRompel/ghillie-suit
    claude plugin install ghillie-suit@ghillie-mods
    claude plugin install plan-tax@ghillie-mods

For cloud sessions, add the same repository at claude.ai/customize/plugins (Add, then Add marketplace).

How the fork stays mergeable: upstream's files are renamed by \`scripts/ghillie/rename.mjs\`, never by hand, and
\`scripts/ghillie/sync.ps1\` merges a new upstream release. The design, plan and sync log are in \`docs/ghillie/\`.

---

`

export const PATCHES = [
  {
    file: 'README.md',
    name: 'fork section',
    from: '<h1 align="center">\n  <picture>',
    to: README_SECTION + '<h1 align="center">\n  <picture>',
  },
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
      "  // Ghillie Suit: on the desktop, show this skin's spinner word where a step has no description of its own.\n" +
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
    from: "import type { Skin } from '../skin'",
    to: "import iiBoard from './ghillie-ii-board'\nimport nightOwlPlum from './ghillie-night-owl-plum'\nimport type { Skin } from '../skin'",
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
      '            // Ghillie Suit: a skin that asks for it shows its own word where the step has no description.\n' +
      "            e.props.message ?? (active.skin.desktopWords && active.prefs.words !== 'claude' ? (pick(active.skin.spinner, e.props.word) ?? e.props.word) : e.props.word),\n" +
      '          )',
  },
]

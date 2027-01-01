import { DONE, SPINNER } from '../ghillie-words'
import type { Skin } from '../skin'

// Ghillie Suit's default look: the II Project status board's dark palette, on plum cards.
// Colour rules (docs/ghillie/design.md): green, yellow and red are statuses only; tool kinds and the accent
// are cool hues, their tints, or hot pink.
const skin: Skin = {
  name: 'ii-board',
  label: 'II Board',
  palette: {
    read: '#7aa2ff',
    write: '#8892cd',
    run: '#e876a0',
    search: '#b794f6',
    web: '#66b8b0',
    mcp: '#c4b5fd',
    other: '#94a3b8',
    user: '#7aa2ff',
    fg: '#e6e9ef',
    muted: '#9aa4b5',
    surface: '#1f1630',
    zebra: '#180f27',
    ok: '#4ade80',
    err: '#f87171',
    warn: '#facc15',
    // Not statuses, so not status colours: a number in code, a path this turn created or edited, a decision node.
    number: '#e876a0',
    // A keyword in a code card: lighter and brighter than the accent, so it reads on plum.
    keyword: '#9cc4ff',
    created: '#66b8b0',
    edited: '#8892cd',
    decision: '#b794f6',
  },
  spinner: SPINNER,
  done: DONE,
  desktopWords: true,
  textTables: true,
}

export default skin

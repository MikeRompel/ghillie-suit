import { DONE, SPINNER } from '../ghillie-words'
import type { Skin } from '../skin'
import nightOwl from './night-owl'

// Night Owl's text and accent on plum cards, with its tool kinds moved onto its own cool hues so that
// orange, yellow and green are left for statuses (docs/ghillie/design.md, colour rules).
const skin: Skin = {
  name: 'night-owl-plum',
  label: 'Night Owl Plum',
  palette: {
    ...nightOwl.palette,
    read: '#7fdbca',
    write: '#82aaff',
    run: '#ff8bc0',
    search: '#c792ea',
    web: '#82aaff',
    mcp: '#7fdbca',
    other: '#d6deeb',
    surface: '#1f1630',
    zebra: '#180f27',
    ok: '#addb67',
    err: '#ef5350',
    warn: '#ffeb95',
    // Not statuses, so not status colours: a number in code, a path this turn created or edited, a decision node.
    number: '#ff8bc0',
    // A keyword in a code card: lighter and brighter than the accent, so it reads on plum.
    keyword: '#a8c8ff',
    created: '#7fdbca',
    edited: '#82aaff',
    decision: '#c792ea',
  },
  spinner: SPINNER,
  done: DONE,
  desktopWords: true,
  textTables: true,
}

export default skin

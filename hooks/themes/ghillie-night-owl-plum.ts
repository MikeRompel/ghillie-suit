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
  },
  spinner: SPINNER,
  done: DONE,
  desktopWords: true,
}

export default skin

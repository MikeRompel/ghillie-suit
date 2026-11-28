// What Ghillie Suit adds to upstream Skins. Upstream's own suites sit beside this file, untouched.
import { expect, test } from 'claude-code/testing'

import { svgCard } from '../hooks/svg-kit'
import noir from '../hooks/themes/noir'

test('a card is filled with the skin’s surface colour, behind its content and inside its corners', () => {
  const card = svgCard(100, 40, noir.palette, '', '<text>body</text>')

  // The fill is the first thing in the clipped group, so the body draws over it and the corners stay round.
  expect(card).toContain(`<g clip-path="url(#corners-100x40)"><rect width="100" height="40" fill="${noir.palette.surface}"/><text>body</text></g>`)
  // The hairline outline is still drawn last, over the fill's edge.
  expect(card).toMatch(/fill="none" stroke="[^"]+" stroke-opacity="\.16"\/><\/g><\/svg>$/)
})

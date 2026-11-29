// Tests for the rename script: node --test scripts/ghillie/
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(here, 'rename.mjs')

/** A small tree with one place for each rule to act on, shaped like upstream's. */
function fixture(overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ghillie-rename-'))
  const files = {
    '.claude-plugin/plugin.json': '{\n  "name": "skins",\n  "version": "0.5.16",\n  "description": "Skins for Claude Code"\n}\n',
    '.claude-plugin/marketplace.json': '{ "name": "hellosverre-mods", "plugins": [{ "name": "skins", "source": "./" }] }\n',
    'scripts/ghillie/marketplace.json': '{ "name": "ghillie-mods", "plugins": [{ "name": "ghillie-suit", "source": "./" }] }\n',
    'scripts/ghillie/release.json': '{ "n": 3 }\n',
    'hooks/register.tsx': "const prefsAtom = atom({ plugin: 'skins', key: 'prefs' } as const, 1)\nconst DESIGN = `mcp__skins__${name}`\nconst MATCH = /^mcp__skins__design$/\n// skins draws the reply\n",
    'hooks/updates.ts': "export const LATEST_URL = 'https://raw.githubusercontent.com/hellosverre/claude-skins/main/.claude-plugin/plugin.json'\nconst PLUGIN_ID = 'skins@hellosverre-mods'\n",
    'hooks/themes/index.ts': 'export const SKINS = []\n',
    'hooks/themes/noir.ts': 'export default {}\n',
    'hooks/themes/ghillie-a.ts': 'export default {}\n',
    'hooks/themes/ghillie-b.ts': 'export default {}\n',
    'tests/logic.test.ts': "test('count', () => {\n  expect(SKINS.length).toBe(16)\n})\n",
    'tests/rows.test.tsx': "const SITE = { plugin: 'skins', viewport: {} } as const\non('tool.register', () => ({ value: { tool: 'mcp__skins__design' } }))\n",
    'bench/render.bench.tsx': "const SITE = { plugin: 'skins' }\n",
    'skills/skin-designer/SKILL.md': 'Call `mcp__skins__design` with action show.\n',
    'types/index.d.ts': "declare module 'claude-code' {\n  interface EngineInterface {\n    skins: {\n      markdown: () => void\n    }\n  }\n\n  interface PluginState {\n    skins: {\n      prefs: number\n    }\n  }\n}\n",
    ...overrides,
  }
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) continue
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
  }
  return root
}
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')

test('every rule lands, and only where it should', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture()
  const { changed } = rename(root, { patches: [] })

  const plugin = JSON.parse(read(root, '.claude-plugin/plugin.json'))
  assert.equal(plugin.name, 'ghillie-suit')
  assert.equal(plugin.version, '0.5.16-ghillie.3')
  assert.equal(plugin.description, 'Skins for Claude Code')

  const register = read(root, 'hooks/register.tsx')
  assert.match(register, /plugin: 'ghillie-suit', key: 'prefs'/)
  assert.match(register, /`mcp__ghillie-suit__\$\{name\}`/)
  assert.match(register, /\^mcp__ghillie-suit__design\$/)
  assert.match(register, /\/\/ skins draws the reply/, 'prose mentioning skins is left alone')

  const updates = read(root, 'hooks/updates.ts')
  assert.match(updates, /githubusercontent\.com\/MikeRompel\/ghillie-suit\/main\/\.claude-plugin\/plugin\.json/)
  assert.match(updates, /'skins@hellosverre-mods'/, 'the notice text and id are upstream\'s; tests pin them')

  assert.match(read(root, 'tests/logic.test.ts'), /expect\(SKINS\.length\)\.toBe\(3\)/, 'one per theme file, index.ts aside')
  const rows = read(root, 'tests/rows.test.tsx')
  assert.match(rows, /plugin: 'ghillie-suit'/)
  assert.match(rows, /tool: 'mcp__ghillie-suit__design'/)
  assert.match(read(root, 'bench/render.bench.tsx'), /plugin: 'ghillie-suit'/)
  assert.match(read(root, 'skills/skin-designer/SKILL.md'), /mcp__ghillie-suit__design/)

  const types = read(root, 'types/index.d.ts')
  assert.match(types, /interface EngineInterface \{\n    skins: \{/, 'the $.skins noun keeps its name')
  assert.match(types, /interface PluginState \{\n    'ghillie-suit': \{/)

  assert.equal(JSON.parse(read(root, '.claude-plugin/marketplace.json')).name, 'ghillie-mods')
  assert.deepEqual(
    [...changed].sort(),
    ['.claude-plugin/marketplace.json', '.claude-plugin/plugin.json', 'bench/render.bench.tsx', 'hooks/register.tsx', 'hooks/updates.ts', 'skills/skin-designer/SKILL.md', 'tests/logic.test.ts', 'tests/rows.test.tsx', 'types/index.d.ts'],
  )
})

test('a second run changes nothing, and --check agrees', async () => {
  const { rename, ship } = await import('./rename.mjs')
  const root = fixture()
  rename(root, { patches: [] })
  ship(root)
  const before = read(root, 'hooks/register.tsx') + read(root, '.claude-plugin/plugin.json') + read(root, 'types/index.d.ts')
  assert.deepEqual(rename(root, { patches: [] }).changed, [])
  assert.equal(read(root, 'hooks/register.tsx') + read(root, '.claude-plugin/plugin.json') + read(root, 'types/index.d.ts'), before)
  execFileSync(process.execPath, [SCRIPT, '--check', '--no-patches', '--root', root])
})

test('--check on an un-renamed tree changes nothing and exits 1, naming the files', () => {
  const root = fixture()
  const run = spawnSync(process.execPath, [SCRIPT, '--check', '--no-patches', '--root', root], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stdout + run.stderr, /hooks\/register\.tsx/)
  assert.match(read(root, 'hooks/register.tsx'), /plugin: 'skins'/)
})

test('a new release number moves an already renamed version', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture()
  rename(root, { patches: [] })
  writeFileSync(join(root, 'scripts/ghillie/release.json'), '{ "n": 4 }\n')
  assert.deepEqual(rename(root, { patches: [] }).changed, ['.claude-plugin/plugin.json'])
  assert.equal(JSON.parse(read(root, '.claude-plugin/plugin.json')).version, '0.5.16-ghillie.4')
})

test('an anchor upstream moved fails loudly, naming the rule and the file', async () => {
  const { rename } = await import('./rename.mjs')
  const noState = fixture({ 'types/index.d.ts': "declare module 'claude-code' {\n  interface EngineInterface {\n    skins: {}\n  }\n}\n" })
  assert.throws(() => rename(noState, { patches: [] }), /state key: anchor missing in types\/index\.d\.ts/)
  const noCount = fixture({ 'tests/logic.test.ts': "test('count', () => {})\n" })
  assert.throws(() => rename(noCount, { patches: [] }), /skin count: anchor missing in tests\/logic\.test\.ts/)
  const noUrl = fixture({ 'hooks/updates.ts': 'export const LATEST_URL = "elsewhere"\n' })
  assert.throws(() => rename(noUrl, { patches: [] }), /update url: anchor missing in hooks\/updates\.ts/)
})

test('patches: applied once from upstream\'s text, skipped when already there, loud when the anchor moved', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture({ 'hooks/svg-kit.ts': 'const a = 1\nconst shell = `<g>${body}</g>`\n' })
  const patches = [{ file: 'hooks/svg-kit.ts', name: 'card fill', from: '`<g>${body}</g>`', to: '`<g><rect/>${body}</g>`' }]

  assert.ok(rename(root, { patches }).changed.includes('hooks/svg-kit.ts'))
  assert.match(read(root, 'hooks/svg-kit.ts'), /<g><rect\/>\$\{body\}<\/g>/)
  assert.deepEqual(rename(root, { patches }).changed, [], 'a second run finds its own text and leaves it')

  // Upstream rewrote the line: neither text is there.
  writeFileSync(join(root, 'hooks/svg-kit.ts'), 'const shell = somethingElse()\n')
  assert.throws(() => rename(root, { patches }), /patch "card fill": anchor missing in hooks\/svg-kit\.ts/)
  // Upstream removed the file.
  const gone = [{ file: 'hooks/no-such-file.ts', name: 'lost', from: 'a', to: 'b' }]
  assert.throws(() => rename(root, { patches: gone }), /patch "lost": hooks\/no-such-file\.ts is missing/)
})

test('a patch whose new text contains its old text is still applied only once', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture({ 'README.md': '<h1>skins</h1>\n' })
  const patches = [{ file: 'README.md', name: 'fork section', from: '<h1>skins</h1>', to: '# Ghillie Suit\n\n<h1>skins</h1>' }]
  rename(root, { patches })
  rename(root, { patches })
  assert.equal(read(root, 'README.md'), '# Ghillie Suit\n\n<h1>skins</h1>\n')
})

test('a block patch goes in once before its anchor, and is replaced in place when its text changes', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture({ 'README.md': '<h1>skins</h1>\nrest\n', 'hooks/themes/index.ts': "import type { Skin } from '../skin'\nexport const SKINS = []\n" })
  const v1 = [
    { file: 'README.md', name: 'fork section', before: '<h1>skins</h1>', block: '# Ghillie Suit\n\nfirst wording\n\n' },
    { file: 'hooks/themes/index.ts', name: 'our skins imported', before: "import type { Skin } from '../skin'", block: "import iiBoard from './ghillie-ii-board'\n" },
  ]
  rename(root, { patches: v1 })
  assert.deepEqual(rename(root, { patches: v1 }).changed, [])
  assert.equal(read(root, 'README.md'), '<!-- ghillie:fork section -->\n# Ghillie Suit\n\nfirst wording\n\n<!-- /ghillie:fork section -->\n<h1>skins</h1>\nrest\n')
  assert.equal(read(root, 'hooks/themes/index.ts'), "// ghillie:our skins imported\nimport iiBoard from './ghillie-ii-board'\n// /ghillie:our skins imported\nimport type { Skin } from '../skin'\nexport const SKINS = []\n")

  // The wording changes: the old block is replaced, not stacked under the new one.
  const v2 = [{ ...v1[0], block: '# Ghillie Suit\n\nsecond wording\n\n' }]
  assert.deepEqual(rename(root, { patches: v2 }).changed, ['README.md'])
  const readme = read(root, 'README.md')
  assert.equal(readme.split('# Ghillie Suit').length - 1, 1)
  assert.match(readme, /second wording/)
  assert.doesNotMatch(readme, /first wording/)
  assert.match(readme, /<!-- \/ghillie:fork section -->\n<h1>skins<\/h1>\nrest\n$/)

  // Neither the block nor its anchor: upstream moved the place it hangs on.
  writeFileSync(join(root, 'README.md'), 'a different readme\n')
  assert.throws(() => rename(root, { patches: v2 }), /patch "fork section": anchor missing in README\.md/)
})

test('replacement text is taken literally, dollar signs and all', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture({ 'hooks/svg-kit.ts': 'const a = OLD\n' })
  rename(root, { patches: [{ file: 'hooks/svg-kit.ts', name: 'dollars', from: 'OLD', to: "`${x}` + '$&' + '$1' + \"$'\"" }] })
  assert.equal(read(root, 'hooks/svg-kit.ts'), "const a = `${x}` + '$&' + '$1' + \"$'\"\n")
})

test('verify: a renamed tree is exactly upstream plus the script; a hand edit to an upstream file is named', async () => {
  const { rename } = await import('./rename.mjs')
  const { verify } = await import('./verify.mjs')
  const root = fixture()
  const git = (...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: root })
  git('init', '--quiet')
  git('add', '-A')
  git('commit', '--quiet', '-m', 'upstream')
  git('tag', 'pretend-upstream')
  rename(root, { patches: [] })
  git('add', '-A')
  git('commit', '--quiet', '-m', 'ours')

  assert.deepEqual(verify(root, { ref: 'pretend-upstream', patches: [] }).differing, [])

  // Someone edits an upstream file directly instead of adding a patch.
  writeFileSync(join(root, 'hooks/register.tsx'), read(root, 'hooks/register.tsx') + '// a quick tweak\n')
  assert.deepEqual(verify(root, { ref: 'pretend-upstream', patches: [] }).differing, ['hooks/register.tsx'])
})

test('ship: the plugin is installed from a copy of its own files under .mods/ghillie-suit, kept exact', async () => {
  const { rename, ship } = await import('./rename.mjs')
  const root = fixture({
    LICENSE: 'MIT\n',
    'docs/demo.gif': 'five megabytes of picture',
    'hooks/vendor/lib.js': 'export {}\n',
    // Left over from an earlier run: a file the plugin no longer has, and types the engine laid in.
    '.mods/ghillie-suit/hooks/gone.ts': 'stale\n',
    '.mods/ghillie-suit/.claude-plugin/types/claude-code/index.d.ts': 'laid by the engine\n',
    '.mods/plan-tax/README.md': 'another plugin\n',
  })
  rename(root, { patches: [] })
  const { changed } = ship(root)

  // What a session loads is there, byte for byte, renamed like the root.
  for (const rel of ['.claude-plugin/plugin.json', 'hooks/register.tsx', 'hooks/vendor/lib.js', 'hooks/themes/noir.ts', 'skills/skin-designer/SKILL.md', 'types/index.d.ts', 'LICENSE']) {
    assert.equal(read(root, `.mods/ghillie-suit/${rel}`), read(root, rel), rel)
  }
  assert.equal(JSON.parse(read(root, '.mods/ghillie-suit/.claude-plugin/plugin.json')).name, 'ghillie-suit')
  assert.match(read(root, '.mods/ghillie-suit/README.md'), /generated/i)
  assert.ok(changed.includes('.mods/ghillie-suit/hooks/register.tsx'))

  // What a session does not load is not: tests, the bench, the demo picture, the marketplace file, the scripts.
  for (const rel of ['tests', 'bench', 'docs', 'scripts', '.claude-plugin/marketplace.json', 'hooks/gone.ts']) {
    assert.equal(existsSync(join(root, '.mods/ghillie-suit', rel)), false, rel)
  }
  // The engine's own type files in the copy, and the plugin beside it, are not ours to touch.
  assert.equal(read(root, '.mods/ghillie-suit/.claude-plugin/types/claude-code/index.d.ts'), 'laid by the engine\n')
  assert.equal(read(root, '.mods/plan-tax/README.md'), 'another plugin\n')

  // A second run changes nothing; a change at the root, or a hand edit of the copy, is named by --check and not written.
  assert.deepEqual(ship(root).changed, [])
  writeFileSync(join(root, 'hooks/register.tsx'), read(root, 'hooks/register.tsx') + '// more\n')
  writeFileSync(join(root, '.mods/ghillie-suit/LICENSE'), 'edited by hand\n')
  assert.deepEqual(ship(root, { check: true }).changed.sort(), ['.mods/ghillie-suit/LICENSE', '.mods/ghillie-suit/hooks/register.tsx'])
  assert.equal(read(root, '.mods/ghillie-suit/LICENSE'), 'edited by hand\n')
})

test('the command line ships the copy too, and --check fails while it is stale', () => {
  const root = fixture({ LICENSE: 'MIT\n' })
  execFileSync(process.execPath, [SCRIPT, '--root', root, '--no-patches'])
  assert.equal(read(root, '.mods/ghillie-suit/LICENSE'), 'MIT\n')
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', root, '--no-patches', '--check']).status, 0)
  writeFileSync(join(root, 'LICENSE'), 'MIT, amended\n')
  const stale = spawnSync(process.execPath, [SCRIPT, '--root', root, '--no-patches', '--check'])
  assert.equal(stale.status, 1)
  assert.match(stale.stdout.toString(), /\.mods\/ghillie-suit\/LICENSE/)
})

// Tests for the rename script: node --test scripts/ghillie/
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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
  const { changed } = rename(root)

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
  const { rename } = await import('./rename.mjs')
  const root = fixture()
  rename(root)
  const before = read(root, 'hooks/register.tsx') + read(root, '.claude-plugin/plugin.json') + read(root, 'types/index.d.ts')
  assert.deepEqual(rename(root).changed, [])
  assert.equal(read(root, 'hooks/register.tsx') + read(root, '.claude-plugin/plugin.json') + read(root, 'types/index.d.ts'), before)
  execFileSync(process.execPath, [SCRIPT, '--check', '--root', root])
})

test('--check on an un-renamed tree changes nothing and exits 1, naming the files', () => {
  const root = fixture()
  const run = spawnSync(process.execPath, [SCRIPT, '--check', '--root', root], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stdout + run.stderr, /hooks\/register\.tsx/)
  assert.match(read(root, 'hooks/register.tsx'), /plugin: 'skins'/)
})

test('a new release number moves an already renamed version', async () => {
  const { rename } = await import('./rename.mjs')
  const root = fixture()
  rename(root)
  writeFileSync(join(root, 'scripts/ghillie/release.json'), '{ "n": 4 }\n')
  assert.deepEqual(rename(root).changed, ['.claude-plugin/plugin.json'])
  assert.equal(JSON.parse(read(root, '.claude-plugin/plugin.json')).version, '0.5.16-ghillie.4')
})

test('an anchor upstream moved fails loudly, naming the rule and the file', async () => {
  const { rename } = await import('./rename.mjs')
  const noState = fixture({ 'types/index.d.ts': "declare module 'claude-code' {\n  interface EngineInterface {\n    skins: {}\n  }\n}\n" })
  assert.throws(() => rename(noState), /state key: anchor missing in types\/index\.d\.ts/)
  const noCount = fixture({ 'tests/logic.test.ts': "test('count', () => {})\n" })
  assert.throws(() => rename(noCount), /skin count: anchor missing in tests\/logic\.test\.ts/)
  const noUrl = fixture({ 'hooks/updates.ts': 'export const LATEST_URL = "elsewhere"\n' })
  assert.throws(() => rename(noUrl), /update url: anchor missing in hooks\/updates\.ts/)
})

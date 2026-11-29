#!/usr/bin/env node
// Turns upstream's tree (the plugin `skins`) into ours (the plugin `ghillie-suit`), and can be run again at any
// time: a second run changes nothing. It also applies every change we make to upstream's own files (patches.mjs).
// Upstream's files are never edited by hand, so after merging upstream a conflict in one of them is resolved by
// taking upstream's side and running this again.
//
//   node scripts/ghillie/rename.mjs            apply
//   node scripts/ghillie/rename.mjs --check    change nothing; exit 1 and list the files that would change
//   node scripts/ghillie/rename.mjs --root DIR act on another tree (the tests do; --no-patches skips rule 8)
//
// What it leaves alone, on purpose: the /skin command, the `$.skins` noun other mods call, prose that says
// "skins", and upstream's update notice and its id (its tests pin them; with our version suffix its check never fires).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PATCHES } from './patches.mjs'

const NAME = 'ghillie-suit'
const UPSTREAM_URL = 'hellosverre/claude-skins/main/.claude-plugin/plugin.json'
const OUR_URL = 'MikeRompel/ghillie-suit/main/.claude-plugin/plugin.json'

/** Every file under `dir` (relative to `root`, forward slashes) whose name ends with one of `exts`. */
function walk(root, dir, exts) {
  const base = join(root, dir)
  if (!existsSync(base)) return []
  const out = []
  for (const entry of readdirSync(base)) {
    if (entry === 'node_modules' || entry === '.git') continue
    const rel = `${dir}/${entry}`
    if (statSync(join(root, rel)).isDirectory()) out.push(...walk(root, rel, exts))
    else if (exts.some(ext => entry.endsWith(ext))) out.push(rel)
  }
  return out
}

/**
 * A block of our own in front of an anchor, between two marker lines. Already there: replaced in place, so the
 * block's text can change. Not there: inserted before the anchor. Neither markers nor anchor: upstream moved it.
 */
function applyBlock(s, patch) {
  const markdown = patch.file.endsWith('.md')
  const open = markdown ? `<!-- ghillie:${patch.name} -->` : `// ghillie:${patch.name}`
  const close = markdown ? `<!-- /ghillie:${patch.name} -->` : `// /ghillie:${patch.name}`
  const wrapped = `${open}\n${patch.block}${patch.block.endsWith('\n') ? '' : '\n'}${close}\n`
  const at = s.indexOf(open)
  const end = s.indexOf(close, at)
  if (at >= 0 && end > at) {
    const rest = s.slice(end + close.length)
    return s.slice(0, at) + wrapped + (rest.startsWith('\n') ? rest.slice(1) : rest)
  }
  if (!s.includes(patch.before)) throw new Error(`patch "${patch.name}": anchor missing in ${patch.file}`)
  return s.replace(patch.before, () => wrapped + patch.before)
}

/**
 * Applies every rule under `root`. Returns the files it changed (or, with `check`, would change).
 * Throws when a file a rule must act on has neither upstream's text nor ours: upstream moved the anchor.
 */
export function rename(root, { check = false, patches = PATCHES } = {}) {
  const changed = []
  const missing = (rule, rel) => new Error(`${rule}: anchor missing in ${rel}`)
  const edit = (rel, fn) => {
    const path = join(root, rel)
    if (!existsSync(path)) return
    const before = readFileSync(path, 'utf8')
    const after = fn(before)
    if (after !== before) {
      // Two rules may act on one file; it is listed once.
      if (!changed.includes(rel)) changed.push(rel)
      if (!check) writeFileSync(path, after)
    }
  }

  // 1. The plugin's name, and our release suffix on upstream's version.
  const release = JSON.parse(readFileSync(join(root, 'scripts/ghillie/release.json'), 'utf8')).n
  edit('.claude-plugin/plugin.json', s => {
    if (!/"name": "(skins|ghillie-suit)"/.test(s)) throw missing('plugin name', '.claude-plugin/plugin.json')
    if (!/"version": "\d+\.\d+\.\d+(-ghillie\.\d+)?"/.test(s)) throw missing('version', '.claude-plugin/plugin.json')
    return s.replace('"name": "skins"', `"name": "${NAME}"`).replace(/("version": "\d+\.\d+\.\d+)(-ghillie\.\d+)?"/, `$1-ghillie.${release}"`)
  })

  // 2. Session state is keyed by the plugin's name: the atoms, and the tests' mount sites.
  for (const rel of [...walk(root, 'hooks', ['.ts', '.tsx']), ...walk(root, 'tests', ['.ts', '.tsx']), ...walk(root, 'bench', ['.ts', '.tsx'])]) {
    edit(rel, s => s.split("plugin: 'skins'").join(`plugin: '${NAME}'`))
  }

  // 3. The state contract's key. The `skins` noun on EngineInterface, in the same file, stays.
  edit('types/index.d.ts', s => {
    if (!/interface PluginState \{\s*\n\s*('ghillie-suit'|skins):/.test(s)) throw missing('state key', 'types/index.d.ts')
    return s.replace(/(interface PluginState \{\s*\n\s*)skins:/, `$1'${NAME}':`)
  })

  // 4. A tool a plugin registers is named after the plugin.
  for (const rel of [...walk(root, 'hooks', ['.ts', '.tsx']), ...walk(root, 'tests', ['.ts', '.tsx']), ...walk(root, 'skills', ['.md'])]) {
    edit(rel, s => s.split('mcp__skins__').join(`mcp__${NAME}__`))
  }

  // 5. The daily update check reads our repository, not upstream's.
  edit('hooks/updates.ts', s => {
    if (!s.includes(UPSTREAM_URL) && !s.includes(OUR_URL)) throw missing('update url', 'hooks/updates.ts')
    return s.split(UPSTREAM_URL).join(OUR_URL)
  })

  // 6. The marketplace file is ours outright.
  const marketplace = readFileSync(join(root, 'scripts/ghillie/marketplace.json'), 'utf8')
  edit('.claude-plugin/marketplace.json', () => marketplace)

  // 7. Upstream's test pins how many skins ship; ours are extra files beside its own.
  const skins = walk(root, 'hooks/themes', ['.ts']).filter(rel => !rel.endsWith('/index.ts')).length
  edit('tests/logic.test.ts', s => {
    if (!/expect\(SKINS\.length\)\.toBe\(\d+\)/.test(s)) throw missing('skin count', 'tests/logic.test.ts')
    return s.replace(/expect\(SKINS\.length\)\.toBe\(\d+\)/, `expect(SKINS.length).toBe(${skins})`)
  })

  // 8. Our changes to upstream's own files (patches.mjs): a replacement, or a marked block of our own.
  for (const patch of patches) {
    if (!existsSync(join(root, patch.file))) throw new Error(`patch "${patch.name}": ${patch.file} is missing`)
    edit(patch.file, s => {
      if (patch.block !== undefined) return applyBlock(s, patch)
      if (s.includes(patch.to)) return s
      if (!s.includes(patch.from)) throw new Error(`patch "${patch.name}": anchor missing in ${patch.file}`)
      // A function, so `$&`, `$1` and the like in our text stay as written.
      return s.replace(patch.from, () => patch.to)
    })
  }

  return { changed }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const at = args.indexOf('--root')
  const root = at >= 0 ? args[at + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const { changed } = rename(root, args.includes('--no-patches') ? { check, patches: [] } : { check })
  if (changed.length === 0) {
    console.log('rename: nothing to change')
  } else {
    console.log(`rename: ${check ? 'would change' : 'changed'} ${changed.length} file(s)`)
    for (const rel of changed) console.log('  ' + rel)
    if (check) process.exit(1)
  }
}

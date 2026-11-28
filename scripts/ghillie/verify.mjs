#!/usr/bin/env node
// Proves that no file upstream owns was edited by hand. It rebuilds upstream's tree at the commit we last merged,
// runs rename.mjs over it (the rename and every patch), and compares the result with this tree, file by file, for
// every file upstream has. Any difference is a change that lives nowhere but the working tree: the next sync would
// lose it. Make it a patch in patches.mjs instead.
//
//   node scripts/ghillie/verify.mjs               against upstream/main
//   node scripts/ghillie/verify.mjs --ref <ref>   against another ref (a rehearsal, or right after a merge)
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PATCHES } from './patches.mjs'
import { rename } from './rename.mjs'

/**
 * Returns the files upstream has whose content here is not exactly "upstream's, renamed and patched".
 * `ref` is what we track; the comparison is against the commit of it that is already merged into HEAD.
 */
export function verify(root, { ref = 'upstream/main', patches = PATCHES } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28 })
  const base = git('merge-base', 'HEAD', ref).toString().trim()
  const files = git('ls-tree', '-r', '--name-only', '-z', base).toString().split('\0').filter(Boolean)

  // Upstream's tree, as committed.
  const scratch = mkdtempSync(join(tmpdir(), 'ghillie-verify-'))
  for (const rel of files) {
    mkdirSync(dirname(join(scratch, rel)), { recursive: true })
    writeFileSync(join(scratch, rel), git('show', `${base}:${rel}`))
  }
  // What rename.mjs reads of ours: its own settings, and our skin files (it counts them).
  cpSync(join(root, 'scripts/ghillie/marketplace.json'), join(scratch, 'scripts/ghillie/marketplace.json'), { recursive: true })
  cpSync(join(root, 'scripts/ghillie/release.json'), join(scratch, 'scripts/ghillie/release.json'))
  const themes = join(root, 'hooks/themes')
  if (existsSync(themes)) {
    for (const name of readdirSync(themes).filter(name => name.startsWith('ghillie-'))) {
      mkdirSync(join(scratch, 'hooks/themes'), { recursive: true })
      cpSync(join(themes, name), join(scratch, 'hooks/themes', name))
    }
  }
  rename(scratch, { patches })

  const differing = []
  for (const rel of files) {
    const ours = join(root, rel)
    if (!existsSync(ours) || !readFileSync(ours).equals(readFileSync(join(scratch, rel)))) differing.push(rel)
  }
  return { base, differing }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--ref')
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const { base, differing } = verify(root, at >= 0 ? { ref: args[at + 1] } : {})
  if (differing.length === 0) {
    console.log(`verify: every upstream file is upstream's (${base.slice(0, 7)}), renamed and patched by script`)
  } else {
    console.log(`verify: ${differing.length} upstream file(s) differ from "upstream ${base.slice(0, 7)}, renamed and patched":`)
    for (const rel of differing) console.log('  ' + rel)
    console.log('verify: a hand edit to an upstream file is lost at the next sync. Make it a patch in scripts/ghillie/patches.mjs.')
    process.exit(1)
  }
}

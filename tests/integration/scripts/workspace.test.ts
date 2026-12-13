import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const manifests = globSync(['apps/*/package.json', 'packages/*/package.json'], { cwd: root })

test('application and package sources use declared public workspace imports', () => {
  const owners = new Set(manifests.map(dirname))
  const problems: string[] = []
  for (const owner of owners) {
    const directory = join(root, owner)
    const { dependencies } = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'))
    const sources = globSync('src/**/*.{ts,tsx,js,mjs}', { cwd: directory })
    for (const source of sources) {
      const file = join(directory, source)
      const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'), true, true)
      for (const { fileName: specifier } of importedFiles) {
        const label = `${relative(root, file)} imports ${specifier}`
        if (specifier.startsWith('.')) {
          const target = relative(root, resolve(dirname(file), specifier)).split(sep).slice(0, 2).join(sep)
          if (owners.has(target) && target !== owner) problems.push(label)
        } else if (specifier.startsWith('@t3-designer/')) {
          const name = specifier.split('/').slice(0, 2).join('/')
          if (!dependencies?.[name]) problems.push(`${label} without a runtime dependency`)
          assert.doesNotThrow(() => createRequire(file).resolve(specifier), label)
        }
      }
    }
  }
  assert.deepEqual(problems, [])
})

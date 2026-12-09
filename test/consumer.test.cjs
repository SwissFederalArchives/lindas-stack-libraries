const assert = require('node:assert/strict')
const { execFile } = require('node:child_process')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')
const { test } = require('node:test')

const exec = promisify(execFile)

test('packed CSVW parser works outside the workspace without root overrides', { timeout: 120000 }, async t => {
  const consumer = await mkdtemp(path.join(os.tmpdir(), 'lindas-consumer-'))
  t.after(() => rm(consumer, { recursive: true, force: true }))
  const { stdout } = await exec('npm', [
    'pack', '--workspace', '@lindas/rdf-parser-csvw', '--ignore-scripts', '--json', '--pack-destination', consumer,
  ])
  const [packed] = Object.values(JSON.parse(stdout))
  assert.ok(packed.files.some(file => file.path === 'index.js'))
  await writeFile(path.join(consumer, 'package.json'), JSON.stringify({
    private: true,
    type: 'module',
    dependencies: { '@lindas/rdf-parser-csvw': `file:./${packed.filename}` },
  }))
  await exec('npm', ['install', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: consumer, timeout: 60000,
  })
  await writeFile(path.join(consumer, 'smoke.mjs'), `
    import assert from 'node:assert/strict'
    import { Readable } from 'node:stream'
    import { pathToFileURL } from 'node:url'
    import Parser from '@lindas/rdf-parser-csvw'

    assert.ok(import.meta.resolve('@lindas/rdf-parser-csvw').startsWith(
      pathToFileURL(process.cwd() + '/node_modules/').href
    ))
    const parser = new Parser({ baseIRI: 'https://example.org/' })
    const quads = []
    for await (const quad of parser.import(Readable.from(['name\\nAlice\\n']))) quads.push(quad)
    assert.ok(quads.some(quad => quad.object.value === 'Alice'))
  `)
  await exec(process.execPath, ['smoke.mjs'], { cwd: consumer })
})

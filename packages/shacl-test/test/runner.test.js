import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const runner = fileURLToPath(new URL('../run.sh', import.meta.url))

test('runner compares RDF and retains failure reporting and explicit approval', t => {
  const dir = mkdtempSync(join(tmpdir(), 'shacl-runner-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const actual = '_:actual <urn:property> "value" .\n'
  const expected = '_:expected <urn:property> "value" .\n'
  writeFileSync(join(dir, 'shapes.ttl'), '<urn:shape> <urn:property> <urn:value> .')
  writeFileSync(join(dir, 'valid.ttl'), '# valid case\n')
  writeFileSync(join(dir, 'invalid.ttl'), actual)
  writeFileSync(join(dir, 'invalid.ttl.approved.txt'), expected)
  writeFileSync(join(dir, 'validate.cjs'), `
    const input = require('node:fs').readFileSync(0, 'utf8')
    process.stdout.write(input)
    process.exitCode = input.startsWith('# valid') ? 0 : 1
  `)
  const run = (...options) => spawnSync('bash', [runner,
    '--shapes=shapes.ttl', '--valid-cases=valid.ttl', '--invalid-cases=invalid.ttl',
    `--command="${process.execPath}" validate.cjs`, ...options
  ], { cwd: dir, encoding: 'utf8' })

  const equivalent = run()
  assert.ifError(equivalent.error)
  assert.equal(equivalent.status, 0, equivalent.stdout + equivalent.stderr)
  assert.match(equivalent.stdout, /Tests cases run: 2/)
  assert.equal(readFileSync(join(dir, 'invalid.ttl.approved.txt'), 'utf8'), expected)

  const different = expected.replace('value', 'different')
  writeFileSync(join(dir, 'invalid.ttl.approved.txt'), different)
  const mismatch = run()
  assert.equal(mismatch.status, 1, mismatch.stdout + mismatch.stderr)
  assert.match(mismatch.stdout, /diff --git/)
  assert.equal(readFileSync(join(dir, 'invalid.ttl.approved.txt'), 'utf8'), different)
  assert.equal(existsSync(join(dir, 'invalid.ttl.received.txt')), true)

  const approved = run('--approve')
  assert.equal(approved.status, 0, approved.stdout + approved.stderr)
  assert.notEqual(readFileSync(join(dir, 'invalid.ttl.approved.txt'), 'utf8'), different)
  assert.equal(existsSync(join(dir, 'invalid.ttl.received.txt')), false)
})

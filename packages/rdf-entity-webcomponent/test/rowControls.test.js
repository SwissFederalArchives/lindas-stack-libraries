import assert from 'node:assert/strict'
import { describe, it } from 'mocha'
import { html } from 'lit'
import { render } from '@lit-labs/ssr/lib/render-with-global-dom-shim.js'
import rdf from '../src/rdf-ext.js'
import { ns } from '../src/namespaces.js'
import { EntityList } from '../src/components/EntityList.js'
import { createEntity } from '../src/builder/entityBuilder.js'
import { getBuilderOptions } from '../src/options.js'

const root = rdf.namedNode('https://example.test/collection')
const other = rdf.namedNode('https://example.test/other')
const p = rdf.namedNode('https://example.test/member')
const q = rdf.namedNode('https://example.test/related')
const r = rdf.namedNode('https://example.test/reference')
const a = rdf.namedNode('https://example.test/a')
const b = rdf.namedNode('https://example.test/b')
const shared = rdf.dataset([p, q, r].flatMap(predicate => [a, b].map(value => rdf.quad(root, predicate, value))))
const renderDataset = (dataset, options = {}, terms = [root]) => [...render(EntityList({ dataset, terms }, options))].join('').replace(/<!--[\s\S]*?-->/g, '')
const control = (subject = root, predicate = p, marker = 'Controls') => ({ subject, predicate, render: () => html`<nav>${marker}</nav>` })

describe('Subject/property row controls', () => {
  it('rejects invalid extension descriptors with a clear error', () => {
    for (const rowControls of [{}, [null], [{ subject: root, predicate: p }], [{ ...control(), subject: rdf.literal('invalid') }], [{ ...control(), predicate: rdf.blankNode() }]]) {
      assert.throws(() => renderDataset(shared, { rowControls }), /rowControls must be an array/)
    }
    assert.equal(renderDataset(shared, { rowControls: null }), renderDataset(shared))
  })

  it('isolates the controlled property while compact grouping remains active elsewhere', () => {
    const model = createEntity(rdf.clownface({ dataset: shared, term: root }), { rowControls: [control()] })
    assert.equal(model.rows.length, 2)
    const controlled = model.rows.find(row => row.keepSeparate)
    assert.deepEqual(controlled.properties.map(property => property.term.value), [p.value])
    assert.equal(controlled.values.length, 2)
    assert.deepEqual(new Set(model.rows.find(row => !row.keepSeparate).properties.map(property => property.term.value)), new Set([q.value, r.value]))
    assert.ok(!JSON.stringify(model).includes('<nav>'), 'No HTML is stored in the RDF presentation model')
  })

  it('retains a single controlled row with compact mode disabled', () => {
    const options = { rowControls: [control()], groupValuesByProperty: false, groupPropertiesByValue: false }
    const model = createEntity(rdf.clownface({ dataset: shared, term: root }), options)
    assert.equal(model.rows.filter(row => row.keepSeparate).length, 1)
    assert.equal(model.rows.find(row => row.keepSeparate).values.length, 2)
    assert.equal(model.rows.length, 5, 'Ordinary properties still expand into separate values')
    assert.equal(renderDataset(shared, options).match(/<nav>Controls<\/nav>/g).length, 1)
  })

  it('renders controls beside their values, with the original list kept as a list', () => {
    const output = renderDataset(shared, { rowControls: [control()] })
    assert.ok(output.includes('<div class="value">'))
    assert.ok(output.includes('<div class="row-controls"><nav>Controls</nav></div>'))
    const start = output.indexOf('class="row-controls"')
    assert.ok(output.indexOf('<ul class="value">', start) > start)
    assert.ok(output.includes(`href="${a.value}"`))
    assert.ok(output.includes(`href="${b.value}"`))
  })

  it('scopes controls by subject as well as predicate, including nested resources', () => {
    let calls = 0
    const dataset = rdf.dataset([
      rdf.quad(root, p, a), rdf.quad(root, q, other), rdf.quad(other, p, b)
    ])
    const output = renderDataset(dataset, {
      embedNamedNodes: true,
      rowControls: [{
        subject: root,
        predicate: p,
        render: ({ subject, predicate, values }) => {
          calls++
          assert.ok(subject.equals(root))
          assert.ok(predicate.equals(p))
          assert.equal(values.length, 1)
          return html`<nav>Root only</nav>`
        }
      }]
    })
    assert.equal(calls, 1)
    assert.equal(output.match(/Root only/g).length, 1)
    assert.ok(output.includes(b.value))
  })

  it('permits independent host controls for distinct property rows', () => {
    const output = renderDataset(shared, { rowControls: [control(root, p, 'Members'), control(root, q, 'Related')] })
    assert.equal(output.match(/class="row-controls"/g).length, 2)
    assert.ok(output.includes('<nav>Members</nav>'))
    assert.ok(output.includes('<nav>Related</nav>'))
  })

  it('retains empty controlled properties without fabricating RDF triples', () => {
    const dataset = rdf.dataset([rdf.quad(root, ns.schema.name, rdf.literal('Empty collection'))])
    const before = [...dataset]
    for (const compact of [false, true]) {
      const options = { rowControls: [control()], groupValuesByProperty: compact, groupPropertiesByValue: compact }
      const model = createEntity(rdf.clownface({ dataset, term: root }), options)
      assert.equal(model.rows.find(row => row.keepSeparate).values.length, 0)
      assert.ok(renderDataset(dataset, options).includes('<nav>Controls</nav>'))
    }
    assert.deepEqual([...dataset], before)
  })

  it('preserves ordered RDF lists and their item order', () => {
    const head = rdf.blankNode('head')
    const tail = rdf.blankNode('tail')
    const dataset = rdf.dataset([
      rdf.quad(root, p, head), rdf.quad(head, ns.rdf.first, rdf.literal('First item')),
      rdf.quad(head, ns.rdf.rest, tail), rdf.quad(tail, ns.rdf.first, rdf.literal('Second item')),
      rdf.quad(tail, ns.rdf.rest, ns.rdf.nil)
    ])
    const output = renderDataset(dataset, { rowControls: [control()], embedLists: true, groupValuesByProperty: false })
    assert.ok(output.includes('<ol class="value">'))
    assert.ok(output.indexOf('First item') < output.indexOf('Second item'))
    assert.equal(output.match(/<nav>Controls<\/nav>/g).length, 1)
  })

  it('honours explicitly ignored properties', () => {
    const output = renderDataset(shared, { rowControls: [control()], ignoreProperties: rdf.termSet([p]) })
    assert.equal(output.includes('<nav>Controls</nav>'), false)
  })

  it('escapes strings returned by a host and does not retain controls between renders', () => {
    const output = renderDataset(shared, { rowControls: [{ subject: root, predicate: p, render: () => '<script>alert(1)</script>' }] })
    assert.equal(output.includes('<script>'), false)
    assert.ok(output.includes('&lt;script&gt;'))
    assert.equal(renderDataset(shared).includes('row-controls'), false)
  })

  it('leaves uncontrolled HTML and RDF unchanged', () => {
    const before = [...shared]
    assert.equal(renderDataset(shared, { rowControls: [] }), renderDataset(shared))
    renderDataset(shared, { rowControls: [control()] })
    assert.deepEqual([...shared], before)
    const options = { rowControls: [control()] }
    assert.equal(getBuilderOptions(options).rowControls, options.rowControls)
  })
})

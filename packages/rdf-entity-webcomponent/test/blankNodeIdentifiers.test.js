import { assert } from 'chai'
import { describe, it } from 'mocha'
import { render } from '@lit-labs/ssr/lib/render-with-global-dom-shim.js'
import rdf from '../src/rdf-ext.js'
import { EntityList } from '../src/components/EntityList.js'

const root = rdf.namedNode('https://example.test/resource')
const child = rdf.namedNode('https://example.test/child')
const other = rdf.namedNode('https://example.test/other')
const name = rdf.namedNode('http://schema.org/name')
const blank = rdf.blankNode('private-generated-identifier')
const deeper = rdf.blankNode('private-nested-identifier')
const renderDataset = (quads, options = {}) => {
  const dataset = rdf.dataset(quads)
  return Array.from(render(EntityList({ dataset, terms: [root] }, options)))
    .join('').replace(/<!--[\s\S]*?-->/g, '')
}
const assertBlankLinksResolve = html => {
  const ids = [...html.matchAll(/\bid="(blank-\d+)"/g)].map(match => match[1])
  assert.equal(new Set(ids).size, ids.length, 'blank-node anchors remain unique')
  for (const [, target] of html.matchAll(/\bhref="#(blank-\d+)"/g)) {
    assert.include(ids, target, `reference #${target} has a target`)
  }
}

describe('blank-node identifiers', () => {
  const nested = [
    rdf.quad(root, child, blank),
    rdf.quad(blank, other, rdf.literal('Nested content stays visible'))
  ]

  it('renders unlabeled nested properties without a redundant heading', () => {
    const html = renderDataset(nested)
    assert.notInclude(html, blank.value)
    assert.notInclude(html, 'Anonymous resource')
    assert.include(html, 'Nested content stays visible')
    assert.lengthOf([...html.matchAll(/class="entity-header"/g)], 1)
    assert.notInclude(html, 'href="#blank-1"')
    assert.include(html, 'id="blank-1"')
    assertBlankLinksResolve(html)
  })

  it('retains explicit human-readable blank-node labels without exposing the ID', () => {
    const html = renderDataset([...nested, rdf.quad(blank, name, rdf.literal('Human-readable details', 'en'))])
    assert.include(html, 'Human-readable details')
    assert.notInclude(html, blank.value)
    assert.include(html, 'Nested content stays visible')
    assertBlankLinksResolve(html)
  })

  it('restores generated identifiers for technical inspection', () => {
    const html = renderDataset(nested, { technicalCues: true })
    assert.include(html, `title="${blank.value}"`)
    assert.include(html, `>${blank.value}</a>`)
    assert.notInclude(html, 'Anonymous resource')
    assertBlankLinksResolve(html)
  })

  it('does not invent a link for an undescribed blank-node reference', () => {
    const html = renderDataset([rdf.quad(root, child, blank)])
    assert.include(html, 'Details unavailable')
    assert.notInclude(html, blank.value)
    assert.notInclude(html, 'href="#blank-')
  })

  it('keeps cyclic and shared-node references navigable without duplicate targets', () => {
    const html = renderDataset([
      ...nested,
      rdf.quad(root, other, blank),
      rdf.quad(blank, child, blank)
    ])
    assert.notInclude(html, blank.value)
    assert.include(html, 'Nested content stays visible')
    assert.lengthOf([...html.matchAll(/\bid="blank-1"/g)], 1)
    assert.isBelow(html.length, 10000)
    assert.include(html, '>↪</a>')
    assert.include(html, 'aria-label="View referenced details"')
    assert.include(html, 'title="View referenced details"')
    assertBlankLinksResolve(html)
  })

  it('keeps type information in simplified mode without adding an identity heading', () => {
    const type = rdf.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type')
    const html = renderDataset([...nested, rdf.quad(blank, type, rdf.namedNode('https://example.test/Details'))], { simplifiedMode: true })
    assert.include(html, 'Type')
    assert.include(html, 'https://example.test/Details')
    assert.include(html, 'Nested content stays visible')
    assert.notInclude(html, 'Anonymous resource')
    assert.notInclude(html, blank.value)
    assert.notInclude(html, 'href="#blank-1"')
  })

  it('omits empty headers for unlabeled blank-node roots', () => {
    const dataset = rdf.dataset([rdf.quad(blank, other, rdf.literal('Root details'))])
    const html = Array.from(render(EntityList({ dataset, terms: [blank] }, {}))).join('')
    assert.include(html, 'Root details')
    assert.notInclude(html, 'entity-header')
    assert.notInclude(html, 'Anonymous resource')
    assert.notInclude(html, blank.value)
  })

  for (const options of [{ maxLevel: 1 }, { embedBlankNodes: false }]) {
    it(`preserves nested content at embedding boundaries ${JSON.stringify(options)}`, () => {
      const html = renderDataset([
        rdf.quad(root, child, blank),
        rdf.quad(blank, child, deeper),
        rdf.quad(deeper, name, rdf.literal('Deep details'))
      ], options)
      assert.notInclude(html, blank.value)
      assert.notInclude(html, deeper.value)
      assert.include(html, 'Deep details')
      assertBlankLinksResolve(html)
    })
  }

  it('preserves ordered RDF list content without exposing list-cell identifiers', () => {
    const list = rdf.blankNode('private-list-cell')
    const tail = rdf.blankNode('private-list-tail')
    const first = rdf.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#first')
    const rest = rdf.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#rest')
    const nil = rdf.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#nil')
    const html = renderDataset([
      rdf.quad(root, child, list), rdf.quad(list, first, rdf.literal('First item')),
      rdf.quad(list, rest, tail), rdf.quad(tail, first, rdf.literal('Second item')),
      rdf.quad(tail, rest, nil)
    ])
    assert.include(html, '<ol class="value">')
    assert.isBelow(html.indexOf('First item'), html.indexOf('Second item'))
    assert.notInclude(html, list.value)
    assert.notInclude(html, tail.value)
  })

  it('preserves ordinary named-resource IRIs, including fragment identifiers', () => {
    const named = rdf.namedNode('https://example.test/reference#blank-1')
    const html = renderDataset([rdf.quad(root, child, named)])
    assert.include(html, `href="${named.value}"`)
    assert.include(html, `title="${named.value}"`)
    assert.include(html, '>reference#blank-1</a>')
    assert.notInclude(html, 'Anonymous resource')
  })
})

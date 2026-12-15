import { assert } from 'chai'
import { describe, it } from 'mocha'
import { render } from '@lit-labs/ssr/lib/render-with-global-dom-shim.js'
import rdf from '../src/rdf-ext.js'
import { EntityList } from '../src/components/EntityList.js'

const root = rdf.namedNode('https://example.test/record/1')
const place = rdf.namedNode('https://example.test/canton/1')
const name = rdf.namedNode('http://schema.org/name')
const about = rdf.namedNode('http://schema.org/about')
const label = rdf.namedNode('http://www.w3.org/2000/01/rdf-schema#label')
const renderLabel = (language, options = {}, external = false) => {
  const dataset = rdf.dataset([
    rdf.quad(root, name, rdf.literal('Record')),
    rdf.quad(root, about, place)
  ])
  const labels = rdf.dataset([rdf.quad(place, label, (language ? rdf.literal('Zürich', language) : rdf.literal('Zürich')))])
  if (!external) for (const quad of labels) dataset.add(quad)
  return Array.from(render(EntityList({ dataset, terms: [root] }, {
    technicalCues: true, highlightLanguage: 'fr', externalLabels: rdf.clownface({ dataset: labels }), ...options
  }))).join('').replace(/<!--[\s\S]*?-->/g, '')
}

describe('resource label language diagnostics', () => {
  for (const external of [false, true]) {
    it(`highlights a nonmatching ${external ? 'external' : 'local'} label in technical mode`, () => {
      const html = renderLabel('de', {}, external)
      assert.include(html, 'class="language language-fallback"')
      assert.include(html, 'Label language: de; requested: fr.')
      assert.include(html, 'tabindex="0"')
      assert.include(html, '>Zürich</a>')
      assert.include(html, 'https://example.test/canton/1')
    })
  }
  it('retains the language in readable mode without technical diagnostics or dimming', () => {
    const html = renderLabel('de', { technicalCues: false })
    assert.notInclude(html, 'language-fallback')
    assert.notInclude(html, 'Label language:')
    assert.notInclude(html, 'untagged')
    assert.include(html, '<span class="language">de</span>')
    assert.notInclude(html, 'bring-down')
    assert.include(html, 'lang="de"')
    assert.include(html, '>Zürich</a>')
  })
  it('keeps matching tags neutral', () => {
    const html = renderLabel('fr')
    assert.notInclude(html, 'language-fallback')
    assert.include(html, 'Label language: fr; requested: fr.')
  })
  it('accepts regional tags within a case-insensitive language range', () => {
    const html = renderLabel('de-CH', { highlightLanguage: 'DE' })
    assert.notInclude(html, 'language-fallback')
  })
  it('marks fallback from a regional request to its broader language', () => {
    assert.include(renderLabel('de', { highlightLanguage: 'de-CH' }), 'language-fallback')
  })
  it('does not imply a mismatch with wildcard or no language preference', () => {
    for (const options of [{ highlightLanguage: '*' }, { highlightLanguage: undefined, preferredLanguages: [] }]) {
      assert.notInclude(renderLabel('de', options), 'language-fallback')
    }
  })
  it('uses the first preferred language when highlightLanguage is absent', () => {
    assert.include(renderLabel('de', { highlightLanguage: undefined, preferredLanguages: ['fr', 'de'] }), 'language-fallback')
  })
  it('identifies untagged resource names without warning styling', () => {
    const html = renderLabel('')
    assert.include(html, 'Label language: unspecified; requested: fr.')
    assert.include(html, '>untagged</span>')
    assert.notInclude(html, 'language-fallback')
  })
  it('keeps literal language annotations unchanged', () => {
    const html = renderLabel('de')
    assert.include(html, '<span class="language">de</span>')
  })
})

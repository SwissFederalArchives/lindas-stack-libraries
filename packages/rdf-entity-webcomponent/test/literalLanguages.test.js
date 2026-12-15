import { assert } from 'chai'
import { describe, it } from 'mocha'
import { render } from '@lit-labs/ssr/lib/render-with-global-dom-shim.js'
import rdf from '../src/rdf-ext.js'
import { ns } from '../src/namespaces.js'
import { createEntity } from '../src/builder/entityBuilder.js'
import { getLabel } from '../src/builder/labels.js'
import { createLiteralLanguageFilter } from '../src/literalLanguages.js'
import { getBuilderOptions } from '../src/options.js'
import { EntityList } from '../src/components/EntityList.js'
import { toClownface } from './support/serialization.js'

const root = rdf.namedNode('https://example.test/record')
const description = ns.schema.description
const fixture = () => rdf.dataset([
  rdf.quad(root, ns.schema.name, rdf.literal('Record')),
  ...[['Deutsch eins', 'de'], ['Deutsch zwei', 'de'], ['English', 'en'], ['Français', 'fr']]
    .map(([text, language]) => rdf.quad(root, description, rdf.literal(text, language))),
  rdf.quad(root, description, rdf.literal('Neutral')),
  rdf.quad(root, description, rdf.literal('0', ns.xsd.integer)),
  rdf.quad(root, description, rdf.literal('2024-01-01', ns.xsd.date)),
  rdf.quad(root, description, rdf.namedNode('https://example.test/related')),
  rdf.quad(root, ns.schema.alternateName, rdf.literal('Only English', 'en')),
  rdf.quad(root, ns.schema.alternateName, rdf.literal('Seulement français', 'fr'))
])
const options = { technicalCues: false, groupValuesByProperty: true, preferredLanguages: ['en', 'fr', 'de'] }
const build = (dataset, overrides = {}) => createEntity(rdf.clownface({ dataset, term: root }), { ...options, ...overrides })
const values = (entity, predicate) => entity.rows.find(row => row.properties.some(property => property.term.equals(predicate)))?.values.map(value => value.term.value)
const html = (dataset, overrides = {}) => [...render(EntityList({ dataset, terms: [root] }, { ...options, ...overrides }))].join('').replace(/<!--[\s\S]*?-->|<\?>/g, '')

describe('literal language selection', () => {
  it('shows all translations and readable language tags without filtering', () => {
    const output = html(fixture())
    for (const language of ['de', 'en', 'fr']) assert.include(output, `<span class="language">${language}</span>`)
    for (const text of ['Deutsch eins', 'Deutsch zwei', 'English', 'Français', 'Neutral']) assert.include(output, text)
    assert.notInclude(output, 'class="vocab"')
    assert.notInclude(output, 'class="datatype"')
    assert.notInclude(output, 'bring-down')
    assert.notInclude(output, 'untagged')
  })

  for (const technicalCues of [false, true]) {
    it(`selects all matching texts per property independently of technicalCues=${technicalCues}`, () => {
      const dataset = fixture()
      const before = [...dataset]
      const entity = build(dataset, { filterLanguages: true, preferredLanguages: ['de', 'fr', 'en'], technicalCues })
      assert.sameMembers(values(entity, description), ['Deutsch eins', 'Deutsch zwei', 'Neutral', '0', '2024-01-01', 'https://example.test/related'])
      assert.deepEqual(values(entity, ns.schema.alternateName), ['Seulement français'])
      assert.deepEqual([...dataset], before)
      const output = html(dataset, { filterLanguages: true, preferredLanguages: ['de', 'fr', 'en'], technicalCues })
      assert.include(output, '>fr</span>')
      assert.notInclude(output, 'Only English')
      assert.notInclude(output, 'Français')
    })
  }

  it('supports case-insensitive language families and regional fallbacks', () => {
    const terms = [rdf.literal('Swiss', 'de-CH'), rdf.literal('German', 'de'), rdf.literal('English', 'en')]
    assert.deepEqual(createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['DE'] })(terms), terms.slice(0, 2))
    assert.deepEqual(createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['de-CH', 'en'] })(terms), terms.slice(0, 1))
    assert.deepEqual(createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['de-AT', 'en'] })(terms), terms.slice(0, 2))
  })

  it('chooses a deterministic available language when none of the priorities match', () => {
    const terms = [rdf.literal('Italiano', 'it'), rdf.literal('Deutsch', 'de')]
    const choose = createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['es'] })
    assert.equal(choose(terms)[0].language, 'de')
    assert.equal(choose([...terms].reverse())[0].language, 'de')
    assert.equal(createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['*', 'it'] })(terms)[0].language, 'de')
    assert.equal(createLiteralLanguageFilter({ filterLanguages: true, preferredLanguages: ['it', '*'] })(terms)[0].language, 'it')
  })

  it('retains ordered RDF lists, including their other-language items', () => {
    const pointer = toClownface('<https://example.test/record> <http://schema.org/description> ("Deutsch"@de "English"@en) .', root)
    const entity = createEntity(pointer, { ...options, filterLanguages: true, preferredLanguages: ['de'], embedLists: true })
    assert.deepEqual(values(entity, description), ['Deutsch', 'English'])
  })

  it('identifies untagged text in technical mode without inventing a language for typed values or IRI fallbacks', () => {
    const output = html(fixture(), { technicalCues: true })
    assert.match(output, /Neutral\s*<span class="language">untagged<\/span>/)
    assert.notInclude(output, '>untagged</span><span class="datatype">xsd\n        :integer')
    assert.include(output, 'href="https://example.test/related"')
  })

  it('uses the same fallback policy for resource names and property values, independent of highlight and RDF order', () => {
    for (const [preferredLanguages, languages, expected] of [
      [['de', 'fr', 'en'], ['en', 'fr'], 'fr'],
      [['de-CH', 'en'], ['en', 'de'], 'de'],
      [['de', 'fr'], ['it', 'en'], 'en'],
      [['de', 'fr'], ['', 'fr'], 'fr']
    ]) {
      for (const order of [languages, [...languages].reverse()]) {
        const dataset = rdf.dataset(order.map(language => rdf.quad(root, ns.schema.name, rdf.literal(`Name ${language}`, language))))
        const pointer = rdf.clownface({ dataset, term: root })
        const policy = { filterLanguages: true, preferredLanguages, highlightLanguage: 'it', labelProperties: [ns.schema.name] }
        const terms = createLiteralLanguageFilter(policy)([...dataset].map(quad => quad.object))
        for (const external of [false, true]) {
          const cf = external ? rdf.clownface({ dataset: rdf.dataset(), term: root }) : pointer
          const label = getLabel(cf, { ...policy, externalLabels: external ? pointer : undefined })
          assert.equal(label.language, expected)
          assert.include(terms.map(term => term.language), label.language)
        }
      }
    }
  })

  it('retains label-property priority and untagged names when language filtering is enabled', () => {
    const dataset = rdf.dataset([
      rdf.quad(root, ns.schema.name, rdf.literal('Neutral name')),
      rdf.quad(root, ns.rdfs.label, rdf.literal('German label', 'de'))
    ])
    const pointer = rdf.clownface({ dataset, term: root })
    const entity = createEntity(pointer, { filterLanguages: true, preferredLanguages: ['de'], labelProperties: [ns.schema.name, ns.rdfs.label] })
    assert.equal(entity.label.value, 'Neutral name')
    assert.isUndefined(entity.label.language)
  })

  it('passes the optional policy through the Web Component and rejects malformed policies', () => {
    assert.equal(getBuilderOptions({ filterLanguages: true }).filterLanguages, true)
    assert.equal(getBuilderOptions({}).filterLanguages, false)
    for (const preferredLanguages of ['de', [null], ['not_a_language']]) {
      assert.throws(() => build(fixture(), { filterLanguages: true, preferredLanguages }))
    }
    assert.throws(() => build(fixture(), { filterLanguages: 'true' }), /filterLanguages must be a boolean/)
    for (const filterLanguages of [undefined, false]) assert.lengthOf(values(build(fixture(), { filterLanguages }), description), 8)
    assert.sameMembers(values(build(fixture(), { filterLanguages: true, preferredLanguages: [] }), description),
      ['Deutsch eins', 'Deutsch zwei', 'Neutral', '0', '2024-01-01', 'https://example.test/related'])
  })
})

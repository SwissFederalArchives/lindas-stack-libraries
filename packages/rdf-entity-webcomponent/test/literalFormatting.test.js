import assert from 'node:assert/strict'
import { describe, it } from 'mocha'
import { render } from '@lit-labs/ssr'
import rdf from '../src/rdf-ext.js'
import { createLiteralFormatter, validateLiteralFormatting } from '../src/literalFormatting.js'
import { EntityList } from '../src/components/EntityList.js'
import { createEntity } from '../src/builder/entityBuilder.js'
import { getBuilderOptions } from '../src/options.js'

const xsd = 'http://www.w3.org/2001/XMLSchema#'
const literal = (value, type = 'string') => rdf.literal(value, rdf.namedNode(type.includes(':') ? type : xsd + type))
const display = (value, type, config = {}, locale = 'en') => createLiteralFormatter(config, locale)(literal(value, type))
const html = (dataset, options) => [...render(EntityList({ dataset }, options))].join('')
const subject = rdf.namedNode('https://example.org/resource')
const identifier = rdf.namedNode('https://example.org/identifier')
const quantity = rdf.namedNode('https://example.org/quantity')

describe('Literal formatting', () => {
  it('is opt-in and leaves unknown types, language strings and resource links untouched', () => {
    for (const disabled of [undefined, null, false]) {
      assert.equal(createLiteralFormatter(disabled)(literal('1234.500', 'decimal')), undefined)
    }
    const format = createLiteralFormatter({})
    for (const term of [literal('text'), rdf.literal('Bonjour', 'fr'), literal('42', 'https://example.org/Custom'), literal('2011', 'gYear'), rdf.namedNode('https://example.org/value'), rdf.blankNode()]) {
      assert.equal(format(term), undefined)
    }
    assert.equal(getBuilderOptions({}).literalFormatting, false)
  })

  it('formats decimal values in the existing locale without dropping their scale', () => {
    for (const locale of ['de', 'fr', 'it', 'en', 'de-CH']) {
      assert.equal(display('12345.6700', 'decimal', {}, locale).text,
        new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format('12345.6700'))
    }
    assert.equal(display('0.000', 'decimal').text, '0.000')
    assert.equal(display('-0.00', 'double').text, '-0.00')
  })

  it('preserves arbitrary integer/decimal precision instead of coercing through Number', () => {
    assert.equal(display('123456789012345678901234567890', 'integer').text, '123,456,789,012,345,678,901,234,567,890')
    assert.equal(display('12345678901234567890.12345678901234567890', 'decimal').text, '12,345,678,901,234,567,890.12345678901234567890')
    assert.equal(display('1.23400E+20', 'double').text, '1.23400E20')
    assert.equal(display('12.3400E+20', 'double').text, '1.23400E21')
    assert.equal(display('1234E0', 'double').text, '1.234E3')
    assert.equal(display('0.000E20', 'double').text, '0.000E0')
    assert.equal(display('12.34E2', 'double', { datatypes: { [xsd + 'double']: { renderer: 'number', options: { notation: 'standard' } } } }).text, '1,234')
  })

  it('falls back to the original decimal on engines without exact Intl numeric strings', () => {
    const Original = Intl.NumberFormat
    try {
      Intl.NumberFormat = class {
        static supportedLocalesOf (...args) { return Original.supportedLocalesOf(...args) }
        constructor (...args) {
          const formatter = new Original(...args)
          this.format = value => formatter.format(typeof value === 'string' ? Number(value) : value)
        }
      }
      assert.equal(display('9007199254740993.25', 'decimal'), undefined)
      const dataset = rdf.dataset([rdf.quad(subject, quantity, literal('9007199254740993.25', 'decimal'))])
      const body = html(dataset, { literalFormatting: {} })
      assert.ok(body.includes('9007199254740993.25'))
      assert.ok(!body.includes('data-kind="number"'))
      assert.equal(display('9007199254740993', 'integer').text, '9,007,199,254,740,993')
    } finally { Intl.NumberFormat = Original }
  })

  it('uses explicit precision options when configured', () => {
    const config = { datatypes: { [xsd + 'decimal']: { renderer: 'number', options: { maximumFractionDigits: 2 } } } }
    assert.equal(display('12345.6789', 'decimal', config).text, '12,345.68')
    assert.equal(display('123', 'integer', { datatypes: { [xsd + 'integer']: { renderer: 'number', options: { minimumFractionDigits: 2 } } } }).text, '123.00')
  })

  it('keeps invalid, unsupported and pathological numeric values verbatim', () => {
    for (const [value, type] of [['12.1', 'integer'], ['128', 'byte'], ['-1', 'unsignedInt'], ['0', 'positiveInteger'], ['1', 'negativeInteger'], ['1e2', 'decimal'], ['1,234', 'decimal'], ['NaN', 'double'], ['INF', 'float'], ['1e999999999', 'double'], ['0.' + '1'.repeat(101), 'decimal'], ['9'.repeat(1000), 'integer']]) {
      assert.equal(display(value, type), undefined, value)
    }
  })

  it('localises dates without shifting their calendar day or inventing missing fields', () => {
    for (const locale of ['de', 'fr', 'it', 'en']) {
      const expected = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date('2024-02-29T00:00:00Z'))
      const formatted = display('2024-02-29+14:00', 'date', { timeZone: 'America/Los_Angeles' }, locale)
      assert.equal(formatted.text, expected)
      assert.equal(formatted.machineValue, '2024-02-29')
    }
    for (const value of ['2023-02-29', '1900-02-29', '2024-04-31', '2024-13-01', '2024-00-01', '2024-01-00', '0000-01-01', '2024-01-01+14:01', '2024-01-01+01:60', '-0001-01-01', '12024-01-01']) {
      assert.equal(display(value, 'date'), undefined, value)
    }
    assert.ok(display('0099-01-01', 'date'))
    assert.ok(display('2000-02-29', 'date'))
  })

  it('applies explicit zones to instants and keeps offset-less dateTimes as wall-clock values', () => {
    const value = '2024-01-01T00:30:15.125+02:00'
    const output = display(value, 'dateTime')
    const expected = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, timeZoneName: 'short', timeZone: 'UTC' }).format(new Date(value))
    assert.equal(output.text, expected)
    assert.equal(display('2024-01-01T00:30:15', 'dateTime', { timeZone: 'Asia/Tokyo' }).text,
      display('2024-01-01T00:30:15', 'dateTime', { timeZone: 'America/Los_Angeles' }).text)
    for (const value of ['2024-01-01T24:00:00', '2024-01-01T01:60:00', '2024-01-01T01:00:60', '2024-01-01T01:00:00.1234Z', '2023-02-29T01:00:00Z']) assert.equal(display(value, 'dateTime'), undefined)
    assert.equal(display('2024-01-01T00:00:00', 'dateTimeStamp'), undefined)
    assert.ok(display('2024-01-01T00:00:00Z', 'dateTimeStamp'))
  })

  it('supports date-style options and falls back deterministically for invalid locale tags', () => {
    const config = { datatypes: { [xsd + 'date']: { renderer: 'date', options: { dateStyle: 'short' } } } }
    assert.equal(display('2024-02-29', 'date', config).text, new Intl.DateTimeFormat('en', { dateStyle: 'short', timeZone: 'UTC' }).format(new Date('2024-02-29T00:00:00Z')))
    assert.equal(display('1234', 'integer', {}, '<script>').text, display('1234', 'integer').text)
  })

  it('prioritises property rules, preserves identifier leading zeros and allows opt-outs', () => {
    const config = { properties: { [identifier.value]: { renderer: 'identifier' }, [quantity.value]: false } }
    const format = createLiteralFormatter(config, 'de')
    const term = literal('001234', 'integer')
    assert.equal(format(term, { property: identifier }).text, '001234')
    assert.equal(format(term, { property: identifier }).kind, 'identifier')
    assert.equal(format(term, { property: quantity }), undefined)
    assert.equal(format(term).text, '1.234')
    assert.equal(createLiteralFormatter({ datatypes: { [xsd + 'integer']: false } })(term), undefined)
  })

  it('localises booleans and explicitly configured missing-value types', () => {
    const type = 'https://example.org/Undefined'
    const config = { datatypes: { [type]: { renderer: 'missingValue' } } }
    for (const [locale, yes, no, missing] of [['en', 'Yes', 'No', 'No value'], ['de', 'Ja', 'Nein', 'Keine Angabe'], ['fr', 'Oui', 'Non', 'Aucune valeur'], ['it', 'Sì', 'No', 'Nessun valore']]) {
      assert.equal(display('1', 'boolean', {}, locale).text, yes)
      assert.equal(display('false', 'boolean', {}, locale).text, no)
      assert.equal(display('', type, config, locale).text, missing)
    }
    assert.equal(display('yes', 'boolean'), undefined)
    assert.equal(display('', type), undefined)
    assert.equal(display('0', 'integer', config).text, '0')
  })

  it('can extend the registry from trusted application code without replacing the defaults', () => {
    const type = 'https://example.org/Code'
    const formatter = createLiteralFormatter({ datatypes: { [type]: { renderer: 'custom' } } }, 'en', { custom: term => ({ text: `Code ${term.value}` }) })
    assert.equal(formatter(literal('abc', type)).text, 'Code abc')
    assert.equal(formatter(literal('1234', 'integer')).text, '1,234')
  })

  it('rejects invalid configuration and unknown renderer names', () => {
    for (const value of [true, [], { localeMap: {} }, { properties: [] }, { timeZone: 'Not/AZone' }, { datatypes: { 'xsd integer': { renderer: 'number' } } }, { datatypes: { 'https://example.org/\u0000': { renderer: 'text' } } }, { datatypes: { [xsd + 'integer']: { renderer: 'eval' } } }, { properties: { [identifier.value]: { renderer: 'identifier', options: { unsupported: {} } } } }]) {
      assert.throws(() => validateLiteralFormatting(value))
    }
  })

  it('rejects malformed built-in renderer options before rendering a resource', () => {
    for (const rule of [
      { renderer: 'number', options: { maximumFractionDigits: -1 } },
      { renderer: 'number', options: { minimumFractionDigits: Infinity } },
      { renderer: 'date', options: { dateStyle: 'invalid' } },
      { renderer: 'dateTime', options: { dateStyle: 'short', year: 'numeric' } },
      { renderer: 'identifier', unexpected: true }
    ]) assert.throws(() => validateLiteralFormatting({ properties: { [identifier.value]: rule } }))
  })

  it('formats leaf values in the existing renderer without modifying labels, RDF or named-node links', () => {
    const dataset = rdf.dataset([
      rdf.quad(subject, identifier, literal('001234', 'integer')),
      rdf.quad(subject, quantity, literal('12345.6700', 'decimal')),
      rdf.quad(subject, rdf.namedNode('https://example.org/date'), literal('2024-02-29', 'date')),
      rdf.quad(subject, rdf.namedNode('https://example.org/link'), rdf.namedNode('https://example.org/other'))
    ])
    const before = [...dataset]
    const options = { literalFormatting: { properties: { [identifier.value]: { renderer: 'identifier' } } }, locale: 'de', technicalCues: true }
    const body = html(dataset, options)
    assert.ok(body.includes('<code class="literal-identifier" title="001234">'))
    assert.ok(body.includes('12.345,6700'))
    assert.ok(body.includes('<time datetime="2024-02-29" title="2024-02-29">'))
    assert.ok(body.includes('29. Februar 2024'))
    assert.ok(body.includes('href="https://example.org/other"'))
    assert.ok(body.includes('class="datatype"'))
    const model = createEntity(rdf.clownface({ dataset, term: subject }), options)
    const value = model.rows.find(row => row.properties[0].term.equals(identifier)).values[0]
    assert.equal(value.label.value, '001234')
    assert.equal(value.term.value, '001234')
    assert.deepEqual([...dataset], before)
  })

  it('keeps equal RDF values separate when presentation policies differ in compact mode', () => {
    const value = literal('1234', 'integer')
    const third = rdf.namedNode('https://example.org/anotherQuantity')
    const dataset = rdf.dataset([rdf.quad(subject, identifier, value), rdf.quad(subject, quantity, value), rdf.quad(subject, third, value)])
    const model = createEntity(rdf.clownface({ dataset, term: subject }), {
      literalFormatting: { properties: { [identifier.value]: { renderer: 'identifier' } } },
      groupPropertiesByValue: true
    })
    assert.equal(model.rows.length, 2)
    assert.equal(model.rows.find(row => row.values[0].presentation.kind === 'identifier').properties.length, 1)
    assert.equal(model.rows.find(row => row.values[0].presentation.kind === 'number').properties.length, 2)
  })

  it('escapes formatted content and does not let locale/config leak across renders', () => {
    const dataset = rdf.dataset([rdf.quad(subject, identifier, literal('<script>alert(1)</script>'))])
    const config = { properties: { [identifier.value]: { renderer: 'identifier' } } }
    assert.equal(html(dataset, { literalFormatting: config }).includes('<script>'), false)
    const de = createLiteralFormatter({}, 'de'); const en = createLiteralFormatter({}, 'en')
    assert.equal(de(literal('1234.50', 'decimal')).text, '1.234,50')
    assert.equal(en(literal('1234.50', 'decimal')).text, '1,234.50')
    assert.equal(de(literal('1234.50', 'decimal')).text, '1.234,50')
  })
})

const xsd = 'http://www.w3.org/2001/XMLSchema#'
const integerTypes = ['integer', 'long', 'int', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger', 'unsignedLong', 'unsignedInt', 'unsignedShort', 'unsignedByte']
const integerBounds = {
  long: [-9223372036854775808n, 9223372036854775807n],
  int: [-2147483648n, 2147483647n],
  short: [-32768n, 32767n],
  byte: [-128n, 127n],
  unsignedLong: [0n, 18446744073709551615n],
  unsignedInt: [0n, 4294967295n],
  unsignedShort: [0n, 65535n],
  unsignedByte: [0n, 255n],
  nonNegativeInteger: [0n],
  positiveInteger: [1n],
  nonPositiveInteger: [undefined, 0n],
  negativeInteger: [undefined, -1n]
}
const raw = () => undefined
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key)
const dictionary = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const absoluteIri = value => /^[a-z][a-z0-9+.-]*:/i.test(value) && ![...value].some(character => character.codePointAt(0) <= 0x20) && !/[\s<>"{}|^`\\]/.test(value)
const words = {
  de: ['Ja', 'Nein', 'Keine Angabe'],
  fr: ['Oui', 'Non', 'Aucune valeur'],
  it: ['Sì', 'No', 'Nessun valore'],
  en: ['Yes', 'No', 'No value']
}

export const DEFAULT_LITERAL_DATATYPES = Object.freeze(Object.fromEntries([
  ...integerTypes.map(type => [xsd + type, 'number']),
  ...['decimal', 'float', 'double'].map(type => [xsd + type, 'number']),
  [xsd + 'date', 'date'], [xsd + 'dateTime', 'dateTime'],
  [xsd + 'dateTimeStamp', 'dateTime'], [xsd + 'boolean', 'boolean']
]))

const number = (term, context) => {
  const value = term.value
  // Bound expensive numeric expansion, not the underlying RDF value. Unsupported
  // precision/exponents remain visible verbatim instead of rounding or truncating.
  if (value.length > 512) return
  const type = term.datatype.value.slice(xsd.length)
  if (integerTypes.includes(type)) {
    if (!/^[+-]?\d+$/.test(value) || value.length > 300) return
    const integer = BigInt(value)
    const [minimum, maximum] = integerBounds[type] || []
    if ((minimum !== undefined && integer < minimum) || (maximum !== undefined && integer > maximum)) return
    return { text: context.numberFormat({ maximumFractionDigits: context.options.minimumFractionDigits ?? 0, ...context.options }).format(integer) }
  }
  const match = value.match(/^([+-]?)(\d+(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/)
  if (!match || (type === 'decimal' && match[5] !== undefined)) return
  const exponent = Number(match[5] || 0)
  const lexicalFraction = (match[3] || match[4] || '').length
  const notation = context.options.notation ?? (match[5] === undefined ? 'standard' : 'scientific')
  const significant = match[2].replace('.', '').replace(/^0+/, '')
  const fraction = notation === 'scientific'
    ? significant ? significant.length - 1 : lexicalFraction
    : Math.max(0, lexicalFraction - exponent)
  if (Math.abs(exponent) > 300 || fraction > 100 || value.length > 300) return
  // Older Intl implementations coerce decimal strings to binary Number. Keep the
  // original literal rather than silently losing precision on those platforms.
  if (!context.exactNumericStrings()) return
  const options = context.options
  const minimum = options.minimumFractionDigits ?? Math.min(fraction, options.maximumFractionDigits ?? fraction)
  const maximum = options.maximumFractionDigits ?? Math.max(fraction, minimum)
  const formatter = context.numberFormat({
    notation,
    minimumFractionDigits: minimum,
    maximumFractionDigits: maximum,
    ...options
  })
  return { text: formatter.format(value) }
}

const calendar = (value, withTime) => {
  const match = value.match(withTime
    ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?$/
    : /^(\d{4})-(\d{2})-(\d{2})(Z|[+-]\d{2}:\d{2})?$/)
  if (!match) return
  const [year, month, day] = match.slice(1, 4).map(Number)
  const [hour, minute, second] = withTime ? match.slice(4, 7).map(Number) : [0, 0, 0]
  if (year < 1 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return
  const fraction = withTime ? (match[7] || '').slice(1) : ''
  const timezone = withTime ? match[8] : match[4]
  const offset = timezone && timezone !== 'Z' ? timezone.slice(1).split(':').map(Number) : [0, 0]
  if (offset[0] > 14 || offset[1] > 59 || (offset[0] === 14 && offset[1] !== 0)) return
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(hour, minute, second, Number(fraction.padEnd(3, '0')))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return
  if (withTime && timezone) date.setUTCMinutes(date.getUTCMinutes() - (timezone[0] === '-' ? -1 : 1) * (offset[0] * 60 + offset[1]))
  return { date, fraction, timezone }
}

const date = (term, context) => {
  const parsed = calendar(term.value, false)
  if (!parsed) return
  // xsd:date denotes a calendar date, not a browser-local midnight instant.
  const options = own(context.options, 'dateStyle') || own(context.options, 'timeStyle')
    ? context.options
    : { year: 'numeric', month: 'long', day: 'numeric', ...context.options }
  const formatter = context.dateFormat({ ...options, timeZone: 'UTC' })
  return { text: formatter.format(parsed.date), machineValue: term.value.slice(0, 10) }
}

const dateTime = (term, context) => {
  const parsed = calendar(term.value, true)
  if (!parsed || (term.datatype.value === xsd + 'dateTimeStamp' && !parsed.timezone)) return
  const options = own(context.options, 'dateStyle') || own(context.options, 'timeStyle')
    ? context.options
    : {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        ...(parsed.fraction && { fractionalSecondDigits: parsed.fraction.length }),
        ...(parsed.timezone && { timeZoneName: 'short' }),
        ...context.options
      }
  const formatter = context.dateFormat({
    ...options,
    // Missing offsets remain wall-clock times. Never invent the server's zone.
    timeZone: parsed.timezone ? context.timeZone : 'UTC'
  })
  return { text: formatter.format(parsed.date), machineValue: term.value }
}

export const literalRenderers = Object.freeze({
  text: raw,
  number,
  date,
  dateTime,
  identifier: term => ({ text: term.value }),
  boolean: (term, context) => {
    if (!['true', 'false', '1', '0'].includes(term.value)) return
    return { text: ['true', '1'].includes(term.value) ? (context.options.trueLabel ?? context.words[0]) : (context.options.falseLabel ?? context.words[1]) }
  },
  missingValue: (_term, context) => ({ text: context.options.label ?? context.words[2] })
})

export function validateLiteralFormatting (config, registry = literalRenderers) {
  if (config === undefined || config === null || config === false) return
  if (!dictionary(config)) throw new Error('literalFormatting must be an object or false')
  if (Object.keys(config).some(key => !['datatypes', 'properties', 'timeZone'].includes(key))) throw new Error('Unknown literalFormatting setting')
  if (config.timeZone !== undefined) Intl.DateTimeFormat('en', { timeZone: config.timeZone }).resolvedOptions()
  registry = { ...literalRenderers, ...registry }
  for (const key of ['properties', 'datatypes']) {
    if (config[key] === undefined) continue
    if (!dictionary(config[key])) throw new Error(`literalFormatting.${key} must map absolute IRIs to rules`)
    for (const [iri, rule] of Object.entries(config[key])) {
      if (!absoluteIri(iri)) throw new Error(`literalFormatting.${key} requires absolute IRIs`)
      if (rule === false) continue
      if (!dictionary(rule) || !own(registry, rule.renderer) || typeof registry[rule.renderer] !== 'function') throw new Error(`Unknown literal renderer for ${iri}`)
      if (Object.keys(rule).some(key => !['renderer', 'options'].includes(key))) throw new Error(`Unknown literal renderer setting for ${iri}`)
      if (rule.options !== undefined && (!dictionary(rule.options) || Object.values(rule.options).some(value => !['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))))) throw new Error(`Invalid literal renderer options for ${iri}`)
      // Reject invalid built-in Intl settings at startup instead of failing when
      // the first resource with this datatype/property happens to be rendered.
      if (registry[rule.renderer] === literalRenderers[rule.renderer]) {
        if (rule.renderer === 'number') Intl.NumberFormat('en', rule.options).resolvedOptions()
        if (['date', 'dateTime'].includes(rule.renderer)) Intl.DateTimeFormat('en', rule.options).resolvedOptions()
      }
    }
  }
}

/** A formatter registry for one render, never a shared cache of RDF data. */
export function createLiteralFormatter (config, locale = 'en', registry = literalRenderers) {
  registry = { ...literalRenderers, ...registry }
  validateLiteralFormatting(config, registry)
  if (config === undefined || config === null || config === false) return raw
  try {
    locale = Intl.getCanonicalLocales(locale)[0] || 'en'
    if (!Intl.NumberFormat.supportedLocalesOf(locale).length) locale = 'en'
  } catch { locale = 'en' }
  const cache = new Map()
  const format = (kind, options) => {
    const key = JSON.stringify([kind, Object.entries(options).sort()])
    if (!cache.has(key)) cache.set(key, new Intl[kind](locale, options))
    return cache.get(key)
  }
  let exactStrings
  const context = {
    locale,
    timeZone: config.timeZone || 'UTC',
    words: words[locale.split('-')[0]] || words.en,
    numberFormat: options => format('NumberFormat', options),
    dateFormat: options => format('DateTimeFormat', options),
    exactNumericStrings: () => (exactStrings ??= new Intl.NumberFormat('en', { useGrouping: false }).format('9007199254740993') === '9007199254740993')
  }
  const datatypes = { ...Object.fromEntries(Object.entries(DEFAULT_LITERAL_DATATYPES).map(([iri, renderer]) => [iri, { renderer }])), ...config.datatypes }
  const properties = config.properties || {}
  return (term, { property } = {}) => {
    if (term?.termType !== 'Literal') return
    const iri = typeof property === 'string' ? property : property?.value
    const rule = own(properties, iri) ? properties[iri] : own(datatypes, term.datatype.value) ? datatypes[term.datatype.value] : undefined
    if (!rule) return
    const options = rule.options || {}
    const rendered = registry[rule.renderer](term, { ...context, options })
    if (!rendered || typeof rendered.text !== 'string') return
    return {
      ...rendered,
      kind: rule.renderer,
      ruleKey: JSON.stringify([rule.renderer, Object.entries(options).sort()])
    }
  }
}

/** Select a language for unordered property values without changing RDF data. */
export const createLiteralLanguageFilter = ({ filterLanguages = false, preferredLanguages = ['en'] } = {}) => {
  if (typeof filterLanguages !== 'boolean') throw new TypeError('filterLanguages must be a boolean')
  if (!filterLanguages) return terms => terms
  if (!Array.isArray(preferredLanguages) || preferredLanguages.some(language => typeof language !== 'string')) {
    throw new TypeError('preferredLanguages must be an array of language tags')
  }
  const ranges = preferredLanguages.flatMap(language => {
    if (language === '*') return ['*']
    const parts = Intl.getCanonicalLocales(language)[0].toLowerCase().split('-')
    const result = []
    while (parts.length) {
      result.push(parts.join('-'))
      parts.pop()
    }
    return result
  })
  const matches = (tag, range) => tag === range || tag.startsWith(range + '-')
  return terms => {
    const available = [...new Set(terms.filter(term => term.termType === 'Literal' && term.language)
      .map(term => term.language.toLowerCase()))].sort()
    const preferred = ranges.find(range => range === '*' || available.some(tag => matches(tag, range)))
    const selected = preferred && preferred !== '*' ? preferred : available[0]
    return terms.filter(term => !term.language || matches(term.language.toLowerCase(), selected))
  }
}

/** Select a language for unordered property values without changing RDF data. */
export const createLiteralLanguageFilter = languages => {
  if (languages == null) return terms => terms
  if (!Array.isArray(languages) || languages.some(language => typeof language !== 'string')) {
    throw new TypeError('literalLanguages must be an array of language tags')
  }
  const ranges = languages.flatMap(language => {
    if (language === '*') return ['*']
    const parts = Intl.getCanonicalLocales(language)[0].toLowerCase().split('-')
    const result = []
    while (parts.length) {
      result.push(parts.join('-'))
      parts.pop()
    }
    return result
  })
  if (!ranges.length) return terms => terms
  const matches = (tag, range) => tag === range || tag.startsWith(range + '-')
  return terms => {
    const available = [...new Set(terms.filter(term => term.termType === 'Literal' && term.language)
      .map(term => term.language.toLowerCase()))].sort()
    const preferred = ranges.find(range => range === '*' || available.some(tag => matches(tag, range)))
    const selected = preferred && preferred !== '*' ? preferred : available[0]
    return terms.filter(term => !term.language || matches(term.language.toLowerCase(), selected))
  }
}

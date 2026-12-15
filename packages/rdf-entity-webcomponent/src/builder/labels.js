import { splitIfVocab } from './utils.js'
import { createLiteralLanguageFilter } from '../literalLanguages.js'
import { ns } from '../namespaces.js'

function getWithLang (cf, options, filterLanguages) {
  let highlightLanguage = options.highlightLanguage ? [options.highlightLanguage] : undefined
  if (!highlightLanguage) {
    highlightLanguage = options.preferredLanguages ?? []
  }

  for (const property of options.labelProperties) {
    const terms = filterLanguages
      ? cf.out(property).terms.filter(term => term.termType === 'Literal' && (term.language || term.datatype?.equals(ns.xsd.string)))
      : cf.out(property, { language: [...highlightLanguage, '*'] }).terms
    const selected = filterLanguages ? filterLanguages(terms) : terms
    const label = filterLanguages ? selected.find(term => term.language) || selected[0] : selected[0]
    if (label) {
      const language = label.language
      return {
        property,
        ...(language && { language }),
        value: label.value
      }
    }
  }

  return undefined
}

function getLabel (cf, options, languageFilter) {
  const term = cf.term

  if (term.termType === 'Literal') {
    const language = term.language
    const datatype = term.datatype
      ? splitIfVocab(term.datatype.value)
      : undefined
    return {
      ...(language && { language }),
      ...(datatype && { datatype }),
      value: term.value
    }
  }

  const filterLanguages = options.filterLanguages ? languageFilter || createLiteralLanguageFilter(options) : undefined
  const datasetLabel = getWithLang(cf, options, filterLanguages)
  if (datasetLabel) {
    return datasetLabel
  }

  if (options.externalLabels) {
    const externalLabel = getWithLang(options.externalLabels.node(term),
      options, filterLanguages)
    if (externalLabel) {
      return externalLabel
    }
  }

  return { ...splitIfVocab(term.value), fallbackLabel: true }
}

export { getLabel }

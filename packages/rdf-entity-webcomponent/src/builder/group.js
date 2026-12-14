import rdf from '../rdf-ext.js'

function groupRows (rows, options) {
  // Already grouped by property. If groupValuesByProperty is false, expand.
  const byProperty = options.groupValuesByProperty
    ? rows
    : rows.map(
      row => row.keepSeparate
        ? [row]
        : row.values.map(value => {
          return {
            properties: row.properties, values: [value]
          }
        })).flat()
  return options.groupPropertiesByValue
    ? _groupByValue(byProperty)
    : byProperty
}

function _groupByValue (rows) {
  const groups = []
  const eqSet = (a, b) => a.size === b.size &&
    [...a].every(value => b.has(value))

  for (const row of rows) {
    if (row.keepSeparate) {
      groups.push({ row })
      continue
    }
    const objectTarget = rdf.termSet(row.values.map(value => value.term))
    // Equal RDF values can have different property-specific presentation rules.
    // Allocate the extra lookup only when literal formatting is actually used.
    const formats = row.values.some(value => value.presentation)
      ? rdf.termMap(row.values.map(value => [value.term, value.presentation?.ruleKey]))
      : undefined
    const group = groups.find(candidate => !candidate.row.keepSeparate && eqSet(objectTarget, candidate.terms) &&
      ((!formats && !candidate.formats) || (formats && candidate.formats &&
        [...objectTarget].every(term => formats.get(term) === candidate.formats.get(term)))))
    if (group) {
      group.row.properties = [...group.row.properties, ...row.properties]
    } else {
      groups.push({ terms: objectTarget, formats, row })
    }
  }
  return groups.map(group => group.row)
}

export { groupRows }

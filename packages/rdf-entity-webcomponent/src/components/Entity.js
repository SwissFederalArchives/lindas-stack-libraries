import { html, nothing } from 'lit'
import { getRowControl } from '../rowControls.js'
import { ns } from '../namespaces.js'

function Entity (entity, options, context, renderedAsRoot) {
  const header = EntityHeader(entity, options,
    context, options.simplifiedMode)
  const rows = entity.rows
    ? entity.rows.map(row => Row(row, options, context, entity.term))
    : []

  if (entity.rows) {
    return html`
        <div id="${context.anchorFor.get(entity.term)}"
             class="entity ${renderedAsRoot ? 'entity-root' : ''}">
            <div class="rows">
                ${header}
                ${rows}
            </div>
        </div>`
  } else {
    return TermWithCues(entity, options, context)
  }
}

function isUnlabeledBlankNode (entity, options) {
  return entity.term.termType === 'BlankNode' && entity.label.fallbackLabel && !options?.technicalCues
}

function EntityHeader (entity, options, context, includeTypes) {
  const unlabeled = isUnlabeledBlankNode(entity, options)
  if (unlabeled && (!includeTypes || !entity.types?.length)) return nothing
  if (includeTypes) {
    return html`
      <div class="row">
          <ul class="property">
              <li>
                  ${unlabeled ? 'Type' : TermWithCues(entity, options, context)}
              </li>
          </ul>
          <ul class="value">${(entity.types ?? []).map(value => html`
              <li>${Entity(value, options, context)}</li>`)}
          </ul>
      </div>`
  }

  return html`
      <div class="entity-header">
          <div>
            ${TermWithCues(entity, options, context)}
          </div>
      </div>`
}

function Row (row, options, context, subject) {
  const predicatesList = html`
      <ul class="property">
          ${row.properties.map(property => html`
              <li>${Entity(property, options, context)}</li>`)}
      </ul>`

  const valuesList = row.renderAs === 'List'
    ? html`
              <ol class="value">${row.values.map(value => html`
                  <li>${Entity(value, options, context)}</li>`)}
              </ol>`
    : html`
              <ul class="value">${row.values.map(value => html`
                  <li>${Entity(value, options, context)}</li>`)}
              </ul>`

  const control = getRowControl(subject, row.properties[0].term, options)
  const content = control
    ? html`<div class="value">
        <div class="row-controls">${control.render({ subject, predicate: control.predicate, values: row.values })}</div>
        ${valuesList}
      </div>`
    : valuesList

  return html`
      <div class="row">
          ${predicatesList}
          ${content}
      </div>`
}

function TermWithCues (entity, options, context) {
  const spans = []
  if (entity.label.vocab && options?.technicalCues) {
    spans.push(html`<span class="vocab">${entity.label.vocab}</span>`)
  }
  spans.push(Term(entity, options, context))

  const untaggedText = entity.term.termType === 'Literal' && entity.term.datatype?.equals(ns.xsd.string)
  if (entity.label.language || (options?.technicalCues && (entity.label.property || untaggedText))) {
    spans.push(LanguageCue(entity, options))
  }
  if (entity.label.datatype && options?.technicalCues) {
    spans.push(html`<span class="datatype">${entity.label.datatype.vocab}
        :${entity.label.datatype.value}</span>`)
  }

  if (options?.technicalCues && options.highlightLanguage && entity.label.language) {
    const isHighLight = entity.label.language === options.highlightLanguage
    return isHighLight
      ? html`
                <div lang=${entity.label.language}>${spans}</div>`
      : html`
                <div class="bring-down" lang=${entity.label.language}>${spans}</div>`
  }

  if (entity.label.language) return html`<div lang=${entity.label.language}>${spans}</div>`
  return html`
      <div>${spans}</div>`
}

function LanguageCue (entity, options) {
  const actual = entity.label.language
  // Language is content information; detailed fallback diagnostics are technical.
  if (!entity.label.property || !options?.technicalCues) return html`<span class="language">${actual || 'untagged'}</span>`
  const requested = options.highlightLanguage || options.preferredLanguages?.[0]
  const range = typeof requested === 'string' ? requested.toLowerCase() : ''
  const mismatch = actual && range && range !== '*' &&
    actual.toLowerCase() !== range && !actual.toLowerCase().startsWith(range + '-')
  const title = `Label language: ${actual || 'unspecified'}${range ? `; requested: ${requested}` : ''}.`
  if (mismatch) {
    return html`<mark class="language language-fallback" title="${title}"
                      tabindex="0" aria-label="${title}">${actual}</mark>`
  }
  return html`<span class="language" title="${title}">${actual || 'untagged'}</span>`
}

function Term (entity, options, context) {
  if (entity.renderAs === 'Image') {
    return html`
        <div class="img-container"><img alt="${entity.term.value}"
                                        src="${entity.term.value}"></div>`
  }

  if (entity.term.termType === 'Literal' && entity.presentation) {
    const { text, kind, machineValue } = entity.presentation
    if (kind === 'identifier') {
      return html`<code class="literal-identifier" title="${entity.term.value}">${text}</code>`
    }
    if (machineValue && (kind === 'date' || kind === 'dateTime')) {
      return html`<time datetime="${machineValue}" title="${entity.term.value}">${text}</time>`
    }
    return html`<span class="literal-value" data-kind="${kind}" title="${entity.term.value}">${text}</span>`
  }
  const anonymous = entity.term.termType === 'BlankNode' && !options?.technicalCues

  function maybeLink () {
    if (entity.term.termType === 'Literal') {
      return undefined
    }
    if (context.anchorFor.has(entity.term)) {
      return `#${context.anchorFor.get(entity.term)}`
    }
    if (entity.term.termType === 'NamedNode') {
      return entity.term.value
    }
    return undefined
  }

  const link = maybeLink()
  const reference = isUnlabeledBlankNode(entity, options)
  const label = reference ? (link ? '↪' : 'Details unavailable') : entity.label.value
  if (link && reference) {
    return html`<a href="${link}" title="View referenced details"
                   aria-label="View referenced details">${label}</a>`
  }
  if (link) {
    return html`<a href="${link}"
                   title="${anonymous ? nothing : entity.term.value}">${label}</a>`
  } else {
    return html`${label}`
  }
}

export { Entity }

# @zazuko/rdf-entity-webcomponent

## 4.10.0

### Minor Changes

- 7d7c1d6: Keep text language tags visible in readable mode and support opt-in translation selection
  using the existing preferredLanguages priorities. Preserve untagged values, non-text values and ordered
  RDF lists. Resource names follow the same language fallback policy as property values.
  In technical mode, identify untagged text consistently.

## 4.9.0

### Minor Changes

- c9b9380: Allow trusted hosts to render controls for a specific RDF subject and predicate.
  Controlled properties remain separate from compact grouping, including empty
  properties, while other resource rendering and the RDF dataset remain unchanged.

## 4.8.0

### Minor Changes

- ffe50a8: Add opt-in literal formatting with configurable property/datatype renderer rules.
  Provide localised dates, dateTimes, exact numeric display, booleans, monospace
  identifiers and explicit missing values. Preserve RDF terms and raw fallbacks,
  keep compact groups with different presentation policies separate, and reuse Intl
  instances within a render without caching RDF data between requests.

### Patch Changes

- 3cf10c0: Show unlabeled blank-node properties directly without a fallback heading. Preserve
  human labels, accessible links for repeated/cyclic references, simplified-mode
  types and technical-mode identifier inspection.
- daac091: Explain resource-label language in technical mode and subtly highlight a language
  that does not match the requested language range. Untagged labels remain neutral.
- 031f636: Wrap resource-page prose at normal word boundaries while allowing long IRIs and
  identifiers to fit narrow columns. Keep preformatted whitespace with local
  horizontal scrolling, preserving displayed values and link targets.

The `@lindas` package version was aligned to 4.7.0 in [#18](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/18). Older entries below retain the upstream release history.

## 4.7.1

### Patch Changes

- cb73858: Raise DOMPurify, Lodash, Vue and Vite minimum versions to reviewed security
  releases. Refresh compatible transitive dependencies in the shared workspace
  lockfile and update build tooling without changing the libraries' public APIs.

## 0.7.7

### Patch Changes

- cc60064: Fix language resolution for labels (closes #4)
- 14a58b6: Upgrade dependencies

## 0.7.6

### Patch Changes

- 6790006: Remove duplicate values

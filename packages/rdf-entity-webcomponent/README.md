# rdf-entity-webcomponent

A Web component that visualizes a dataset in (simple) tabular formats

## Usage

The element requires a single property `dataset` which conforms to
the [rdf-dataset spec](https://rdf.js.org/dataset-spec/)

Alternatively, one can directly specify turtle in the tag 

```html
<rdf-entity id="demo">
    <script type="text/turtle">
@prefix schema: <http://schema.org/> .
<http://tbbt.ld/john> a schema:Person ;
                      schema:name "John Doe" ;
                      schema:knows [
                            schema:name "Jane" ;
                        ] .
    </script>
</rdf-entity>
```

## Run the examples

```
npm install
npm run dev
```

See the [examples](./examples) folder for details

## Screenshot

![screenshot.png](./docs/screenshot.png)

## Literal formatting

Literal formatting is opt-in. Pass `literalFormatting: {}` to `EntityList` or
`createEntity` to enable the built-in XSD date, dateTime, boolean and numeric
formatters. The `<rdf-entity>` element accepts the same object as its JavaScript
`literalFormatting` property. The default is `false`, retaining the existing HTML.

```js
EntityList({ dataset, terms }, {
  preferredLanguages: ['fr'],
  literalFormatting: {
    timeZone: 'UTC',
    properties: {
      'http://schema.org/identifier': { renderer: 'identifier' }
    },
    datatypes: {
      'https://example.org/Missing': { renderer: 'missingValue' },
      'http://www.w3.org/2001/XMLSchema#decimal': {
        renderer: 'number', options: { maximumFractionDigits: 2 }
      }
    }
  }
})
```

Rules resolve by property IRI, then datatype IRI, then unchanged text. Use `false`
as a rule to disable formatting for one property/datatype. Rule values contain a
registered `renderer` name and optional flat `options`; configuration never contains
executable code. Identifier rules preserve lexical values and leading zeros in a
`code` element. The library has no application-specific property or datatype rules.

Built-in names are `date`, `dateTime`, `number`, `boolean`, `identifier`,
`missingValue` and `text`. Trusted JavaScript can extend the exported
`literalRenderers` registry through `createLiteralFormatter(config, locale, registry)`.
Each function receives the RDF literal and context (`locale`, renderer `options`,
`timeZone`, and render-scoped Intl helpers) and returns `{ text, machineValue? }` or
`undefined` for the raw fallback. `text` is always escaped by the HTML component.
`validateLiteralFormatting` is exported for hosts that validate configuration at
startup. Geometry and resource fetching are outside this feature.

The selected locale is taken from the host's `locale` option, otherwise the existing
`highlightLanguage` / first `preferredLanguages` entry, otherwise `en`. Unsupported
or invalid locale tags fall back to `en`. There is no separate locale map.
Standalone boolean/missing-value messages cover en/de/fr/it, with English fallback;
`trueLabel`, `falseLabel`, and `label` rule options can override those messages.

Formatting never changes RDF terms, labels, sorting keys or exported data. Equal
RDF values with different resolved presentation rules are not merged in compact
mode. Raw lexical values remain available in the HTML title and original dataset;
date markup also carries its machine-readable value.

Dates preserve the source calendar day, including date literals with offsets.
DateTimes with offsets display in the configured `timeZone` (default UTC), with
zone information in the default display. DateTimes without offsets preserve their
wall-clock fields. Initial support covers years 0001–9999, ordinary calendar dates
and dateTimes with at most three fractional-second digits; other lexical forms,
invalid dates, partial date types such as gYear, and unknown datatypes stay raw.
Date/dateTime options are passed to `Intl.DateTimeFormat`; timezone handling remains
controlled by the rules above.

Numbers retain lexical decimal precision and trailing zeros unless explicit Intl
number options request rounding. Integer subtypes use exact BigInt conversion and
range checks; decimals use exact numeric strings when supported by the runtime.
Older engines without exact-string support retain raw decimals. Scientific inputs
retain sufficient coefficient precision. Non-finite values, values requiring over
100 decimal places, exponents outside ±300 and exceptionally long numeric strings
remain raw; values are never truncated to meet these formatting limits.

Intl instances are reused only within one render. No RDF data is cached between
requests, and formatting performs no additional queries or network requests.

## Property-row controls

Trusted JavaScript hosts can attach controls to a specific RDF subject and
predicate, without changing RDF data or replacing the entity renderer:

```js
EntityList({ dataset, terms: [subject] }, {
  rowControls: [{
    subject, // RDF/JS NamedNode or BlankNode
    predicate, // RDF/JS NamedNode
    render: ({ values }) => html`<span>${values.length} items</span>`
  }]
})
```

Controls appear above the matching row's values. That row stays intact when
compact grouping is enabled or values would otherwise be split into separate
rows; unrelated rows keep their existing grouping. Empty controlled properties
remain visible, while explicitly ignored properties stay hidden. The callback
also receives `subject` and `predicate`, and may return a Lit template or escaped
text. It runs only during HTML rendering; no HTML is stored in the RDF model.
Matching uses RDF term equality (`getRowControl` is exported for custom renderers).
The `<rdf-entity>` element accepts the same array through its JavaScript
`rowControls` property, not an HTML attribute. No controls are retained between
renders. Hosts supply behaviour such as pagination; the library adds no queries.

## Properties

| Property             | Attribute             | Modifiers | Type      | Default                  | Description                                                                                               |
|----------------------|-----------------------|-----------|-----------|--------------------------|-----------------------------------------------------------------------------------------------------------|
| `dataset`            | false                 |           | `Object`  | undefined                | A [rdf-dataset](https://rdf.js.org/dataset-spec/)                                                         |
| `terms`              | false                 |           | `Array`   | undefined                | An array of [rdf-terms](https://rdf.js.org/data-model-spec/#term-interface) to be displayed with priority |
| `technicalCues`      | `technical-cues`      |           | `Boolean` | false                    | Display information such as languages or datatypes                                                        |
| `compactMode`        | `compact-mode`        |           | `Boolean` | false                    | Group repeated properties or values for a compact visualization                                           |
| `preferredLanguages` | `preferred-languages` |           | `Array`   | ['en', 'fr', 'de', 'it'] | A list of the languages to show in the labels, ordered by priority                                        |
| `embedBlankNodes`    | `embed-named-nodes`   |           | `Boolean` | false                    | Recursively embeds any blank node positioned as an object                                                 |
| `embedNamedNodes`    | `embed-blank-nodes`   |           | `Boolean` | false                    | Recursively embeds any named entity positioned as an object                                               |
| `embedLists`         | `embed-lists`         |           | `Boolean` | false                    | Display rdf-lists as ordered lists                                                                        |
| `highlightLanguage`  | `highlight-language`  |           | `Boolean` | false                    | Highlights literals matching prefered language                                                            |
| `maxLevel`           | `max-level`           |           | `Number`  | 3                        | The maximum depth of the trees                                                                            |
| `showImages`         | `show-images`         |           | `Boolean` | false                    | embeds images denoted by schema:image or foaf:img                                                         |

### Blank-node identifiers

Without technical cues, anonymous RDF nodes keep their human-readable label when
one exists. Unlabeled nodes show their properties directly in the existing nested
layout, without a heading. Repeated or cyclic references use a small arrow link
with the accessible name `View referenced details`. Undescribed nodes without a
navigation target show `Details unavailable`. Generated blank-node identifiers
are omitted from text and tooltips. Nested values, ordered lists and internal
links remain available; generated HTML anchors are retained for navigation.
Enable `technicalCues` (`technical-cues` on the web component) to inspect the
identifiers. Named-node IRIs, including ordinary fragment identifiers, are unchanged.
### Label language diagnostics

With `technicalCues` enabled, resource labels expose their selected language.
A tag outside `highlightLanguage` (or the first `preferredLanguages` entry) is
highlighted subtly; its tooltip reports both actual and requested language tags.
Language ranges are case-insensitive: `de` accepts `de-CH`, while `de-CH` falling
back to `de` is marked. Wildcard/no language preference has no mismatch warning.
Labels without a language tag show neutral `untagged` metadata. This describes
which label was selected; it does not assert that other labels do not exist.
Literal annotations and readable-mode labels are unchanged. The optional CSS
variables `--language-fallback-background` and `--language-fallback-color` allow
the highlight to be themed. No extra label lookup is needed.

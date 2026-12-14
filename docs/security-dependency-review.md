# Security dependency review

Historical review. See the [December 14 follow-up](security-followup-2026-12-14.md)
for the fresh audit, repaired lint checks and completed integration validation.

Checked on 2026-12-08 against committed revision
`310e4b524403f443b2b109a1c60edd103648e5fa` and the local upgrade branch.
This is a dependency and upgrade compatibility review, not a complete source-code
security audit. Nothing is pushed or published.

The current npm advisory database reports the following affected-package counts.
These include vulnerable dependencies and their affected ancestors; they are not
counts of distinct vulnerabilities or proven exploitable paths.

| Severity | Committed lockfile | Upgraded lockfile |
| --- | ---: | ---: |
| Critical | 5 | 0 |
| High | 45 | 6 |
| Moderate | 61 | 56 |
| Low | 3 | 1 |
| Total | 114 | 63 |

The machine-readable inventory, including remaining dependency paths, advisory
URLs and npm's proposed fixes, is in [security-dependency-audit.json](security-dependency-audit.json).
Advisory updates since the initial December 4 review changed these counts.

## Applied upgrades

| Dependency | Previous locked version | Reviewed locked version | Scope |
| --- | --- | --- | --- |
| DOMPurify | 3.4.13 | 3.5.1 | YASGUI, YASR and shared utilities; raise published dependency minimums |
| Lodash | 4.17.21 | 4.18.1 | CSVW and XLSX parsing; raise published dependency minimums |
| Vue and compiler | 3.5.25 | 3.5.47 | SPEX and graph layout; keep compiler/runtime versions aligned |
| Vite | 6.4.3 | 6.4.6 | Compatible development/build patches |
| Axios | 1.13.2 | 1.22.0 | Existing root override, same major |
| Undici | 6.22.0 | 6.29.2 | Same-major transitive HTTP fixes |
| cross-spawn | 7.0.6 | 7.1.2 | Existing root override, same major |
| js-yaml | 4.1.1 | 4.3.2 | Existing root override, same major |
| nanoid | 3.3.11 | 3.3.20 | Existing root override, same major |
| node-forge | 1.3.3 | 1.4.4 | Scoped same-major override; preserve development certificate generation |
| websocket-driver | 0.7.4 | 0.8.3 | Scoped compatibility exception, covered by WebSocket regression tests |
| Webpack | 5.109.2 | 5.113.0 | Same-major production bundler upgrade |

The lockfile also refreshes compatible versions of Ajv, minimatch, Rollup,
Handlebars, flatted, follow-redirects, qs and other transitive dependencies.
Older minimatch major lines still have outstanding advisories; their patch
updates do not eliminate every finding.

The websocket-driver override changes a pre-1.0 minor version. It disables
obsolete draft-75/76 protocols by default while retaining modern RFC 6455
WebSockets. Regression tests exercise the consuming Faye API for text, binary,
ping/pong and message size enforcement. See the
[upstream changelog](https://github.com/faye/websocket-driver-node/blob/main/CHANGELOG.md).

GitHub-hosted CI checkout/setup-node actions are upgraded to v6 and pinned to
verified commit IDs. Their Node 24 action runtime is separate from the Node
versions selected for the project. These workflows use `ubuntu-latest` runners.

## Outstanding high-severity findings

### H1: query-string / decode-uri-component

YASQE uses query-string 6.14.1 to parse share links in
`packages/yasqe/src/index.ts:839` (`getUrlParams`, `configToQueryParams`). The installed
decoder has denial-of-service advisories involving malformed percent encoding.
The supported upstream query-string fix proposed by npm is 10.0.0, which requires
Node >=22 and changes module/type exports. Keep this as a separately tested
share-link migration rather than a forced override of its decoder dependency.

Source: [decoder advisory](https://github.com/advisories/GHSA-qr28-fpjm-wq7f).

### H2: serialize-javascript

The existing root override holds serialize-javascript at major 6. The patched
7.1.3 release requires Node >=20. Consumers include build/test tools; removing
the major-6 hold needs a runtime policy decision and serialization/build
regression checks. npm's proposed downgrade to ancient Mocha releases is not a
safe remediation.

Sources: [code-execution advisory](https://github.com/advisories/GHSA-5c6j-r48x-rmvq),
[serialization advisory](https://github.com/advisories/GHSA-m5mm-p8h7-m29v).

### H3: ExcelJS / unzipper

ExcelJS 4.4.0 depends on unzipper 0.10.x. The patched unzipper release starts at
0.12.4, outside ExcelJS's declared pre-1.0 compatibility range. This requires a
targeted streaming XLSX and archive-handling migration; downgrading ExcelJS to
1.7.0, as npm proposes, is not safe.

The inspected ExcelJS streaming reader uses `unzipper.Parse({ forceStream: true })`
in `node_modules/exceljs/lib/stream/xlsx/workbook-reader.js:82`. The advisory concerns
filesystem extraction; no direct `unzipper.Extract` call was found in the
repository's ExcelJS parsing path. This limits the observed exposure but does
not remove the dependency advisory. ExcelJS and the published XLSX-parser alias
are also counted as affected ancestors.

Source: [Zip Slip advisory](https://github.com/advisories/GHSA-2756-j7rr-9464).

## Compatibility holds and other follow-up work

- Keep webpack-dev-server at 5.2.2. Newer 5.2.x releases pull selfsigned 5.5 and
  an X.509 dependency declaring Node >=20. Apply the leaf WebSocket, certificate,
  middleware and HTTP fixes that can be tested independently. Development-server
  advisories remain; this hold is a compatibility tradeoff, not a complete fix.
- Keep upstream `@zazuko/rdf-parser-csvw` at 0.17.0: 0.17.1 pulls Commander 15,
  requiring Node >=22.12. CSV parsing itself still needs migration from
  csv-parse 5 to a patched 7.x release, with CSVW conformance tests.
- Glob/minimatch, ESLint/TypeScript tooling, coverage/snapshot tooling, Workbox,
  SHACL tooling, uuid and Codecov require separate compatibility work. Do not
  apply npm's blanket `--force` fixes or suggested historical downgrades.
- The repository declares Node >=18, but some existing tooling already declares
  Node >=20. Passing Node 18 unit tests does not establish support for every
  build, release and development-server path under Node 18.

Root overrides and the workspace lockfile protect this repository's dependency
tree. They are not inherited by consumers installing published packages. Direct
runtime dependency minimums are raised where possible; transitive consumer fixes
may still require upstream releases or downstream overrides.

## Repository maintenance and validation

The root workspace lockfile is authoritative. Seven historical standalone
package lockfiles are removed and ignored; README installation instructions now
use the workspace root. Existing Dependabot proposals were reviewed for their
dependency changes rather than merged wholesale, because several contain old
monorepo changes. No remote PR is merged, closed or created.

The patch changeset covers all eight edited workspace manifests. Changesets'
base branch is corrected from `main` to the repository's `master` branch.

Validation includes clean installation, uncached workspace builds, the YASGUI
production bundle, SPEX application/library builds and non-Docker unit tests.
The WebSocket/certificate regression suite passes on Node 18.20.8 and 22.23.3.
The final non-Docker build/test run completes all 31 tasks; the final YASGUI
production build passes with existing Sass deprecation warnings. npm 10 accepts
the final lockfile in an offline `npm ci --dry-run --legacy-peer-deps` check, and
Changesets validates eight patch releases with no minor or major releases.

The full cube-hierarchy-query integration suite could not be verified because
GHCR denies access to `ghcr.io/zazuko/fuseki-geosparql:v2.1`; this also failed
before the dependency upgrades. Linting is blocked by existing missing
`eslint-plugin-require-extensions` configuration and an ESM/CommonJS mismatch in
the graph-layout ESLint configuration. These failures are not suppressed or
represented as passing checks.

### Follow-up regression coverage — 2026-12-09

Six browser regressions now exercise the rebuilt production bundles: executable
markup removal and safe formatting, RDF literal/IRI rendering after a query,
tab persistence, endpoint-history suggestions, SPEX settings, and reactive graph
layout. Eight transport/security checks pass on Node 18 and 22, including
redirect credential scoping, decompression, cancellation and HTTP errors.
An isolated consumer installs the packed CSVW parser with its own dependencies
and no root overrides, then imports it and parses CSV. All 31 existing non-Docker
build/test tasks pass as well.

CI runs the production builds and focused upgrade checks in an independent job
and requires that job before release. Browser tests currently cover Chromium;
this is additional regression evidence, not a guarantee of all-browser safety.
The exact Fuseki image was retried and remains inaccessible. See the
[open-PR review](pull-request-review.md) for merge recommendations; nothing was
merged or approved.

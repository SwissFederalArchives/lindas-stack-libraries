# Lint and security follow-up — December 14, 2026

Fresh root-workspace `npm audit --json --audit-level=critical` reports **0 critical,
6 high, 69 moderate and 1 low** affected packages (76 total, including affected
ancestors). It exits successfully. These are current registry results, separate
from the historical December 8 snapshot; this is not a clean-audit claim.

CI now blocks on lint failures and critical npm advisories. Publishing also
requires the security-audit job to pass. High and lower findings remain visible
in the audit output but do not block this critical-severity gate.

Remaining high-severity dependency paths:

- `query-string` → `decode-uri-component`: npm proposes query-string 10, a major
  upgrade requiring Node 22; the repository still supports Node 18.
- `serialize-javascript`: the patched 7.1.3 release requires Node 20. The current
  major-version override therefore needs a coordinated tooling/runtime review.
- `exceljs` → `unzipper`: patched unzipper 0.12.5 is outside ExcelJS's declared
  0.10 range. npm's proposed ExcelJS 1.7.0 downgrade needs compatibility review.

Lint now checks maintained TypeScript/Vue sources and handwritten JavaScript
tests, excluding generated JavaScript and declarations. Missing ESLint plugins,
the graph's ESM configuration, and type-only imports are corrected. Hierarchy
runtime imports now use the LINDAS packages already declared in its manifest;
its RDF types are declared explicitly. Lint commands no longer rewrite source.

Validation: full build; all seven configured lint tasks without cache; unit
tests outside hierarchy-query; all 17 hierarchy integration tests; production
browser builds and six browser regressions; eight transport regressions; and the
isolated CSVW package consumer test. The workspace lockfile also passes npm's
clean-install dry run.

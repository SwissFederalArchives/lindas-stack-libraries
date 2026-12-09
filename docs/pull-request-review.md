# Open pull request review — 2026-12-09

**No existing open PR is recommended for merging as-is.** No PR was merged,
closed, rebased or marked approved. No changesets were pushed to these branches:
none met the safe-to-merge criterion, and a release note would not fix the
underlying scope or validation issues.

All 36 open PR heads were fetched and their actual diffs compared with
`origin/master`. GitHub's last reported checks are unsuccessful or absent;
the available check logs have expired (HTTP 410), so their failures cannot be
attributed confidently to the dependency changes.

| PRs | Actual scope | Recommendation |
| --- | --- | --- |
| [37](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/37) | Only the Clownface package lockfile; also introduces TypeScript 6, beyond the advertised Handlebars patch | Do not merge as-is |
| [38](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/38), [39](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/39), [40](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/40) | Only historical package lockfiles, with additional dependency churn | Do not merge as-is |
| [41](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/41) | Only the webcomponent package lockfile; Vite 4 → 6 and Rollup 3 → 4 | Do not merge as-is |
| [42](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/42), [43](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/43) | Only the hierarchy-query package lockfile; also changes Axios, Mocha, wait-on and other major versions | Do not merge as-is |
| 8, 11–17, 19, 21, 22, 24–29, 31, 32, 34–36 (22 PRs) | Each changes 410 files, including unrelated monorepo/configuration changes, and has merge conflicts | Recreate or rebase to isolate the intended dependency fix before reviewing compatibility |
| 3–7 (5 PRs) | Each changes 196 files, including unrelated root dependencies and generated sources, and has merge conflicts | Recreate or rebase before review |
| [1](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/1), [2](https://github.com/SwissFederalArchives/lindas-stack-libraries/pull/2) | Each changes 381 files and has conflicts, although its title only advertises an Actions upgrade | The Actions v6 changes are reasonable on hosted runners, but these complete PR diffs are not ready |

Package-level lockfiles do not control the root npm workspace installation.
Updating them alone does not deliver the advertised security fixes to this
repository or to consumers of the published libraries. Several proposed target
versions have also been superseded by further security releases.

The consolidated `chore/safe-security-upgrades` branch already contains the
compatible dependency updates and an eight-package patch changeset. Its root
lockfile uses follow-redirects 1.16.3, Axios 1.22.0, Vite 6.4.6, picomatch 2.3.2
on the affected major-2 line, and Handlebars 4.7.10. Review that branch as the
replacement for the old lockfile-only proposals, subject to the remaining
risks documented in [security-dependency-review.md](security-dependency-review.md).

The follow-up tests exercise real production bundles in a browser, HTTP
redirects/credentials/decompression/cancellation, and a packed CSVW parser in an
isolated consumer with no workspace overrides. The existing Fuseki integration
suite remains blocked: pulling its exact `v2.1` image still returns `denied`.
This blocker is not bypassed or represented as a passing integration run.

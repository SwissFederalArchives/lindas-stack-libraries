# @zazuko/shacl-test

## 4.7.1

### Patch Changes

- 7c4f349: Compare complete RDF validation reports independently of blank-node labels and
  serialization order. Preserve existing approval files and failure reports, expose
  the same generic comparison as the rdf-compare CLI, and test it through npm test.

## 0.1.1

### Patch Changes

- 0a192ef: Make `--filter` case-insensitive

## 0.1.0

### Minor Changes

- 5ccb3a0: First version, based on https://github.com/zazuko/cube-link/tree/v0.2.2/test

### Patch Changes

- 43d5177: Added an option `--command` to use an alternative to `barnard59 shacl`

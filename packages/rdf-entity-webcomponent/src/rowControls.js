/** Trusted host extensions are scoped to one RDF subject/predicate pair. */
export const getRowControl = (subject, predicate, options) => options.rowControls?.find(
  control => control.subject.equals(subject) && control.predicate.equals(predicate))

export const validateRowControls = controls => {
  if (controls === undefined || controls === null) return
  if (!Array.isArray(controls) || controls.some(control =>
    !['NamedNode', 'BlankNode'].includes(control?.subject?.termType) ||
    typeof control.subject.equals !== 'function' ||
    control.predicate?.termType !== 'NamedNode' ||
    typeof control.predicate.equals !== 'function' ||
    typeof control.render !== 'function')) {
    throw new TypeError('rowControls must be an array of RDF subject/predicate pairs with a render function')
  }
}

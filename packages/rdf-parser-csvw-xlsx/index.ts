import type { Readable } from 'stream'
import assign from 'lodash/assign.js'
import type { Options as CsvwOptions } from '@lindas/rdf-parser-csvw'
import ObjectParserTransform from '@lindas/rdf-parser-csvw/lib/ObjectParserTransform.js'
import type { Options as XlsxOptions } from './lib/XlsxToObjectTransform.js'
import XlsxToObjectTransform from './lib/XlsxToObjectTransform.js'

type Options = XlsxOptions & CsvwOptions

export default class Parser {
  private readonly options: Partial<Options> | undefined

  constructor(options?: Partial<Options>) {
    this.options = options
  }

  import(input: Readable, options?: Partial<Options>) {
    options = assign({}, this.options, options)

    const reader = new XlsxToObjectTransform(options)
    const output = new ObjectParserTransform(options)

    input.on('end', () => {
      if (!output.readable) {
        output.emit('end')
      }
    })

    input.on('error', err => {
      output.emit('error', err)
    })

    input.pipe(reader).pipe(output)

    return output
  }

  static import(input: Readable, options: Options) {
    return (new Parser(options)).import(input)
  }
}

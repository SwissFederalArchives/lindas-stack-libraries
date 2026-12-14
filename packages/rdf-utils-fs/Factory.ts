import type { Environment } from '@rdfjs/environment/Environment.js'
import type { FormatsFactory } from '@rdfjs/formats/Factory.js'
import type { Stream } from '@rdfjs/types'
import type { Readable } from 'readable-stream'
import type { FromFileOpts } from './fromFile.js'
import fromFile from './fromFile.js'
import type { ToFileOpts } from './toFile.js'
import toFile from './toFile.js'

interface FromFile {
  (filename: string | URL, opts?: FromFileOpts): Stream & Readable
}

interface ToFile {
  (stream: Stream, filename: string | URL, opts?: ToFileOpts): Promise<void>
}

interface Factory {
  fromFile: FromFile
  toFile: ToFile
}

export default class FsUtilsFactory implements Factory {
  fromFile!: FromFile
  toFile!: ToFile

  init(this: Environment<Factory | FormatsFactory>) {
    this.fromFile = fromFile.bind(null, this)
    this.toFile = toFile.bind(null, this)
  }
}

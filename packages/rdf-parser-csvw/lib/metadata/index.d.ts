import type { DatasetCore } from '@rdfjs/types';
import type { Factory } from '../Factory.js';
import Metadata from './Metadata.js';
interface Options {
    baseIRI: string;
    factory: Factory;
    timezone?: string;
    strictPropertyEscaping?: boolean;
}
export default function metadata(input: Metadata | DatasetCore | undefined, { baseIRI, factory, timezone, strictPropertyEscaping }: Options): Metadata;
export {};

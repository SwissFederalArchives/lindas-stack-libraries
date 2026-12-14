import type { Term } from '@rdfjs/types';
import type { MultiPointer } from 'clownface';
import type { SparqlTemplateResult } from '@tpluscode/sparql-builder';
export declare function anyPath(subject: Term, path: MultiPointer, level: number): SparqlTemplateResult;
export declare function requiredPath(subject: Term, path: MultiPointer, level: number): SparqlTemplateResult;

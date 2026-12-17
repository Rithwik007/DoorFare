import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSample } from '../src/index.ts';
import { must } from './assertions.ts';

export const sampleText = readFileSync(join(import.meta.dirname,'../../../sample/doorfare-sample.json'),'utf8');
export const sample = must(parseSample(JSON.parse(sampleText)));

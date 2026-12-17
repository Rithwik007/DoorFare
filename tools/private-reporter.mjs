import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';
import { unsafe } from './privacy.mts';

export default async function* report(source) {
  let output = '';
  for await (const chunk of Readable.from(source).pipe(new spec())) output += chunk;
  // Strip local stack frame prefixes before checking the rendered diagnostics.
  output = output.replace(/file:\/\/\//g, '');
  if (unsafe(output)) {
    process.exitCode = 1;
    yield 'Privacy check failed. Test output withheld.\n';
    return;
  }
  yield output;
}

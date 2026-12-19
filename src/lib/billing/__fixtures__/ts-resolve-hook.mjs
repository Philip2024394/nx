/**
 * Test-only ESM resolver hook — appends `.ts` to extension-less relative
 * specifiers. Used ONLY by the CC-W3-1 integration harness so Node's
 * `--experimental-strip-types` can load `store.ts` (which uses
 * extension-less relative imports that webpack/Next resolve for us at
 * runtime but Node's native ESM resolver does not).
 *
 * Not imported by any production module. Not registered anywhere outside
 * the integration-test spawn invocation.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function resolve(specifier, context, nextResolve) {
  const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
  const hasExtension = /\.[a-z0-9]+$/i.test(specifier);
  if (isRelative && !hasExtension && context.parentURL) {
    const candidates = [`${specifier}.ts`, `${specifier}.tsx`, `${specifier}/index.ts`];
    for (const c of candidates) {
      try {
        const url = new URL(c, context.parentURL);
        if (url.protocol === 'file:' && existsSync(fileURLToPath(url))) {
          return nextResolve(c, context);
        }
      } catch {
        /* try next candidate */
      }
    }
  }
  return nextResolve(specifier, context);
}

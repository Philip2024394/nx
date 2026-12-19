/**
 * Registers the test-only ESM resolver hook. Spawned via `--import` so
 * the hook is active before any application module is loaded.
 */
import { register } from 'node:module';

// import.meta.url is already a file:// URL string. The second argument
// to register() is the parent URL — pass it as-is. (Wrapping it in
// pathToFileURL() produced a double-file:// URL and broke resolution
// when cwd was a temp dir.)
register('./ts-resolve-hook.mjs', import.meta.url);

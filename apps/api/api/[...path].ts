// Vercel catch-all function: every /api/* request routes here.
// esbuild resolves the .js specifier to the .ts source at bundle time.
export { default } from '../src/serverless.js';

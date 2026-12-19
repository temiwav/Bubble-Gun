// Vercel catch-all function: every request routes to the compiled Express app.
// The src tree is built to dist/ by the project buildCommand, so the bundler
// only needs to trace plain JS (no tsconfig/typecheck at function build time).
export { default } from '../dist/serverless.js';

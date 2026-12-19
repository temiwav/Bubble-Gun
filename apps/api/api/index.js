// Vercel function: vercel.json rewrites every request here, and the Express
// app sees the original URL (e.g. /api/v1/health).
// src/ is built to dist/ by the project buildCommand so the bundler traces
// plain JS only — no tsconfig/typecheck at function build time.
export { default } from '../dist/serverless.js';

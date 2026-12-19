// Test-only shim: real middleware tests use locals.runtime.env, while the
// production Worker uses this binding from cloudflare:workers.
export const env = {};

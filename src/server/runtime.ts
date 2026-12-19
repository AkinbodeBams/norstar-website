import type { RuntimeEnv } from "./locals";

/** Tests provide plain runtime.env data; Astro v7 exposes a throwing getter instead. */
export function testRuntimeEnv(locals: unknown): RuntimeEnv | undefined {
  const runtime = (locals as { runtime?: { env?: RuntimeEnv } } | undefined)?.runtime;
  if (!runtime) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(runtime, "env");
  return descriptor && "value" in descriptor ? descriptor.value as RuntimeEnv | undefined : undefined;
}

export function executionContext(locals: unknown): { waitUntil(promise: Promise<unknown>): void } | undefined {
  const runtime = (locals as { runtime?: { ctx?: { waitUntil(promise: Promise<unknown>): void } } } | undefined)?.runtime;
  const descriptor = runtime ? Object.getOwnPropertyDescriptor(runtime, "ctx") : undefined;
  if (descriptor && "value" in descriptor && descriptor.value) return descriptor.value;
  return (locals as { cfContext?: { waitUntil(promise: Promise<unknown>): void } } | undefined)?.cfContext;
}

/** Platform-specific binding: available in Workers, absent in Node prerender. */
export async function workerBindings(): Promise<RuntimeEnv> {
  try {
    const { env } = await import("cloudflare:workers");
    return env;
  } catch {
    return {};
  }
}

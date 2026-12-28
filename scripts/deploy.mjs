// npm run deploy: build, migrate the production database, then deploy the Worker.
// Settings come from .env.deploy (never commit it) or the environment.
import { execSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

if (existsSync(".env.deploy")) process.loadEnvFile(".env.deploy");
// The production origin is approved (norstarbf.com routes in wrangler.jsonc).
// A build without it ships robots.txt "Disallow: /", an empty sitemap and
// noindex pages — Search Console watched exactly that happen in December 2026.
if (!process.env.SITE_URL) {
  process.env.SITE_URL = "https://norstarbf.com";
  console.log("SITE_URL not set; building for https://norstarbf.com");
}
const { DEPLOY_SSH_HOST: host, DEPLOY_DB_PORT: dbPort = "5432" } = process.env;
// DATABASE_URL counts only on Cloudflare's build: on a laptop it usually means the local database.
const url = process.env.DEPLOY_DATABASE_URL || (process.env.WORKERS_CI ? process.env.DATABASE_URL : undefined);

const run = (command, env = {}) => execSync(command, { stdio: "inherit", env: { ...process.env, ...env } });
const open = (port) => new Promise((resolve) => {
  const socket = net.connect(port, "127.0.0.1");
  socket.once("connect", () => { socket.destroy(); resolve(true); });
  socket.once("error", () => resolve(false));
});

// Build servers have no SSH setup, so the key and server fingerprint come from secrets.
function sshIdentity() {
  const { DEPLOY_SSH_KEY_B64: key, DEPLOY_SSH_KNOWN_HOSTS: knownHosts } = process.env;
  if (!key) return { args: [], remove: () => {} };
  if (!knownHosts) throw new Error("Set DEPLOY_SSH_KNOWN_HOSTS together with DEPLOY_SSH_KEY_B64.");
  const dir = mkdtempSync(join(tmpdir(), "deploy-"));
  writeFileSync(join(dir, "key"), Buffer.from(key, "base64"), { mode: 0o600 });
  writeFileSync(join(dir, "known_hosts"), `${knownHosts.trim()}\n`);
  return {
    args: ["-i", join(dir, "key"), "-o", "IdentitiesOnly=yes", "-o", `UserKnownHostsFile=${join(dir, "known_hosts")}`],
    remove: () => rmSync(dir, { recursive: true, force: true }),
  };
}

async function migrate() {
  let tunnel;
  let identity;
  if (host) {
    const port = Number(new URL(url).port || 5432);
    if (await open(port)) throw new Error(`Port ${port} is already in use. Close that program or change the port.`);
    identity = sshIdentity();
    tunnel = spawn("ssh", [...identity.args, "-N", "-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes",
      "-L", `${port}:127.0.0.1:${dbPort}`, host], { stdio: "inherit" });
    tunnel.on("error", () => {});
  }
  try {
    for (let i = 0; tunnel && !(await open(Number(new URL(url).port || 5432))); i++) {
      if (tunnel.exitCode !== null || i > 60) throw new Error("The SSH tunnel did not open.");
      await sleep(500);
    }
    run("npm run db:migrate", { DATABASE_URL: url });
  } finally {
    tunnel?.kill();
    identity?.remove();
  }
}

try {
  // No fallback: without this the migration would silently hit the local database.
  if (!url) throw new Error("Set DATABASE_URL as a build secret, or DEPLOY_DATABASE_URL in .env.deploy.");
  run("npm run build");
  await migrate();
  // Deploy the adapter's build-output config: the root wrangler.jsonc has no
  // main/assets, so a bare `wrangler deploy` would push an empty worker.
  run("npx wrangler deploy -c dist/server/wrangler.json");
} catch (error) {
  console.error(`\nDeploy stopped: ${error.message}`);
  process.exit(1);
}

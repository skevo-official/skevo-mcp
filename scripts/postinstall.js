import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

async function hasValidCredentials() {
  try {
    const auth = JSON.parse(await readFile(join(homedir(), ".skevo-mcp", "auth.json"), "utf8"));
    if (!auth || typeof auth !== "object" || Array.isArray(auth)) return false;
    const hasValidAccessToken = typeof auth.access_token === "string" && auth.access_token.length > 0 &&
      (!auth.expires_at || auth.expires_at > Date.now());
    const hasRefreshCredentials = typeof auth.refresh_token === "string" && auth.refresh_token.length > 0 &&
      typeof auth.client_id === "string" && auth.client_id.length > 0 &&
      typeof auth.authorization_server === "string" && auth.authorization_server.length > 0;
    return hasValidAccessToken || hasRefreshCredentials;
  } catch {
    return false;
  }
}

if (process.env.CI === "true" || process.env.SKEVO_SKIP_POSTINSTALL === "1") {
  process.exit(0);
}

if (await hasValidCredentials()) {
  process.stderr.write("[skevo-mcp] Already signed in to Skevo.\n");
  process.exit(0);
}

const cliPath = fileURLToPath(new URL("../bin/skevo-mcp.mjs", import.meta.url));
const child = spawn(process.execPath, [cliPath, "--login"], {
  env: { ...process.env, SKEVO_POSTINSTALL: "1" },
  stdio: "inherit",
});

await new Promise((resolve) => {
  let settled = false;
  const finish = (code) => {
    if (settled) return;
    settled = true;
    if (code !== 0) process.exitCode = code ?? 1;
    resolve();
  };
  child.once("error", (error) => {
    process.stderr.write(`[skevo-mcp] Could not start sign-in: ${error.message}\n`);
    finish(1);
  });
  child.once("close", finish);
});

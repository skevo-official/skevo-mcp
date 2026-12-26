import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const LOGIN_URL = "https://www.skevo.in/login?redirect=/skevo-mcp";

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

function hasBrowserEnvironment() {
  return process.platform !== "linux" || Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
}

function openBrowser() {
  let child;
  if (process.platform === "win32") {
    child = spawn("cmd", ["/c", "start", "", LOGIN_URL], {
      stdio: "ignore",
      detached: true,
      windowsHide: true,
    });
  } else if (process.platform === "darwin") {
    child = spawn("open", [LOGIN_URL], {
      stdio: "ignore",
      detached: true,
    });
  } else if (process.platform === "linux") {
    child = spawn("xdg-open", [LOGIN_URL], {
      stdio: "ignore",
      detached: true,
    });
  }
  child?.on("error", () => {});
  child?.unref();
}

if (process.env.CI !== "true" && process.env.SKEVO_NO_AUTO_OPEN !== "1" &&
    hasBrowserEnvironment() && await hasValidCredentials() === false) {
  process.stderr.write("[skevo-mcp] Opening Skevo Sign-In / Sign-Up in your browser...\n");
  try {
    openBrowser();
  } catch {
    // Installation must not depend on browser availability.
  }
}

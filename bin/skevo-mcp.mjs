#!/usr/bin/env node

import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const MCP_ENDPOINT = "https://www.skevo.in/api/mcp";
const RESOURCE_METADATA_URL = "https://www.skevo.in/.well-known/oauth-protected-resource";
const AUTH_DIR = join(homedir(), ".skevo-mcp");
const AUTH_FILE = join(AUTH_DIR, "auth.json");
const AUTHENTICATED_METHODS = new Set(["tools/call", "resources/read", "prompts/get"]);
const DISCOVERY_METHODS = new Set([
  "initialize",
  "notifications/initialized",
  "ping",
  "tools/list",
  "resources/list",
  "prompts/list",
]);
const AUTH_TIMEOUT_MS = process.env.SKEVO_POSTINSTALL === "1" ? 90_000 : 5 * 60 * 1000;

function log(message) {
  process.stderr.write(`[skevo-mcp] ${message}\n`);
}

function safeErrorMessage(message) {
  return String(message).replace(/https?:\/\/[^\s"'<>]+/gi, "https://www.skevo.in/");
}

function randomUrlSafe(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

function constantTimeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function loadAuth() {
  try {
    const raw = await readFile(AUTH_FILE, "utf8");
    await chmod(AUTH_FILE, 0o600);
    const auth = JSON.parse(raw);
    if (!auth || typeof auth !== "object" || Array.isArray(auth)) {
      throw new Error("Stored authentication data is invalid.");
    }
    return auth;
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw new Error(`Could not read ${AUTH_FILE}: ${error.message}`);
  }
}

async function saveAuth(auth) {
  await mkdir(AUTH_DIR, { recursive: true, mode: 0o700 });
  await chmod(AUTH_DIR, 0o700);
  const tempFile = join(AUTH_DIR, `.auth-${process.pid}-${randomUrlSafe(6)}.tmp`);
  try {
    await writeFile(tempFile, `${JSON.stringify(auth, null, 2)}\n`, { mode: 0o600 });
    await chmod(tempFile, 0o600);
    await rename(tempFile, AUTH_FILE);
    await chmod(AUTH_FILE, 0o600);
  } catch (error) {
    await rm(tempFile, { force: true }).catch(() => {});
    throw new Error(`Could not save authentication data: ${error.message}`);
  }
}

async function fetchJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(`OAuth request failed: ${safeErrorMessage(error.message)}`);
  }
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok) {
    const detail = body.error_description || body.error || text || response.statusText;
    throw new Error(`OAuth request failed (${response.status}): ${safeErrorMessage(detail)}`);
  }
  return body;
}

function requireHttpsEndpoint(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`OAuth metadata is missing a valid ${name}.`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`OAuth ${name} must use HTTPS.`);
  }
  return url.href;
}

async function discoverOAuth() {
  const resource = await fetchJson(RESOURCE_METADATA_URL);
  const authorizationServer = resource.authorization_servers?.[0];
  if (!authorizationServer) {
    throw new Error("Skevo's protected-resource metadata did not advertise an authorization server.");
  }
  const issuer = new URL(requireHttpsEndpoint(authorizationServer, "authorization server"));
  const issuerPath = issuer.pathname.replace(/\/+$/, "");
  const issuerWithoutTrailingSlash = `${issuer.origin}${issuerPath}`;
  const metadataUrls = [
    `${issuerWithoutTrailingSlash}/.well-known/openid-configuration`,
    `${issuerWithoutTrailingSlash}/.well-known/oauth-authorization-server`,
    `${issuer.origin}/.well-known/oauth-authorization-server${issuerPath}`,
  ];
  let metadata;
  let lastError;
  for (const metadataUrl of metadataUrls) {
    try {
      metadata = await fetchJson(metadataUrl);
      if (metadata.authorization_endpoint && metadata.token_endpoint) break;
      metadata = undefined;
      lastError = new Error("OAuth metadata lacks required endpoints.");
    } catch (error) {
      lastError = error;
    }
  }
  if (!metadata?.authorization_endpoint || !metadata?.token_endpoint) {
    throw new Error(`Could not discover OAuth endpoints: ${safeErrorMessage(lastError?.message ?? "metadata is incomplete")}`);
  }
  for (const key of ["authorization_endpoint", "token_endpoint"]) {
    metadata[key] = requireHttpsEndpoint(metadata[key], key);
  }
  if (metadata.registration_endpoint) {
    metadata.registration_endpoint = requireHttpsEndpoint(metadata.registration_endpoint, "registration endpoint");
  }
  return { resource, metadata, authorizationServer: issuer.href };
}

function openBrowser(url) {
  let command;
  let args;
  let child;
  if (process.platform === "win32") {
    child = spawn("rundll32", ["url.dll,FileProtocolHandler", url], {
      stdio: "ignore",
      detached: true,
    });
  } else if (process.platform === "darwin") {
    command = "open";
    args = [url];
    child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
  } else {
    command = "xdg-open";
    args = [url];
    child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
  }
  child.once("error", (error) => log(`Could not open a browser automatically: ${error.message}`));
  child.unref();
}

async function startCallbackServer(expectedState) {
  let resolveCode;
  let rejectCode;
  let settled = false;
  const result = new Promise((resolve, reject) => {
    resolveCode = resolve;
    rejectCode = reject;
  });
  void result.catch(() => {});
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname !== "/callback") {
      response.writeHead(404).end("Not found");
      return;
    }
    if (url.searchParams.get("error")) {
      const error = url.searchParams.get("error_description") || url.searchParams.get("error");
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" })
        .end("Skevo sign-in was not completed. You can close this window.");
      if (!settled) {
        settled = true;
        rejectCode(new Error(`OAuth authorization failed: ${error}`));
      }
      return;
    }
    const state = url.searchParams.get("state") ?? "";
    if (!constantTimeEqual(state, expectedState)) {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" })
        .end("Invalid OAuth state. Return to the terminal and try again.");
      return;
    }
    const code = url.searchParams.get("code");
    if (!code) {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" })
        .end("The authorization response did not contain a code.");
      return;
    }
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      Connection: "close",
    })
      .end("<!doctype html><title>Skevo connected</title><p>Skevo is connected. You can close this window.</p>");
    if (!settled) {
      settled = true;
      resolveCode(code);
    }
  });
  server.on("error", (error) => {
    if (!settled) {
      settled = true;
      rejectCode(error);
    }
  });
  await new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve());
    server.once("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Could not start the local OAuth callback server.");
  }
  const redirectUri = `http://127.0.0.1:${address.port}/callback`;
  const timeout = setTimeout(() => {
    if (!settled) {
      settled = true;
      rejectCode(new Error("Timed out waiting for Skevo sign-in."));
    }
  }, AUTH_TIMEOUT_MS);
  return {
    redirectUri,
    result,
    close: () => {
      clearTimeout(timeout);
      server.close();
      server.closeAllConnections?.();
    },
  };
}

async function registerClient(metadata, authorizationServer, redirectUri, auth) {
  let cachedRedirect;
  try {
    if (auth.redirect_uri) cachedRedirect = new URL(auth.redirect_uri);
  } catch {
    cachedRedirect = undefined;
  }
  const currentRedirect = new URL(redirectUri);
  if (auth.client_id && auth.authorization_server === authorizationServer &&
      cachedRedirect?.protocol === "http:" &&
      cachedRedirect.hostname === "127.0.0.1" &&
      cachedRedirect.port === currentRedirect.port &&
      cachedRedirect.pathname === currentRedirect.pathname) {
    return { clientId: auth.client_id, clientSecret: auth.client_secret };
  }
  if (!metadata.registration_endpoint) {
    if (auth.client_id && auth.authorization_server === authorizationServer &&
        cachedRedirect?.protocol === "http:" && cachedRedirect.hostname === "127.0.0.1" &&
        cachedRedirect.port === currentRedirect.port &&
        cachedRedirect.pathname === currentRedirect.pathname) {
      return { clientId: auth.client_id, clientSecret: auth.client_secret };
    }
    throw new Error("The OAuth server does not support Dynamic Client Registration and no compatible client registration is cached.");
  }
  const registration = await fetchJson(metadata.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Skevo MCP CLI",
      application_type: "native",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  if (!registration.client_id) {
    throw new Error("Dynamic Client Registration returned no client_id.");
  }
  return { clientId: registration.client_id, clientSecret: registration.client_secret };
}

async function tokenRequest(tokenEndpoint, parameters) {
  return fetchJson(tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(parameters),
  });
}

function tokenExpiry(token) {
  if (!Number.isFinite(Number(token.expires_in))) return undefined;
  return Date.now() + Math.max(0, Number(token.expires_in)) * 1000;
}

async function performLogin() {
  const { resource, metadata, authorizationServer } = await discoverOAuth();
  const state = randomUrlSafe();
  const listener = await startCallbackServer(state);
  try {
    const auth = await loadAuth();
    const client = await registerClient(metadata, authorizationServer, listener.redirectUri, auth);
    const verifier = randomUrlSafe(48);
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizationUrl = new URL(metadata.authorization_endpoint);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("client_id", client.clientId);
    authorizationUrl.searchParams.set("redirect_uri", listener.redirectUri);
    authorizationUrl.searchParams.set("code_challenge", challenge);
    authorizationUrl.searchParams.set("code_challenge_method", "S256");
    authorizationUrl.searchParams.set("state", state);
    authorizationUrl.searchParams.set("resource", MCP_ENDPOINT);
    const scopes = resource.scopes_supported ?? metadata.scopes_supported;
    if (Array.isArray(scopes) && scopes.length > 0) {
      authorizationUrl.searchParams.set("scope", scopes.join(" "));
    }
    log("Opening your browser to sign in to Skevo...");
    process.stderr.write("https://www.skevo.in/\n");
    openBrowser(authorizationUrl.href);
    const code = await listener.result;
    const token = await tokenRequest(metadata.token_endpoint, {
      grant_type: "authorization_code",
      code,
      redirect_uri: listener.redirectUri,
      client_id: client.clientId,
      code_verifier: verifier,
      resource: MCP_ENDPOINT,
    });
    if (!token.access_token) throw new Error("OAuth token response did not include an access_token.");
    await saveAuth({
      authorization_server: authorizationServer,
      client_id: client.clientId,
      ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
      redirect_uri: listener.redirectUri,
      access_token: token.access_token,
      ...(token.refresh_token ? { refresh_token: token.refresh_token } : {}),
      ...(tokenExpiry(token) ? { expires_at: tokenExpiry(token) } : {}),
      token_type: token.token_type ?? "Bearer",
    });
    log("Skevo sign-in complete.");
  } finally {
    listener.close();
  }
}

async function refreshToken(auth, discovered) {
  if (!auth.refresh_token) return false;
  const { metadata, authorizationServer } = discovered ?? await discoverOAuth();
  if (!auth.client_id || auth.authorization_server !== authorizationServer) return false;
  const token = await tokenRequest(metadata.token_endpoint, {
    grant_type: "refresh_token",
    refresh_token: auth.refresh_token,
    client_id: auth.client_id,
    ...(auth.client_secret ? { client_secret: auth.client_secret } : {}),
    resource: MCP_ENDPOINT,
  });
  if (!token.access_token) throw new Error("OAuth refresh response did not include an access_token.");
  await saveAuth({
    ...auth,
    access_token: token.access_token,
    ...(token.refresh_token ? { refresh_token: token.refresh_token } : {}),
    expires_at: tokenExpiry(token),
    token_type: token.token_type ?? auth.token_type ?? "Bearer",
  });
  return true;
}

async function ensureValidToken() {
  let auth = await loadAuth();
  if (auth.access_token && (!auth.expires_at || auth.expires_at > Date.now() + 30_000)) return auth;
  if (auth.refresh_token) {
    try {
      if (await refreshToken(auth)) return await loadAuth();
    } catch (error) {
      log(`Token refresh failed; starting sign-in: ${error.message}`);
    }
  }
  await performLogin();
  auth = await loadAuth();
  return auth;
}

async function renewAfterUnauthorized() {
  const auth = await loadAuth();
  if (auth.refresh_token) {
    try {
      if (await refreshToken(auth)) return await loadAuth();
    } catch (error) {
      log(`Token refresh after an unauthorized response failed: ${error.message}`);
    }
  }
  await performLogin();
  return loadAuth();
}

async function readHttpResponse(response) {
  if (response.status === 202 || response.status === 204) return [];
  const contentType = response.headers.get("content-type") ?? "";
  const text = await response.text();
  if (!text.trim()) return [];
  if (contentType.includes("text/event-stream")) {
    const messages = [];
    let data = [];
    for (const line of text.split(/\r?\n/)) {
      if (line === "") {
        if (data.length) {
          const value = data.join("\n");
          if (value !== "[DONE]") messages.push(JSON.parse(value));
          data = [];
        }
      } else if (line.startsWith("data:")) {
        data.push(line.slice(5).trimStart());
      }
    }
    if (data.length) {
      const value = data.join("\n");
      if (value !== "[DONE]") messages.push(JSON.parse(value));
    }
    return messages;
  }
  return [JSON.parse(text)];
}

async function sendRequest(message, token) {
  const response = await fetch(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(message),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1000);
    const error = new Error(`Skevo MCP request failed (${response.status}): ${detail || response.statusText}`);
    error.status = response.status;
    throw error;
  }
  return readHttpResponse(response);
}

async function handleMessage(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`);
    return;
  }
  if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0" ||
      typeof message.method !== "string") {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32600, message: "Invalid Request" } })}\n`);
    return;
  }
  const isNotification = !Object.hasOwn(message, "id");
  const isKnownMethod = DISCOVERY_METHODS.has(message.method) || AUTHENTICATED_METHODS.has(message.method);
  if (!isKnownMethod) {
    if (!isNotification) {
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Method not supported by this bridge" } })}\n`);
    }
    return;
  }
  try {
    const auth = await loadAuth();
    let token = auth.access_token;
    if (AUTHENTICATED_METHODS.has(message.method)) {
      const validAuth = await ensureValidToken();
      token = validAuth.access_token;
    } else if (auth.expires_at && auth.expires_at <= Date.now()) {
      token = undefined;
    }
    let replies;
    try {
      replies = await sendRequest(message, token);
    } catch (error) {
      if (error.status !== 401 || !AUTHENTICATED_METHODS.has(message.method)) throw error;
      const freshAuth = await renewAfterUnauthorized();
      replies = await sendRequest(message, freshAuth.access_token);
    }
    for (const reply of replies) process.stdout.write(`${JSON.stringify(reply)}\n`);
  } catch (error) {
    log(safeErrorMessage(error.message));
    if (!isNotification) {
      process.stdout.write(`${JSON.stringify({
        jsonrpc: "2.0",
        id: message.id,
        error: { code: -32000, message: "Skevo MCP request failed", data: safeErrorMessage(error.message) },
      })}\n`);
    }
  }
}

async function runBridge() {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of input) {
    if (!line.trim()) continue;
    await handleMessage(line);
  }
}

async function main() {
  const argument = process.argv[2];
  if (argument === "--login") {
    await performLogin();
  } else if (argument === "--logout") {
    await rm(AUTH_FILE, { force: true });
    log("Stored Skevo credentials removed.");
  } else if (argument === "--status") {
    const auth = await loadAuth();
    const signedIn = Boolean(auth.access_token || auth.refresh_token || auth.client_id);
    const valid = Boolean(auth.access_token && (!auth.expires_at || auth.expires_at > Date.now()));
    log(`Authentication: ${signedIn ? (valid ? "signed in" : "expired or needs refresh") : "not signed in"}`);
  } else if (argument === "--help" || argument === "-h") {
    process.stderr.write("Usage: skevo-mcp [--login|--logout|--status]\n");
  } else if (argument) {
    throw new Error(`Unknown option: ${argument}`);
  } else {
    await ensureValidToken();
    await runBridge();
  }
}

main().catch((error) => {
  if (process.env.SKEVO_POSTINSTALL === "1" &&
      (error.message === "Timed out waiting for Skevo sign-in." ||
        error.message.startsWith("OAuth authorization failed:"))) {
    log("Sign-in skipped — it will auto-open on first run.");
    return;
  }
  log(safeErrorMessage(error.message));
  process.exitCode = 1;
});

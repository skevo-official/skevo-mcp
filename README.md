# skevo-mcp

The official, zero-runtime-dependency stdio-to-HTTP bridge and client configuration bundle for the [Skevo Remote MCP Server](https://www.skevo.in/skevo-mcp).

- Remote MCP endpoint: `https://www.skevo.in/api/mcp`
- OAuth protected-resource metadata: `https://www.skevo.in/.well-known/oauth-protected-resource`
- Website: [skevo.in](https://www.skevo.in) · [Docs](https://www.skevo.in/docs)
- Support: [hello@skevo.in](mailto:hello@skevo.in)

## Direct Remote MCP (no install needed)

Use `https://www.skevo.in/api/mcp` in clients that support remote Streamable HTTP and OAuth. Copy the linked file into the indicated location or use it as a template:

| Client | Example configuration | Install location / notes |
| --- | --- | --- |
| Antigravity IDE | [`examples/antigravity-mcp.json`](examples/antigravity-mcp.json) | MCP settings; remote `serverUrl` |
| Cursor | [`examples/cursor-mcp.json`](examples/cursor-mcp.json) | `.cursor/mcp.json` |
| VS Code / GitHub Copilot | [`examples/vscode-mcp.json`](examples/vscode-mcp.json) | `.vscode/mcp.json` |
| Claude Code | [`examples/claude-code-mcp.json`](examples/claude-code-mcp.json) | Project-level `.mcp.json`; alternatively run `claude mcp add --transport http skevo https://www.skevo.in/api/mcp` |
| Windsurf | [`examples/windsurf-mcp.json`](examples/windsurf-mcp.json) | `~/.codeium/windsurf/mcp_config.json` |
| Gemini CLI | [`examples/gemini-cli-settings.json`](examples/gemini-cli-settings.json) | `~/.gemini/settings.json` |
| Cline / Roo Code | [`examples/cline-roo-mcp.json`](examples/cline-roo-mcp.json) | MCP settings for the VS Code extension |
| OpenAI Codex | [`examples/codex-config.toml`](examples/codex-config.toml) | `~/.codex/config.toml` |
| Claude Desktop | [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json) | Uses the local stdio bridge; see below |
| Zed Editor | [`examples/zed-settings.json`](examples/zed-settings.json) | Add the `context_servers` entry to `settings.json`; uses the local stdio bridge |

### ChatGPT and Claude.ai web connectors

- **ChatGPT:** Open [ChatGPT](https://chatgpt.com), add a custom connector, and enter `https://www.skevo.in/api/mcp` as the MCP server URL.
- **Claude.ai:** Open [Connectors](https://claude.ai/settings/connectors), add `https://www.skevo.in/api/mcp`, choose **OAuth** and **Automatic registration (DCR)**, and keep **Sign in when needed** on.

The client handles OAuth sign-in when required. For clients that need stdio, use the local bridge below.

## Local `npx` bridge

The bridge works with Claude Desktop and other stdio-only MCP clients. It uses Node.js built-ins and requires Node.js 18 or newer.

### One-step global install and sign-in

```sh
npm i -g skevo-mcp@latest --foreground-scripts
```

This installs `skevo-mcp` globally and runs its `postinstall` OAuth 2.1 PKCE flow in the foreground, showing live sign-in progress in your terminal while it automatically opens the browser. Sign in or create a Skevo account there. The flow waits up to 90 seconds; if you skip sign-in or it times out, installation still succeeds and login opens automatically the first time you start the bridge. The same install hook runs with `npm i -g skevo-mcp@latest`; `--foreground-scripts` makes its progress visible during installation. Set `CI=true` or `SKEVO_SKIP_POSTINSTALL=1` to skip the install-time login.

You can also install locally with `npm i skevo-mcp` or start it on demand using `npx -y skevo-mcp@latest`.

```json
{
  "mcpServers": {
    "skevo": {
      "command": "npx",
      "args": ["-y", "skevo-mcp@latest"]
    }
  }
}
```

For Claude Desktop, add this under `mcpServers` in its configuration file. A full example is in [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json). The Codex example also includes the local stdio bridge as a commented fallback.

On startup, the bridge checks for a valid cached token, refreshes it when possible, and otherwise discovers Skevo's OAuth endpoints, registers a public OAuth client, and opens your browser for PKCE sign-in. Once sign-in completes, the MCP bridge starts immediately. Credentials are stored in `~/.skevo-mcp/auth.json` with owner-only permissions.

```sh
npx -y skevo-mcp@latest --login  # manually sign in again or refresh credentials
npx -y skevo-mcp@latest          # start the stdio MCP server
skevo-mcp                        # start the stdio MCP server after global install
npx -y skevo-mcp --status
npx -y skevo-mcp --logout
```

Use the stdio MCP server command (`npx -y skevo-mcp@latest` or `skevo-mcp`) in client `mcp.json` configurations. Use `npx -y skevo-mcp@latest --login` only when you want to manually re-login or refresh credentials.

The bridge sends diagnostics to stderr and reserves stdout for newline-delimited JSON-RPC messages.

### Available project tools

The bridge forwards the live tools exposed by the Skevo server, including `review_project_code` for three-role security, bug/edge-case, code-quality, and performance reviews (scan a `filePath` or the full project), and `estimate_architecture_cost_and_capacity` for monthly infrastructure estimates plus Basic and Intermediate EAF COCOMO effort, timeline, team-size, and KLOC estimates. Use `discover_skevo_capabilities` and `execute_skevo_action` to discover and execute supported actions without reconnecting.

## Included agent skill

[`skills/skevo-mcp/SKILL.md`](skills/skevo-mcp/SKILL.md) explains how AI coding agents can inspect projects and use Skevo architecture, ER schema, UI screen, and capability tools.

## Publishing

Publishing is configured in GitHub Actions. Add an npm access token as the repository secret `NPM_TOKEN`; pushing a `v*` tag or publishing a GitHub Release runs `npm publish --access public`. Duplicate tag/release triggers skip a version already published.

## License

MIT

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

```json
{
  "mcpServers": {
    "skevo": {
      "command": "npx",
      "args": ["-y", "skevo-mcp"]
    }
  }
}
```

For Claude Desktop, add this under `mcpServers` in its configuration file. A full example is in [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json). The Codex example also includes the local stdio bridge as a commented fallback.

On the first authenticated operation, the bridge discovers Skevo's OAuth endpoints, registers a public OAuth client, and opens your browser for sign-in. Credentials are stored in `~/.skevo-mcp/auth.json` with owner-only permissions.

```sh
npx -y skevo-mcp --login
npx -y skevo-mcp --status
npx -y skevo-mcp --logout
```

The bridge sends diagnostics to stderr and reserves stdout for newline-delimited JSON-RPC messages.

## Included agent skill

[`skills/skevo-mcp/SKILL.md`](skills/skevo-mcp/SKILL.md) explains how AI coding agents can inspect projects and use Skevo architecture, ER schema, UI screen, and capability tools.

## Publishing

Publishing is configured in GitHub Actions. Add an npm access token as the repository secret `NPM_TOKEN`; pushing a `v*` tag or publishing a GitHub Release runs `npm publish --access public`. Duplicate tag/release triggers skip a version already published.

## License

MIT

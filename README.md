# skevo-mcp

The official, zero-runtime-dependency stdio-to-HTTP bridge and client configuration bundle for the [Skevo Remote MCP Server](https://www.skevo.in/skevo-mcp).

- Remote MCP endpoint: `https://www.skevo.in/api/mcp`
- OAuth protected-resource metadata: `https://www.skevo.in/.well-known/oauth-protected-resource`
- Website: [skevo.in](https://www.skevo.in) · [Docs](https://www.skevo.in/docs)
- Support: [hello@skevo.in](mailto:hello@skevo.in)

## Direct Remote MCP (no install needed)

Use the remote URL `https://www.skevo.in/api/mcp` in clients that support Streamable HTTP and OAuth:

- **ChatGPT:** Open [ChatGPT](https://chatgpt.com), add a custom connector, and use the remote MCP URL.
- **Claude.ai:** Open [Connectors](https://claude.ai/settings/connectors), add the remote MCP URL, choose **OAuth** and **Automatic registration (DCR)**, and leave **Sign in when needed** on.
- **Claude Code:** `claude mcp add --transport http skevo https://www.skevo.in/api/mcp`
- **Cursor:** Add a remote MCP server with the URL above; see [`examples/cursor-mcp.json`](examples/cursor-mcp.json).
- **Antigravity:** Add a remote MCP server using the URL above in MCP settings.
- **VS Code:** Add the remote endpoint to your MCP server configuration; see [`examples/vscode-mcp.json`](examples/vscode-mcp.json).
- **Gemini CLI:** Configure the remote MCP server URL in the MCP server settings.
- **Perplexity:** Add a custom remote MCP connector with the URL above.
- **Replit AI:** Add a remote MCP server using the URL above in integrations.
- **OpenAI Codex:** Add the remote MCP server using its HTTP transport and the URL above.

The client handles OAuth sign-in when required. For clients without remote HTTP/OAuth support, use the local bridge below.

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

For Claude Desktop, add this under `mcpServers` in its configuration file. A full example is in [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json). Cursor and VS Code configurations covering both local and remote connections are in [`examples/`](examples/).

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

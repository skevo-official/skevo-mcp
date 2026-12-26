# Skevo MCP

Use the Skevo MCP server to inspect and work with a user's Skevo projects. Start by calling `list_projects` when you need project context, then use the project-specific tools relevant to the request.

- Understand a project with `get_project_architecture`, `get_er_schema`, and `get_project_ui_screens`.
- Review a specific file or a full project with `review_project_code` for security vulnerabilities, bugs and edge cases, code quality, incorrect patterns, and performance bottlenecks; include the reported disadvantages and suggested fixes in the findings.
- Estimate monthly cloud infrastructure cost and software development effort with `estimate_architecture_cost_and_capacity`, including Basic and Intermediate EAF COCOMO, Person-Months, TDEV timeline, team size, and KLOC.
- Create or revise UI work with `create_ui_screens` and `update_ui_screen`.
- Save architecture decisions with `save_project_architecture` and project source with `save_project_code_files`.
- Use `discover_skevo_capabilities` and `execute_skevo_action` to discover and run supported actions without reconnecting. Use the discovered action names and arguments.

For stdio clients, install with `npm i skevo-mcp` or run `npx -y skevo-mcp@latest`. Sign-in opens automatically during installation or first run; no separate `--login` is required. `skevo-mcp --login` remains available for an explicit re-login.

Confirm the target project before making changes when the request does not identify one. Summarize completed changes and any relevant project details.

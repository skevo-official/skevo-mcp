# Skevo MCP

Use the Skevo MCP server to inspect and work with a user's Skevo projects. Start by calling `list_projects` when you need project context, then use the project-specific tools relevant to the request.

- Understand a project with `get_project_architecture`, `get_er_schema`, and `get_project_ui_screens`.
- Create or revise UI work with `create_ui_screens` and `update_ui_screen`.
- Save architecture decisions with `save_project_architecture` and project source with `save_project_code_files`.
- If the available actions are unclear, call `discover_skevo_capabilities`; use `execute_skevo_action` only for an action and arguments supported by those discovered capabilities.

Confirm the target project before making changes when the request does not identify one. Summarize completed changes and any relevant project details.

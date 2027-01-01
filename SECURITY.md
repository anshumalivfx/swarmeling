# Security

Use trusted repositories, reviewed Codex settings and a least-privileged account. Worktrees share the Git object database and local configuration. Provider sandboxing, tests, external tools and configured MCP servers can still affect the host. Review hooks and integrations. Use a disposable VM for unfamiliar projects. Do not assume prompts enforce permissions.

Swarmeling passes arguments without a shell and uses read-only or workspace-write modes without granting escalation. A real run authorizes tools and changes inside the working copies, including local deletions. The application does not automatically push, deploy or merge to the starting branch. Inspect the actual patch before accepting. Stop requests cannot undo completed side effects.

The local database contains project paths, objectives, output and patches. Common credential patterns are redacted, but arbitrary secrets cannot be detected reliably. Do not include secrets in prompts, repositories or output. Protect your account and database directory. Inspect logs before sharing.

Report a vulnerability privately using GitHub private vulnerability reporting if enabled. Otherwise request a private contact from the maintainer without posting sensitive details. Include version, platform and a minimal sanitized reproduction.

# Troubleshooting

- **CLI missing or signed out.** Run `codex --version` and `codex login status` from the launching shell. Check the switches in [provider setup](provider.md). Restart the app from that shell if Finder lacks your PATH.
- **No usage data.** Check connectivity, installed protocol and account support. Refresh under Usage. A successful login alone does not establish access to a particular window.
- **Work rejected.** Start from a clean repository root with a commit. Review any custom drivers or project automation. Do not remove protection settings to work around errors. Use an isolated trusted test project.
- **Conflicting edits.** Run `git worktree list` and inspect the integration branch. Save required uncommitted files. Clean up only after review. The original checkout remains unchanged.
- **Blank viewport.** Try the 2D roster, Low graphics or battery mode. For desktop tests, run `npm run build` then `npm run e2e` on a machine with a graphical session. Linux CI uses Xvfb and software rendering. Inspect artifacts/metrics.json. This sample does not measure native GPU throughput.
- **Install problems.** A fresh install needs registry access and Electron downloads. The project does not yet have a verified lockfile. Use Node 26. Restart with a fresh private SWARMELING_HOME to diagnose database problems without deleting history.

## Distribution

The manual GitHub Actions packaging matrix targets DMG, NSIS, AppImage and DEB using electron-builder. It disables publishing and automatic signing discovery. Test installers on their target OS. Before public distribution, add protected signing infrastructure, Apple Developer ID signing, notarization and stapling, and Windows Authenticode signing. Confirm desktop integration and sandbox support on each Linux distribution. The CLI is a source entry point and is separate from the Electron installer.

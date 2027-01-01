export const base='/swarmeling/'
export const origin='https://anshumalivfx.github.io'+base
export const repo='https://github.com/anshumalivfx/swarmeling'
export const coffee='https://buymeacoffee.com/anshumalikj'
export const install='git clone '+repo+'.git\ncd swarmeling\nnpm ci\nnpm start'
export const pages={
 home:['Open-Source AI Coding Agent Orchestration for Codex','Manage and visualise collaborative Codex coding agents with Swarmeling, an open-source multi-agent development workspace. Download and explore the project on GitHub.'],
 features:['Inside the workspace','See how independent Codex sessions share a task graph, work in Git worktrees and bring changes together for human review.'],
 download:['Download Swarmeling','Get the Apple Silicon macOS installer, check the release checksum or build Swarmeling from source with Node 26.'],
 docs:['Quickstart','Try the offline demo, configure a team, connect Codex and diagnose usage and workspace problems.'],
 faq:['Common questions','Answers about Codex authentication, parallel coding, supported platforms, cost, usage limits and contributing.'],
 changelog:['Release notes','Explore the first Swarmeling desktop preview, its verification status and links to published GitHub builds.'],
 privacy:['Privacy and analytics','Control optional website measurement and learn what GitHub, Google and Microsoft may process.'],
 '404':['Page not found','This route does not exist. Return to Swarmeling headquarters.']
}
export const faq=[
 ['What is Swarmeling?','Swarmeling is a local-first, open-source Codex desktop application. It brings independent AI coding agents into a shared 3D workspace with a headless CLI for the same engine.'],
 ['How does Swarmeling work?','A planning session turns your objective into dependent tasks. A local scheduler starts ready assignments, brings patches together on an integration branch and routes the result through QA and review.'],
 ['Is Swarmeling open source?','Yes. The code is available on GitHub under the MIT license. Codex access is separate and may incur charges.'],
 ['Does Swarmeling work with Codex?','Yes. Swarmeling starts independent Codex CLI processes. These are managed locally and are distinct from native provider subagents. Live authenticated runs still need validation in the first alpha.'],
 ['Can Swarmeling run multiple coding agents simultaneously?','Yes. The default limit is four concurrent assignments. You can set it from one to twelve, subject to dependencies, available workers and provider limits.'],
 ['Does Swarmeling require an API key?','The demo requires no credentials. Live sessions use the saved login of your local Codex CLI. Sign in with codex login outside Swarmeling.'],
 ['Which operating systems does Swarmeling support?','The first packaged preview targets macOS on Apple Silicon. Linux desktop smoke tests ran under Xvfb. Windows and Intel Mac installers are unavailable for this alpha.'],
 ['How do I install Swarmeling?','Download the ARM64 disk image on a compatible Mac and drag the app to Applications. The preview lacks Apple notarization and macOS may block it. You can also build from source with Git and Node 26.'],
 ['How does Swarmeling handle agent usage limits?','The scheduler pauses new assignments on reported exhaustion. Check Usage for available five-hour and weekly windows, refresh after reset and resume manually. Missing values remain unavailable.'],
 ['How does Swarmeling isolate agent workspaces?','Editing tasks use separate Git branches and worktrees. They share Git metadata and machine access, so use a trusted project.'],
 ['How is Swarmeling different from a standard Codex interface?','Swarmeling adds team scheduling, AI agent visualisation, attributed changes and a shared review checkpoint across multiple CLI sessions.'],
 ['How can developers contribute?','Start with a reproducible issue or a focused pull request. Include offline tests and screenshots for interface changes. Follow the contribution guide linked below.']
]

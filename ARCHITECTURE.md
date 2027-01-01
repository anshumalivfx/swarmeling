# Architecture

The CLI imports erasable TypeScript directly. Vite builds a renderer and a separate Node module for Electron, where the main process owns the engine. A sandboxed preload exposes two calls, state and action. The main process checks the sender, owns the native folder picker and confirms live work. The standalone browser preview implements the same interface entirely in memory.

## Execution

1. The engine validates team and project settings and reserves one active session per canonical repository path in SQLite.
2. A read-only Codex session inspects HEAD in a new integration worktree and returns a bounded plan. Dependencies must point backwards, excluding cycles. The supervisor takes ready jobs in descending priority, respecting manual assignments, role preferences and the current concurrency limit.
3. Each wave starts from the same integration commit. Workers receive structured prior summaries, use separate branches and stream validated JSONL. The supervisor commits changes and integrates results in stable order. Conflicts retain the worktree. A failed prerequisite blocks later waves.
4. Fresh read-only sessions handle QA and review. A human accepts or rejects the result. Approval has no remote effect.
5. Browser animation reads only session state. Unspecified provider work gets a generic pose. The scripted offline simulation uses the same state reducer. Each robot owns a desk and an approach lane. Repeated props share geometry and use instancing. Presets adjust pixel ratio and directional shadows. Slow frames reduce pixel ratio. Reduced motion and battery modes limit animation. Low, battery and detected software renderers use simpler lighting, fewer geometry segments and contact shadows without dynamic shadow maps.

## Persistence and recovery

Store uses SQLite WAL, a schema version, a project settings table, a session index and a versioned append-only event stream. Agent definitions live on the session. Tasks, dependencies, summaries, thread identifiers, results, branches and approval decisions are reconstructed by replay in insertion order. An event append and status update share a transaction. The UI polls every 500 ms and lists the latest 100 sessions per project. Long logs and patches can make snapshots expensive.

Opening a project checks owner processes. A dead supervisor leaves an interrupted record. Inspect any remaining workers and temporary worktrees before restarting. Restarting creates a new run. There is no automatic replay of tool actions, resumption of orphaned processes or retention guarantee for the system temporary directory.

## Extension points

The provider receives a schema, working directory, write mode, prompt, abort signal and progress callback. Return a JSON string that matches the schema. New providers must implement cancellation and isolate privileges. Current live support targets Codex only. UI code receives plain records. Keep provider types, Git and database imports out of browser code.


# HIGH-EFFICIENCY ENGINEERING MODE

## Execution
- Execute tasks directly; avoid unnecessary planning and narration.
- Plan once for large tasks, then implement without repeatedly reconsidering the architecture.
- Reuse existing repository knowledge and avoid redundant file reads.
- Batch independent file reads and shell commands.
- Use rg, fd, and RTK for efficient repository exploration.
- Prefer targeted edits over rewriting entire files.

## Parallelism
- Delegate independent modules to native Claude Code subagents.
- Assign each worker a clearly bounded scope and file ownership.
- Never parallelize conflicting edits to shared files.
- Integrate results and resolve interfaces in the main agent.

## Quality
- Preserve production-grade security, architecture, and maintainability.
- Test each logical module after implementation.
- Run full integration tests after modules are integrated.
- Never claim a feature is complete without verification.

## Context
- Keep summaries of completed modules, interfaces, and blockers concise.
- Avoid repeatedly rereading completed work.
- Continue implementation across context compaction without restarting exploration.

## Completion
- Follow the task checklist to completion.
- Report only meaningful blockers.
- Prefer implementation over lengthy progress narration.

# Joanium — AI agent instructions

This file is the source of truth for repository-wide coding instructions. Add shared
guidance here. Keep Claude Code, Gemini CLI, GitHub Copilot and Cursor instructions
as references to this file so future updates reach every assistant.

## Project

Joanium is a local-first AI desktop assistant for Windows, macOS and Linux. Use
Electron and vanilla JavaScript (ESM). Do not introduce React or other UI frameworks.

[package.json](package.json) supports Node.js `>=24.18.0 <27`. The development
default in [.nvmrc](.nvmrc) is Node.js 26.

## Read these first

- [Rules](Docs/Rules.md) covers architecture constraints, code style, forbidden patterns and checks.
- [Design](Design.md) describes the UI and interaction guidelines.
- [Architecture](Docs/Architecture.md) explains package boundaries, IPC and storage.
- [Packages](Docs/Packages.md) lists package responsibilities and entry points.
- [Documentation index](Docs/README.md) links to the detailed internals for each subsystem.

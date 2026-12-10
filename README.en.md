# Facebook Ads Automation

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

A Windows Electron tool for Meta asset queries, ad copying, direct creation, and automated rules for copy tasks. It supports Excel account import, multiple target accounts, local media upload, Chinese/English UI, logs, and result export.

[中文](README.md) · [Documentation](docs/README.md) · [Document inventory](docs/文档清单.md)

## Execution

The desktop Start action makes live API writes. New ad creation defaults to active status; review budgets and schedules first. Excel import does not automatically write results back to the source workbook. Use result export.

## Development

Use Windows PowerShell, Node.js 22 and pnpm 11.

```powershell
pnpm install
pnpm dev
pnpm verify
pnpm dist:win
```

Packaging clears release. Preserve diagnostic logs first. Read [AGENTS.md](AGENTS.md) before maintenance. package.json is the source for versions and commands. Repository code does not establish deployment or Meta approval status.

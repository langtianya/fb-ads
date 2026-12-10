# Facebook广告自动化

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

用途：项目简介与导航。

Windows Electron 工具，通过 Meta Marketing API 查询资产、复制广告、创建广告和管理复制任务的自动规则。支持 Excel 导入账户、多账户创建、本地素材上传、中英文界面、日志和结果导出。

[English](README.en.md) · [文档目录](docs/README.md) · [用户手册](docs/用户使用文档.md) · [完整文档清单](docs/文档清单.md)

## 使用边界

当前桌面“开始”执行真实 API 写入。创建默认启用，请检查预算和排期。Excel 导入不自动回写源文件；结果从结果区导出。详细行为和限制见用户手册。

## 开发

使用 Windows PowerShell、Node.js 22 和 pnpm 11。

```powershell
pnpm install
pnpm dev
pnpm verify
pnpm dist:win
```

dist:win 会清理 release，先保存现场日志。维护前阅读 [AGENTS.md](AGENTS.md)。版本和命令以 package.json 为准；仓库代码不表示已部署或通过 Meta 审核。

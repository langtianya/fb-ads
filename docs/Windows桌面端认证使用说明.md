# Windows 打包与 Meta 授权边界

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

[文档目录](README.md)

Windows 安装包身份与 Meta 用户授权是独立事项。改名只更新产品显示名称，不改变 package name、App ID、Meta App ID 或用户资产权限。

## 仓库打包入口

- 默认 Windows 构建：pnpm dist:win，使用 package.json 的 NSIS 配置。
- Store 构建：build-win-store.bat 与 electron-builder.store.cjs，身份参数从环境变量读取；显示名称默认继承 productName。
- win-unpacked 是构建输出目录，不表示已通过任何商店或 Meta 审核。

本地构建不会发布安装包、更新 Microsoft Store 名称或修改 Meta 后台应用名称。外部发布状态应到相应后台核对，不能根据本仓库配置推断。

## 授权与敏感配置

广告请求仍使用用户授权和对应资产权限。当前桌面实现从本机配置或环境读取 Meta 凭据，在本机完成 Token 交换；Worker 只中转授权码。详见 [授权文档](META_ACCESS_TOKEN_GUIDE.md)。

不要把 Token、App Secret、证书私钥或代理密码打包进公开安装包。外部分发前单独评估凭据管理；历史审核材料不等于当前已获审核通过。

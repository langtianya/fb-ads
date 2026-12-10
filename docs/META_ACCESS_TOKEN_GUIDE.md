# Facebook 授权与 Token

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

[文档目录](README.md) · [用户手册](用户使用文档.md)

本文描述当前软件的授权实现。权限是否批准、Token 是否有效及账户是否可用，以当前 Meta 响应为准。

## 授权方式

| 方式 | 操作 |
|---|---|
| 网页登录授权 | 配置 OAuth Worker 地址，打开授权页面，完成后返回桌面程序 |
| 设备授权 | 使用软件提供的验证码完成 Facebook 设备授权 |
| Access Token | 保存已有的有效 User Access Token，再查询账户 |

授权成功后检查当前用户、账户、目标 Page 与 Pixel。手动 Token 不要误填为某个公共主页的 Page Token；应用主授权与业务请求临时使用的 Page Token 作用不同。

## 本机与 Worker 配置

本机授权、到期信息、用户身份和代理配置保存在 `fb-ads.local.json`；业务档案 `config-profiles.json` 不保存 Token。Meta App 凭据由本机环境变量或本地配置读取，设备授权还需要相应 Client Token。

网页登录使用 `workers/facebook-oauth-worker.js`：

```text
桌面程序 → Worker /facebook/oauth/start → Facebook 授权
→ Worker /facebook/oauth/callback → 一次性 authorization code 返回本机
→ 本机交换 Token、校验授权并保存
```

部署 Worker 时配置公开的 `META_APP_ID`；不要向 Worker 上传 `META_APP_SECRET` 或用户 Token。Meta 后台 OAuth 回调地址应与所部署 Worker 的 `/facebook/oauth/callback` 一致。修改仓库 Worker 不会自动更新线上部署。

Worker 同时提供隐私政策和数据删除页面。部署前检查应用名称、联系信息与实际数据处理行为一致。

## 刷新、退出与排障

软件提供刷新和退出授权，并在符合到期条件时尝试自动刷新。刷新不是永久授权保证；失败后检查提示，必要时重新登录。当前自动刷新使用会话内去重，尚未实现持久化刷新尝试时间和跨重启频率限制。

- 账户为空：核对授权用户、授予权限与资产分配，不要只根据登录成功判断可投放。
- Page 或 Pixel 缺失：检查目标账户与当前用户资产权限，再重新查询。
- Token 错误：重新授权后查询账户；不要将 Token 粘贴到 URL、截图或普通日志中排查。
- 操作失败：保留脱敏错误、API 版本和阶段，按[错误记录索引](../.memory/README.md) 查找历史线索，再用当前响应核验。

不要在文档中写固定真实账户、Page ID、App Secret 或完整 Token。需要内部 API 排查时，由开发者使用[开发文档](开发者快速入门.md)中的受控调试入口。

## 待验证与后续工作

- 外部用户撤销、权限变更、过期与刷新失败的真实环境验收。
- 持久化刷新尝试时间，明确跨重启频率限制。
- 面向外部客户分发时，评估凭据管理和托管授权架构。

以上未完成事项不代表部署状态或已获得平台批准。

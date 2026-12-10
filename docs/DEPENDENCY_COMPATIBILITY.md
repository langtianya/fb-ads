# 依赖兼容性

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

用途：说明 Electron 主进程与代理依赖的运行时约束。

[文档目录](README.md)

## 版本事实来源

package.json 声明依赖范围，pnpm-lock.yaml 记录解析版本。命令行 Node 与 Electron 内置 Node 是不同运行时，不能互相替代验证。

当前 Electron 为 32.3.3，内置 Node 20.18.1；undici 保持 6.x。历史上 undici 8.4.0 在此 Electron 中因 webidl.util.markAsUncloneable 缺失而启动失败，它要求更高的 Node 版本。

## 请求与代理入口

- src/main/services/metaApi/metaGraphTransport.ts：fetch、ProxyAgent、重试与脱敏记录。
- src/main/services/proxyConfig.ts：代理配置及 URL。
- src/main/services/proxyRuntimeCompatibility.test.ts：在 Electron 自带 Node 中加载 ProxyAgent。

HTTP/HTTPS 代理经 undici 接入；当前 Meta 请求不支持 SOCKS5。凭据保存在本机配置，不写入文档或测试。

## 升级验证

修改 Electron 或 undici 时先检查引擎约束，再运行：

```powershell
pnpm exec vitest run src/main/services/proxyRuntimeCompatibility.test.ts
pnpm verify
```

自动检查后还需重启 Electron 验证代理与网络。安装与发布步骤见 [开发入门](开发者快速入门.md)。

# Meta 审核：`ads_management` 录屏与重新提交指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 更新日期：2026-08-29
- 权限：`ads_management`
- 用例：用户在一个已授权广告账户内复制现有 Campaign
- 认证方式：Facebook 用户 OAuth；不是系统用户 Token，也不是服务器间认证
- 当前状态：新版完整录屏已核验，可作为本次应用审核的主视频候选
- 源视频：`C:\Users\Administrator\Desktop\录屏\上传材料5\ads_management.mp4`
- 提交成品：`C:\Users\Administrator\Desktop\录屏\ff-导出视频\ads_management_2026-08-29.mp4`
- 成片参数：02:17，1920×1080，60 fps，H.264，仅视频流

## 1. 最终结论

新版录屏已连续展示以下链路：

```text
Ads Manager 显示复制前的源 Campaign
→ 应用选择 Meta API 和 ads_management 用例
→ 用户完成 Facebook 授权
→ 应用显示 Connected
→ GET /me/permissions 验证 ads_management = granted
→ 用户选择授权广告账户和源 Campaign
→ Preview 显示待执行任务
→ 用户点击 Start
→ 应用通过 Meta Graph API 执行复制
→ Results 显示成功和新 Campaign
→ API 面板显示 HTTP 200 和新对象 ID
→ Ads Manager 显示源 Campaign 和新副本
```

因此，本次录屏已经体现 Meta 所要求的“所申请权限/功能的用例的端到端体验”，不再只是 Ads Manager 最终结果的补充片段。

`ads_management` 是授予用户 Access Token 的权限，不会作为 `/copies` 请求体参数出现。授权页面通常显示面向用户的广告管理说明，而不是技术字符串 `ads_management`。新版视频在授权后调用 `GET /me/permissions` 并显示 `ads_management = granted`，已把“用户授权”和“开发者权限名称”明确对应起来。

## 2. Meta 要求与新版证据

| Meta 要求 | 新版录屏中的证据 | 结论 |
|---|---|---|
| 完整 Meta 登录/授权流程 | `00:19.5–00:39.5` 发起授权、选择资产、确认广告管理访问并完成授权 | 已覆盖 |
| 用户授权应用使用权限 | `00:29–00:34` 用户查看并确认广告管理访问 | 已覆盖 |
| 明确证明 `ads_management` 已授予 | `00:45–00:59.5` 调用 `GET /me/permissions`，显示 `ads_management = granted` | 已覆盖 |
| 权限用例的端到端体验 | 账户和 Campaign → Preview → Start → Results → API → Ads Manager 新副本 | 已覆盖 |
| 英文界面、字幕和控件说明 | 应用使用英文界面；关键步骤均有一层烧录英文说明字幕 | 已覆盖主要要求 |
| 服务器间应用说明 | 本应用使用 Facebook 用户 OAuth，不属于服务器间应用 | 不适用 |

注意：部分 Meta 账户名称或 Meta 托管页面内容可能受账户语言影响，不应在提交备注中声称“所有 Meta 页面均为英文”。应用主界面和烧录说明字幕为英文，关键操作含义清楚。

## 3. 新版成片的真实时间轴

| 时间 | 实际画面 | 审核意义 |
|---|---|---|
| `00:00–00:09.5` | Ads Manager 显示复制前只有源 Campaign | 建立操作前状态 |
| `00:09.5–00:19.5` | 应用选择 Meta API / `ads_management` 用例 | 明确权限及功能入口 |
| `00:19.5–00:23` | 用户发起 Facebook 授权 | 授权由用户主动启动 |
| `00:23–00:29` | 用户选择允许应用访问的资产 | 展示资产授权范围 |
| `00:29–00:34` | 用户查看并确认广告管理访问 | 展示用户授权权限 |
| `00:34–00:39.5` | Meta 显示授权完成 | 展示 OAuth 完成状态 |
| `00:39.5–00:45` | 返回应用，状态显示 Connected | 授权结果返回应用 |
| `00:45–00:59.5` | 调用 `GET /me/permissions` | 显示 `ads_management = granted` |
| `00:59.5–01:11.5` | 选择授权广告账户和源 Campaign | 选择操作对象 |
| `01:11.5–01:19.5` | Preview 显示待执行复制任务 | 写入前检查任务 |
| `01:19.5–01:35` | 用户点击 Start，应用通过 Graph API 执行复制 | 用户确认并执行功能 |
| `01:35–01:43.5` | Results 显示一项成功任务和新 Campaign | 应用内成功结果 |
| `01:43.5–02:02` | API 面板显示复制请求、HTTP 200 和新对象 ID | Meta API 成功证据 |
| `02:02–02:07` | 应用显示流程成功完成 | 完整任务结束 |
| `02:07–02:17` | Ads Manager 同时显示源 Campaign 和新副本 | Meta 侧最终结果 |

## 4. 权限与端到端用例说明

读取广告账户和源 Campaign 只是复制前的准备。用户点击 Start 后，应用需要通过 Meta Marketing API 创建 Campaign 副本并完成相关写入；只读权限不能完成这些操作，因此需要 `ads_management`。

应用不会在后台自动写入。用户必须先选择已授权广告账户和源 Campaign，在 Preview 中检查任务，再主动点击 Start。

视频中的权限证据由两部分组成：

1. Meta 授权页展示面向用户的广告管理访问说明，用户明确确认；
2. 返回应用后调用 `GET /me/permissions`，显示 `ads_management = granted`。

Connected 只能说明 OAuth 返回成功，`/me/permissions` 才明确证明用户 Token 获得了所申请的开发者权限。新版随后继续展示 Preview、Start、Results、API HTTP 200、新对象 ID以及 Ads Manager 中出现副本，形成完整业务闭环。

## 5. 成片与字幕核验

提交文件：

```text
C:\Users\Administrator\Desktop\录屏\ff-导出视频\ads_management_2026-08-29.mp4
```

已核验：

- 时长约 137 秒（02:17），1920×1080，60 fps，H.264；
- 只有一个视频流，没有音频流，也没有外挂字幕流；
- 英文说明字幕已直接烧录到画面；
- 同一时间只显示一段说明字幕，不存在两层烧录字幕；
- 画面中的应用文字、日志和 Meta 页面文字属于原始界面，不是第二层字幕；
- 不显示“背景音乐”，也没有为无旁白视频虚构对白。

## 6. 已烧录的英文说明字幕

| 时间 | 英文字幕 |
|---|---|
| `00:00–00:09.5` | Meta Ads Manager shows the existing source campaign before the operation. |
| `00:09.5–00:19.5` | In Facebook Ads Automation, Meta API mode is selected for the ads_management use case. |
| `00:19.5–00:23` | The user starts Facebook authorization and continues with their Meta account. |
| `00:23–00:29` | The user selects the assets that the application may access. |
| `00:29–00:34` | The authorization screen explains the requested ad-management access; the user confirms it. |
| `00:34–00:39.5` | Meta confirms that authorization is complete, and control returns to the application. |
| `00:39.5–00:45` | The application is now connected to Meta with the authorized user token. |
| `00:45–00:59.5` | Verify Permissions calls GET /me/permissions and confirms ads_management is granted. |
| `00:59.5–01:11.5` | The user selects the authorized ad account and the existing source campaign to copy. |
| `01:11.5–01:19.5` | Preview displays the selected account, source campaign, and planned copy operation before execution. |
| `01:19.5–01:35` | The user clicks Start. The application reads the source hierarchy and performs the copy through the Meta Graph API. |
| `01:35–01:43.5` | Results reports one successful task and shows the newly created campaign record. |
| `01:43.5–02:02` | The API trace shows the campaign copy request, successful HTTP 200 responses, and the new object ID. |
| `02:02–02:07` | The application workflow is complete; the copied campaign was created successfully. |
| `02:07–02:17` | Meta Ads Manager now shows the original campaign and the newly created campaign copy. |

## 7. Meta 后台权限用途说明

建议填写：

> Our Windows desktop application uses ads_management to let authorized advertisers copy an existing Campaign within an ad account they own or have permission to manage. After completing Facebook user OAuth, the user selects an ad account and source Campaign, reviews the planned copy in Preview, and explicitly clicks Start. The application then uses the Meta Marketing API to create the Campaign copy, which is shown in Results and Meta Ads Manager. This feature saves time and reduces repetitive setup errors. ads_management is required because creating a Campaign copy is a write operation that cannot be performed with read-only permissions. The application does not use system-user tokens or server-to-server authentication.

中文对照：

> 我们的 Windows 桌面应用使用 ads_management，帮助获得授权的广告主在其拥有或有权管理的广告账户内复制现有 Campaign。完成 Facebook 用户 OAuth 后，用户选择广告账户和源 Campaign，在 Preview 中检查计划的复制操作，并明确点击 Start。随后，应用通过 Meta Marketing API 创建 Campaign 副本，创建结果会显示在 Results 和 Meta Ads Manager 中。该功能可以节省时间并减少重复设置错误。创建 Campaign 副本属于只读权限无法完成的写入操作，因此需要 ads_management。本应用不使用系统用户 Token 或服务器间认证。

## 8. Reviewer Instructions

建议填写：

> 1. Launch the Windows desktop application and select Meta API mode for the ads_management use case.
>
> 2. Start Facebook authorization. Select the assets that the application may access, review the requested ad-management access, and confirm the authorization.
>
> 3. Return to the application and confirm that it shows Connected. Click Verify Permissions and verify that GET /me/permissions reports ads_management as granted.
>
> 4. Select the authorized ad account and the existing source Campaign within that account.
>
> 5. Open Preview and verify the selected account, source Campaign, and planned copy operation.
>
> 6. Click Start. This explicit user action starts the Campaign copy workflow through the Meta Graph API.
>
> 7. Open Results and verify that one task succeeded and that the newly created Campaign record is shown.
>
> 8. Open the API trace and verify the Campaign copy request, successful HTTP 200 responses, and the new object ID.
>
> 9. Open Meta Ads Manager and verify that the original Campaign and the newly created copy are both present in the same authorized ad account.
>
> 10. The application uses Facebook user OAuth. It does not use a system-user token or server-to-server authentication.

如审核后台要求测试资产说明，补充并替换真实信息：

```text
Review ad account: [ACCOUNT NAME / MASKED ID]
Source Campaign: [SOURCE CAMPAIGN NAME]
Expected initial status: PAUSED
Expected Copy Count: 1
```

## 9. 上传前最终检查

### 9.1 已满足

- [x] 同一视频覆盖授权、权限验证、功能执行和最终结果；
- [x] 展示用户确认广告管理访问和 `ads_management = granted`；
- [x] 展示账户、源 Campaign、Preview 和用户点击 Start；
- [x] Results 显示成功和新 Campaign；
- [x] API 面板显示成功响应和新对象 ID；
- [x] Ads Manager 显示源 Campaign 和新副本；
- [x] 英文说明字幕已烧录；
- [x] 成片无音轨、无外挂字幕流。

### 9.2 提交人员仍需人工确认

- [ ] 从头到尾播放最终文件，确认没有损坏、黑屏、跳帧或字幕截断；
- [ ] 确认 Access Token、Cookie、App Secret、密码和代理凭据不可见；
- [ ] 确认 `ads_management = granted`、HTTP 200、新对象 ID 和最终副本在上传平台播放器中仍可读；
- [ ] 确认提交备注使用第 7、8 节的同一口径；
- [ ] 确认没有声称跨账户复制、批量复制、系统用户或服务器间认证；
- [ ] 确认上传的是 `ads_management_2026-08-29.mp4`，不是源视频或旧静音片段。

## 10. 最终提交决定

推荐将以下文件作为 `ads_management` 主审核视频上传：

```text
C:\Users\Administrator\Desktop\录屏\ff-导出视频\ads_management_2026-08-29.mp4
```

该文件是新版 02:17 完整成片，不需要再裁成 6–10 秒，也不应再描述为 Ads Manager 补充片段。它已包含 OAuth 授权、权限查询、用例执行、API 成功证据和 Ads Manager 最终结果。

提交时应配合第 7 节权限用途说明和第 8 节 Reviewer Instructions，使文字说明与视频证据严格一致。

# Meta 审核：pages_read_engagement 独立录屏与提交指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 权限：`pages_read_engagement`
- 用途：读取当前用户管理的 Facebook Page 主页资料，并作为 `ads_management` 的依赖
- 当前进度：**功能、录屏、英文字幕和 Meta 后台上传均已完成**
- 原始录屏：`C:\Users\Administrator\Desktop\录屏\上传材料2\pages_read_engagement.mp4`
- 已上传成片：`C:\Users\Administrator\Desktop\录屏\ff-导出视频\pages_read_engagement_subtitled.mp4`
- 成片规格：68.10 秒，1920×1080，H.264，60 fps，AAC 48 kHz 双声道
- 更新日期：2026-07-20

## 1. 上次为什么被拒，这次怎么修正

Meta 已明确说明：**应用用例有效**。上次不是因为申请理由无效，而是因为录屏没有展示后台说明中所写的完整端到端流程。

这次不要改变核心用例，也不要增加帖子、粉丝或 Insights。只需要让一段独立视频完整证明以下内容：

| Meta 反馈 | 本次视频必须证明 |
|---|---|
| 完整的 Meta 登录流程 | 从 English、Not connected 开始，展示 Facebook Web Authorization，再返回应用 |
| 用户授权应用使用权限 | 画面保留 Facebook 授权确认过程，英文字幕说明 `pages_read_engagement` 的用途 |
| 权限用例的端到端体验 | Load Pages → Load Page Details → 产品页面显示真实 Page 资料 → API 返回 HTTP 200 |
| 英文界面、字幕和按钮说明 | 应用全程使用 English；字幕分别解释 Web Authorization、Load Pages、Load Page Details 和 API 页 |
| 服务器间或系统用户说明 | 本流程不属于这种情况；视频必须展示 Facebook 用户 OAuth，后台说明明确不使用系统用户 Token |

不要拿 `pages_show_list` 的视频重复提交，也不要只录 API JSON。API 页只能作为辅助证据，核心证据必须是产品页面显示真实 Page 资料。

## 2. 这项权限要展示什么

本视频只展示一个简单的只读流程：

1. 用户完成 Facebook 网页授权。
2. 点击 **Load Pages** 加载自己管理的 Page。
3. 对其中一个 Page 点击 **Load Page Details**。
4. 软件显示 Page 名称、完整 ID、头像、类别和 Facebook 链接。
5. API 页显示 Page 详情请求返回 HTTP 200。

不读取帖子、粉丝或 Insights，也不创建、修改或删除 Page 和广告对象。

按钮含义必须通过画面和字幕说清楚：

| 按钮或页面 | 实际含义 |
|---|---|
| Web Authorization | 当前用户完成 Facebook 登录并授权应用 |
| Load Pages | 加载当前用户管理的 Page 列表 |
| Load Page Details | 读取该 Page 的名称、完整 ID、头像、类别和 Facebook 链接 |
| API | 辅助确认只读请求成功返回 HTTP 200 |

## 3. 软件已经实现的功能

- OAuth 已增加并校验 `pages_read_engagement`。
- Pages 页签的每个 Page 都有 **Load Page Details** 按钮，不需要先点击 Select。
- 点击后调用以下只读接口：

  `GET /v25.0/me/accounts?fields=id,name,tasks,access_token&limit=100`

  `GET /v25.0/{page-id}?fields=id,name,category,picture{url},link`

- 软件显示完整 Page 名称、ID、头像、类别和 Facebook 链接，不对这些业务数据脱敏。
- User Access Token、Page Access Token 和 App Secret 不进入产品界面。
- 本功能只使用 Meta Graph API，不启动或控制智纹浏览器、Playwright。

## 4. 录屏前准备

- 测试用户至少管理 1 个 Facebook Page。
- 测试 Page 最好已经设置头像、类别和 Facebook 链接。
- 从 Facebook“应用和网站”中删除旧授权，确保重新出现完整授权流程。
- 应用切换为 **English**，授权状态为 **Not connected**。
- Page 名称、完整 ID、头像、类别和链接可以直接展示，不需要遮挡。
- 不要在产品界面显示 Access Token、Page Token、密码或 App Secret。

## 5. 逐秒录屏脚本

以下时间已经按最终上传的 68.10 秒成片核对：

| 时间 | 操作 | 画面必须看到 |
|---|---|---|
| 00:00–00:08.5 | 展示应用并开始授权 | English、Not connected、Web Authorization |
| 00:08.5–00:16 | 进入 Facebook 授权页面 | 当前用户的 Facebook 网页授权流程 |
| 00:16–00:24.5 | 用户确认授权 | 授权确认画面；字幕说明 `pages_read_engagement` 的用途 |
| 00:24.5–00:30.5 | 完成授权并返回应用 | 授权完成页、Connected、当前 Facebook 用户 |
| 00:30.5–00:35.5 | 点击 **Load Pages** | 用户主动加载自己管理的 Page |
| 00:35.5–00:45 | 查看 Page 列表并点击 **Load Page Details** | Page 名称、完整 ID、管理任务、访问状态和详情按钮 |
| 00:45–00:57 | 停留在 Page 详情 | 名称、完整 ID、头像、类别、Facebook 链接、Read-only |
| 00:57–01:08.1 | 打开 API 页 | 实际 Page ID 的 GET 请求及 HTTP 200；响应包含对应 Page 资料 |

不要点击 Preview、Start、Load Businesses 或广告账户查询。

最终英文字幕视频已经上传到 Meta 后台 `pages_read_engagement` 对应的上传框，用于替换上次不匹配的录屏。本视频不用于其他权限的录屏位置。

## 6. 英文字幕和中文核对

| 顺序 | 英文字幕 | 中文含义 |
|---|---|---|
| 1 | The app starts without Facebook authorization. | 应用启动时尚未获得 Facebook 授权。 |
| 2 | The user starts the Facebook Web Authorization flow. | 用户开始 Facebook 网页授权流程。 |
| 3 | pages_read_engagement is requested to read profile details for a Page managed by the current user. | 应用申请 pages_read_engagement，用于读取当前用户所管理 Page 的主页资料。 |
| 4 | Facebook authorization is complete for the current user. | 当前用户已完成 Facebook 授权。 |
| 5 | The user clicks Load Pages to retrieve managed Facebook Pages. | 用户点击 Load Pages，加载自己管理的 Facebook Page。 |
| 6 | The user clicks Load Page Details for one accessible Page. | 用户对一个有权访问的 Page 点击 Load Page Details。 |
| 7 | The app shows the Page name, full ID, profile picture, category, and Facebook link. | 应用显示 Page 名称、完整 ID、头像、类别和 Facebook 链接。 |
| 8 | The API panel confirms the Page details GET request with an HTTP 200 response. | API 面板确认 Page 详情 GET 请求返回 HTTP 200。 |

字幕不要写“读取帖子”“读取粉丝”或“读取 Insights”，因为本流程没有这些功能。

## 7. Meta 后台填写内容

在“请详细说明你的应用将如何使用所申请的权限或功能”中填写：

> Our desktop application uses pages_read_engagement to read profile details for a Facebook Page managed by the current authorized user. After Facebook user OAuth, the advertiser clicks Load Pages and then Load Page Details for one Page. The app displays the Page name, full Page ID, profile picture, category, and Facebook link so the advertiser can verify the Page identity before working with ads that reference that Page. This reduces incorrect Page IDs and permission errors. The permission is necessary because these Page metadata fields must be loaded from Meta for this verification step, and pages_read_engagement is also a required dependency of ads_management. The workflow is read-only. It does not read Page posts, followers, or Insights, and it does not create, modify, or delete any Page or advertising object. The app uses Facebook user OAuth and does not use a system-user token or server-to-server authentication.

中文含义：

> 本桌面应用使用 pages_read_engagement 读取当前授权用户所管理 Facebook Page 的主页资料。用户完成 Facebook OAuth 后，先点击 Load Pages，再对一个 Page 点击 Load Page Details。应用显示 Page 名称、完整 ID、头像、类别和 Facebook 链接，帮助广告主在处理关联该 Page 的广告前核对 Page 身份，减少 Page ID 错误和权限错误。软件必须从 Meta 加载这些 Page 元数据才能完成此核对步骤，同时 pages_read_engagement 也是 ads_management 的必要依赖。本流程只读，不读取 Page 帖子、粉丝或 Insights，也不创建、修改或删除任何 Page 或广告对象。应用使用 Facebook 用户 OAuth，不使用系统用户 Token 或服务器间认证。

后台文字、英文字幕和实际画面必须使用相同的按钮名和相同的五项数据：Page name、full Page ID、profile picture、category、Facebook link。不要在后台说明中加入视频没有展示的功能。

## 8. Reviewer Instructions

> 1. Launch the desktop application and confirm that Facebook authorization is Not connected.
> 2. Complete Facebook Web Authorization with the provided test user.
> 3. Return to the application and confirm Connected and the current Facebook user.
> 4. Click Load Pages.
> 5. In the Pages tab, click Load Page Details for one accessible Page. Selecting the Page first is not required.
> 6. Review the Page name, full Page ID, profile picture, category, Facebook link, and Read-only status.
> 7. Open the API tab and verify the GET request to /{page-id} with an HTTP 200 response. No Page or advertising object is changed.

## 9. 失败排查

- 看不到 **Load Page Details**：当前安装包不是最新版本。
- 提示缺少权限：删除旧 Facebook 授权后重新完成 Web Authorization。
- 提示无法访问 Page：确认测试用户确实管理该 Page，然后重新点击 Load Pages。
- 提示未返回 Page Access Token：检查该用户的 Page 管理权限并重新授权。
- 类别、头像或链接显示 Not provided：换用资料完整的测试 Page 后重新录制。
- API 不是 HTTP 200：先修复错误，不要上传失败录屏。

## 10. 成功标准

- 视频从 English、Not connected 开始，并展示完整 Facebook 授权。
- 登录、授权、Load Pages、Load Page Details、产品结果和 API HTTP 200 必须出现在同一段完整视频中。
- Load Pages 返回至少 1 个 Page。
- 用户点击 Load Page Details，产品页面显示完整 Page 资料。
- Page 名称、完整 ID、头像、类别和 Facebook 链接不脱敏。
- API 页显示 `GET /v25.0/{page-id}` 和 HTTP 200。
- 产品界面和 API 面板没有显示任何 Access Token 或 App Secret。
- 没有启动智纹浏览器，没有读取帖子、粉丝或 Insights，也没有写入数据。
- Meta 后台只上传本权限的新录屏，后台申请理由、字幕和画面内容逐项一致。

官方参考：[Meta Permissions Reference](https://developers.facebook.com/docs/permissions/)；[Meta Pages API — Manage Pages](https://developers.facebook.com/docs/pages-api/manage-pages/)

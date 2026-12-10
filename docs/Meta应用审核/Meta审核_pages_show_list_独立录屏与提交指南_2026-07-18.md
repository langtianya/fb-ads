# Meta 审核：pages_show_list 独立录屏与提交指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 权限：`pages_show_list`
- 用途：作为 `ads_management` 的依赖，读取并展示当前用户管理的 Page
- 当前进度：**功能、英文字幕视频和上传均已完成**
- 更新日期：2026-07-20
- 已上传视频：`pages_show_list_subtitled.mp4`
- 本地文件：`C:\Users\Administrator\Desktop\录屏\ff-导出视频\pages_show_list_subtitled.mp4`

## 1. Meta 要求什么

Meta 官方要求视频展示：

1. 完整的 Facebook 登录和授权。
2. 用户主动加载自己管理的 Page。
3. Page 成功加载并显示在应用中。

`pages_show_list` 本身没有其他依赖。但它是 `ads_management` 的依赖，所以后台用途说明必须写清楚这一点。

## 2. 当前功能负责什么

`pages_show_list` 只读取并展示当前 Facebook 用户管理的 Page：

- 不读取源广告账户或目标广告账户。
- 不读取 Page 帖子、粉丝或 Insights。
- 不判断 Page 是否能在目标广告账户中使用。
- 不创建、修改或删除 Page 和广告对象。

`pages_read_engagement` 和跨账户 Page 兼容检查以后单独处理，不放进本次录屏。

## 3. 本次实现边界

- 本次只完成 Page 列表读取和展示。
- 录屏不操作 Page 选择功能，也不显示 `Selected Page`。
- 全程只调用 Meta Graph API，不启动或控制智纹浏览器。

## 4. 软件已经增加的功能

当前软件已经增加以下纯 API 功能：

- OAuth 增加并校验 `pages_show_list`。
- 授权区域增加 **Load Pages** 按钮。
- 增加 **Pages** 页签。
- 点击按钮后调用：

  `GET /v25.0/me/accounts?fields=id,name,tasks&limit=100`

- 完整处理分页。
- 显示 Page 名称、完整 Page ID、管理任务和访问状态。
- 页面不显示 Page Access Token、User Access Token 或 App Secret。

这段功能只使用 Meta Graph API，不调用智纹浏览器、Playwright 或 Ads Manager 页面自动化。

## 5. 为什么申请 pages_show_list

应用使用 `pages_show_list` 读取并展示当前广告主实际管理的 Page，帮助用户核对 Page 名称、完整 ID、管理任务和访问状态，减少使用错误 Page ID 或无权限 Page 的情况。

本权限作为 `ads_management` 的依赖使用。本视频只展示 Page 列表，不读取 Page 帖子、粉丝或 Insights，也不执行广告写入。

## 6. 录屏前准备

- 测试用户至少管理 1 个 Facebook Page。
- 该 Page 能通过 `/me/accounts` 返回。
- 从应用和 Facebook“应用和网站”中移除旧授权。
- 应用切换为 **English**，状态为 **Not connected**。
- 使用 Meta API 模式，不启用智纹浏览器。
- Page 名称、完整 ID 和管理任务可以展示，不需要脱敏。
- Token、密码、Cookie 和 App Secret 不得展示。

## 7. 逐秒录屏脚本

已上传视频时长约 1 分 09 秒，实际画面如下：

| 时间 | 操作 | 画面必须看到 |
|---|---|---|
| 00:00–00:06 | 展示应用首页 | English、Not connected |
| 00:06–00:18 | 开始 Web Authorization | 展示 Facebook 网页授权流程 |
| 00:18–00:31.5 | 授予 `pages_show_list` | 展示本权限的授权过程 |
| 00:31.5–00:37 | 返回应用 | Connected、当前 Facebook 用户 |
| 00:37–00:42 | 点击 **Load Pages** | 用户主动发起查询 |
| 00:42–00:59 | 查看 Pages 页签 | Page 名称、完整 ID、管理任务、Available to current user |
| 00:59–01:08.77 | 打开 API 页 | `GET /v25.0/me/accounts` 和 HTTP 200 |

不要点击 Preview、Start、Load Businesses 或 Query Ad Accounts。

## 8. 英文字幕和中文核对

| 顺序 | 英文字幕 | 中文含义 |
|---|---|---|
| 1 | The app starts without Facebook authorization. | 应用启动时尚未获得 Facebook 授权。 |
| 2 | The user starts the Facebook Web Authorization flow. | 用户开始 Facebook 网页授权流程。 |
| 3 | pages_show_list is requested to retrieve the Facebook Pages managed by the current user. | 应用申请 pages_show_list，用于读取当前用户管理的 Facebook Page。 |
| 4 | Facebook authorization is complete for the current user. | 当前用户已完成 Facebook 授权。 |
| 5 | The user clicks Load Pages to retrieve accessible Facebook Pages. | 用户点击 Load Pages，读取其有权访问的 Facebook Page。 |
| 6 | The app shows each Page name, full ID, management tasks, and access status. | 应用显示 Page 名称、完整 ID、管理任务和访问状态。 |
| 7 | The API panel confirms GET /me/accounts with an HTTP 200 response. | API 面板显示 GET /me/accounts，并返回 HTTP 200。 |

## 9. Meta 后台填写内容

直接粘贴以下英文：

> Our desktop application uses pages_show_list as a required dependency of ads_management. After Facebook user OAuth, an authorized advertiser clicks Load Pages to retrieve the Facebook Pages they manage. The app displays each Page name, full Page ID, management tasks, and access status. This helps advertisers identify the Page assets available to their Facebook account before working with ads and reduces incorrect Page IDs and permission errors. This permission is necessary because advertising creatives are associated with a Facebook Page, and the app must identify the Pages managed by the current authorized user. This workflow only reads and displays the Page list. It does not read Page posts, followers, or Insights, and it does not create or modify any Page or advertising object.

中文含义：

> 本桌面应用将 pages_show_list 作为 ads_management 的必要依赖权限使用。用户完成 Facebook OAuth 后，点击 Load Pages 读取自己管理的 Facebook Page。应用显示 Page 名称、完整 ID、管理任务和访问状态，帮助广告主在处理广告前核对当前 Facebook 账号可访问的 Page 资产，减少 Page ID 错误和权限错误。广告素材需要关联 Facebook Page，因此应用必须识别当前授权用户管理的 Page。本流程只读取和展示 Page 列表，不读取 Page 帖子、粉丝或 Insights，也不创建或修改 Page 和广告对象。

## 10. Reviewer Instructions

> 1. Launch the desktop application and confirm that Facebook authorization is Not connected.  
> 2. Complete Facebook Web Authorization with the provided test user.  
> 3. Return to the application and confirm Connected and the current Facebook user.  
> 4. Click Load Pages.  
> 5. In the Pages tab, review the Page name, full Page ID, management tasks, and access status.  
> 6. Open the API tab and verify the GET request to /me/accounts with an HTTP 200 response. No Page content is read and no advertising object is changed.

## 11. 成功标准

- 视频从 Not connected 开始，并完整展示 Facebook 授权。
- 应用显示至少 1 个测试用户管理的 Page。
- Page 名称、完整 ID、管理任务和访问状态清楚可见。
- API 页显示 `/me/accounts` 和 HTTP 200。
- 没有显示任何 Token。
- 没有启动或控制智纹浏览器。
- 没有读取 Page 内容，也没有创建或修改广告。

官方参考：[Meta Permissions Reference](https://developers.facebook.com/docs/permissions/)；[Meta Pages API — Manage Pages](https://developers.facebook.com/docs/pages-api/manage-pages/)

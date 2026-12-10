# Meta 审核：business_management 重新提交与录屏指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 适用应用：Facebook Ads Automation / 广告复制自动化
- 申请权限：`business_management`
- 更新日期：2026-07-18

## 当前进度（2026-07-18）

- [x] `business_management` 端到端录屏已完成。
- [x] 英文字幕版视频已上传至 Meta App Review 后台。
- [x] 权限用途说明和 Reviewer Instructions 已按已上传视频核对。
- [ ] 将本文最新文字填入 Meta 后台并重新提交审核。
- [ ] 等待 Meta 审核结果。

注意：“视频已上传”只表示录屏文件已替换或添加到后台，不代表审核已经重新提交或通过。

## 1. 为什么申请 business_management

我们的用户可能同时管理多个 Business Portfolio（BM）和广告账户。应用需要让已登录用户查看自己有权访问的 BM，并确认每个广告账户属于该 BM 的 Owned 资产还是 Client 资产，避免用户认错 BM 或广告账户。

用户点击 **Load Businesses** 后，应用使用 `business_management` 完成以下只读查询：

- `GET /me/businesses`：读取 BM 名称、完整 BM ID 和验证状态。
- `GET /{business-id}/owned_ad_accounts`：读取 BM 自有广告账户。
- `GET /{business-id}/client_ad_accounts`：读取 BM 客户广告账户。

界面展示广告账户名称、完整 ID、Owned/Client 关系和账号状态。没有该权限，应用无法读取这些 BM 及其广告账户关系。

该功能不读取人员列表，也不编辑、分配、解绑或删除任何 Business 和广告账户资产。本用例使用真实用户 OAuth，不是服务器间调用，也不使用系统用户口令。

## 2. 上次拒绝原因与本次修正

上次反馈时间：**2026/7/6 04:36**

反馈结论：用例有效，但录屏文件与用例详情不一致，没有展示备注中描述的端到端体验，因此违反[开发者政策第 1.6 条](https://developers.facebook.com/devpolicy/)的审核要求。

本次已上传录屏连续展示：

1. 应用从 **Not connected** 开始。
2. 完整的 Meta Web Authorization 登录和授权流程。
3. 用户允许应用使用所申请权限。
4. 授权完成后显示 **Connected** 和当前 Facebook 用户。
5. 用户主动点击 **Load Businesses**。
6. 产品界面显示 BM，以及广告账户的名称、完整 ID、关系和状态。

应用界面使用英文，并用英文字幕解释按钮用途；Meta 授权页面的语言由测试账号设置决定。具体要求参考 [Meta 屏幕录制指南](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings)。

## 3. 录制前准备

- 测试用户至少能访问 1 个 BM，以及该 BM 下至少 1 个 Owned 或 Client 广告账户。
- 在应用中清除旧授权，并从 Facebook“应用和网站”中移除旧授权，确保重新出现真实授权页面。
- 应用切换为 English，授权状态为 **Not connected**。
- 关闭智纹浏览器模式；Business 数据必须由 Meta Graph API 读取。
- 可以展示 Facebook 用户、BM 和广告账户的名称、完整 ID 与状态。
- 不得展示 Access Token、App Secret、Cookie、密码或代理凭据。

## 4. 已上传视频的中英文字幕

已上传视频时长约 1 分 12 秒，实际烧录了以下 7 条英文字幕：

| 顺序 | 英文字幕 | 中文含义 |
|---|---|---|
| 1 | The app starts without Facebook authorization. | 应用启动时尚未获得 Facebook 授权。 |
| 2 | The user starts the Facebook Web Authorization flow. | 用户开始 Facebook 网页授权流程。 |
| 3 | business_management is requested to read accessible Businesses and their ad-account relationships. | 应用申请 `business_management` 权限，用于读取用户可访问的商务管理平台（BM）及其广告账户关系。 |
| 4 | Facebook authorization is complete for the current user. | 当前用户已完成 Facebook 授权。 |
| 5 | The user clicks Load Businesses to load accessible business assets. | 用户点击“Load Businesses”，加载其有权访问的商务资产。 |
| 6 | The app shows the Business name, full ID, and verification status. | 应用显示 BM 名称、完整 ID 和验证状态。 |
| 7 | The app shows Owned and Client ad accounts with full IDs and status. | 应用显示自有（Owned）和客户（Client）广告账户的完整 ID 及账号状态。 |

实际画面中的 5 个广告账户均标记为 **Client**。第 7 条字幕中的 “Owned and Client” 表示软件能够区分这两种关系，不表示本次画面同时出现了两种账户。

不要点击 Ad Accounts Query、Preview、Start、编辑或解绑。普通浏览器只用于用户手动完成 OAuth；应用不会启动或控制智纹浏览器来读取 Business 数据。

## 5. 提交后台的权限用途说明

直接粘贴以下英文内容：

> Our desktop application uses business_management to let an authorized user load the Business Portfolios they can access and identify the Owned and Client ad accounts connected to each Business. The app displays the Business name, full Business ID, verification status, ad-account name, full ad-account ID, relationship, and account status. This access is required because the user may manage multiple Businesses and needs to identify the correct Business and ad-account relationship. The workflow is read-only. It does not read people, assign roles, edit assets, unlink accounts, or delete Business data. The app uses Facebook user OAuth and does not use a system-user token or server-to-server authentication.

## 6. Reviewer Instructions

直接粘贴以下英文内容：

> 1. Launch the desktop application and confirm that Facebook authorization is Not connected.
> 2. Select Web Authorization, generate the authorization link, and complete Facebook login and permission authorization with the provided test user.
> 3. Return to the application and confirm Connected and the current Facebook user.
> 4. Click Load Businesses.
> 5. In the Businesses tab, review the Business name, full Business ID, verification status, and the displayed ad accounts with full IDs, Client relationship labels, and account status. No asset is modified in this workflow.

## 7. 重新提交时怎么处理旧录屏

- 不要删除 Meta App、Facebook Login 产品或 `business_management` 权限。
- 在被退回的审核请求中编辑 `business_management` 用例详情。
- 能删除旧附件时，删除旧录屏并只上传本次新录屏。
- 不能删除旧附件时，上传新录屏，并在备注第一行写：

  `Please review the newly uploaded business_management recording. It replaces the previous recording.`
- 确认后台用途说明、Reviewer Instructions 和新录屏中的实际操作完全一致后再提交。

提交前只检查四点：英文界面、英文字幕、完整 OAuth、完整 Load Businesses 结果。不要再次提交与文字说明不一致的视频。

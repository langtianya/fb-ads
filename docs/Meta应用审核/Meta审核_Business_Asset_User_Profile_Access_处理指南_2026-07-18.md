# Meta 审核：业务资产用户资料访问权限处理指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 功能：`Business Asset User Profile Access`
- 上次结果：用例无效
- 本轮决定：**移除，不申请，不录屏**
- 更新日期：2026-07-18

## 1. 为什么不申请

这项功能用于读取“与 BM 资产互动的用户”的资料，例如用户 ID、姓名和头像。

当前软件没有以下功能：

- 读取 BM 人员或员工列表。
- 显示 BM 人员数量、姓名或头像。
- 读取与业务资产互动用户的资料。
- 使用这些用户资料完成广告管理功能。

软件现在只显示“当前完成 Facebook 登录的用户”。这个用户的 ID 和姓名由 Facebook 登录自带的 `public_profile` 提供，不需要申请业务资产用户资料访问权限。

BM 和广告账户由 `business_management` 读取；Campaign、Ad Set 和 Ad 由 `ads_read` 或 `ads_management` 读取，也不需要这项功能。

因此 Meta 判定当前用例无效是合理的。本轮继续申请，很可能再次被拒。

## 2. Meta 后台怎么操作

1. 打开被退回的 App Review 请求。
2. 点击编辑审核内容。
3. 找到 **Business Asset User Profile Access / 业务资产用户资料访问权限**。
4. 点击删除、移除请求或取消申请。
5. 不填写申请理由，不上传这项功能的录屏。
6. 只保留本轮真正使用的 `business_management`、`ads_read`、`ads_management` 和 `Marketing API Access Tier`。
7. 确认其他项目内容后重新提交。

如果退回的请求不能单独删除这项功能，就撤回当前请求，再新建一份不包含它的审核请求。不要删除 Meta App，也不要删除 Facebook Login。

## 3. 如果后台要求填写备注

只有在无法直接删除、后台要求解释时，填写：

> Business Asset User Profile Access is not required by the current version of our application and has been removed from this submission. The app only displays the currently authorized Facebook user through public_profile. It does not read profile fields of people who interact with Business assets.

中文含义：

> 当前版本的软件不需要业务资产用户资料访问权限，因此本次提交已将其移除。软件只通过 public_profile 显示当前完成授权的 Facebook 用户，不读取与 BM 资产互动人员的资料字段。

## 4. 不要这样填写

- 不要说“显示当前 Facebook 登录用户”需要此功能。
- 不要用 BM 名称、BM ID 或广告账户作为申请证据。
- 不要填写“FB 个人号数量、员工列表、人员头像”等软件没有的功能。
- 不要为了通过审核临时调用一次接口，却没有真实产品功能。

## 5. 以后什么时候可以申请

只有以后真正增加“读取并展示与 BM 资产互动用户的 ID、姓名或头像”的核心功能，而且能说明这些资料给用户带来的实际价值时，才重新申请。

届时需要先实现完整界面和数据用途，再单独录制从 Facebook 授权到用户资料展示的端到端视频。当前版本不做这项功能。

官方参考：[Meta 功能参考](https://developers.facebook.com/docs/features-reference)

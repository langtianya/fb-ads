# Meta 审核：Marketing API Access Tier 重新提交指南

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



- 当前状态：**Not approved**
- 上次反馈：2026/7/6 04:36
- 更新日期：2026-07-22

> 2026-07-22 补充：Meta App 当前正在审核且无法切换 Live。真实 API 创建在 Creative 阶段返回 `code=100/subcode=1885183`。不要为了累计调用量反复执行这条必然失败的 POST；它会留下图片、Campaign、Ad Set，并增加失败请求。审核期间只使用产品真实触发且能够成功的 GET/只读流程维持证据，具体计数和成功率仍以 Meta 后台 Testing 页面为准。

## 1. 现在是什么意思

`Marketing API Access Tier` 不是登录权限。简单说，它是 Meta 给 Marketing API 提高调用额度的资格。

当前显示 **Not approved**，表示这项资格还没有通过，应用仍是受限级别。

上次被拒的原因是：Meta 审核时没有看到这个 App ID 在最近 15 天内完成足够的成功广告 API 请求。不是软件用途有问题。

## 2. 重新提交条件

- 正在审核的这个 App ID，在最近 15 天内至少有 **500 次 Marketing API 请求**。
- 错误率低于 **15%**，即成功率至少 **85%**。
- 最终看 Meta 后台的 **Testing** 页面，数据可能延迟约 24 小时。

这里算的不是历史总数。超过 15 天的请求会被移除；其他 App ID、Facebook 登录、Preview 和打开 API 日志都不算。

没有接口可以查询这个“500 次”进度，只能去 Meta 后台的 Testing 页面查看。

## 3. 调用哪些接口

不需要每个接口调用 500 次。下面这些接口的成功请求会合并计算：

- `GET /v25.0/me/adaccounts`
- `GET /v25.0/act_{account-id}/campaigns`
- `GET /v25.0/act_{account-id}/adsets`
- `GET /v25.0/act_{account-id}/ads`

发送一次请求通常算一次。一次返回 100 条数据，仍然只算一次。

不要批量创建广告来凑数量。使用这些读取接口完成真实测试即可。重新提交到审核完成期间，可以每天做约 40 次成功读取，避免之前的请求超过 15 天后被移除。

## 4. Meta 后台填写内容

直接粘贴以下英文：

> Our desktop application uses the Marketing API Access Tier to support authorized advertisers who manage multiple ad accounts through Meta's Marketing API. After Facebook user OAuth, users can load the Business Portfolios and ad accounts they can access, browse Campaign, Ad Set, and Ad objects, and select an existing Campaign to copy to an authorized target ad account. The user reviews the planned operation in Preview and explicitly clicks Start before the app creates the Campaign copy and related ad structure. This saves time and reduces setup errors when advertisers reuse existing advertising structures across authorized accounts. The tier is necessary to support legitimate production API volume and multiple authorized ad accounts as users scale their advertising operations. The app only accesses assets granted to the current user, does not request Ads Insights in this workflow, and does not use a system-user token or server-to-server authentication.

中文含义：

> 本桌面应用使用 Marketing API Access Tier，帮助已授权广告主管理多个广告账户。用户完成 Facebook OAuth 后，可以加载自己有权访问的 BM 和广告账户，查看 Campaign、Ad Set 和 Ad，并选择一个现有 Campaign 复制到有权管理的目标广告账户。用户先在 Preview 中确认操作，再主动点击 Start，应用才会创建 Campaign 副本及相关广告结构。这可以帮助用户节省时间，并减少跨广告账户复用广告结构时的配置错误。随着用户广告业务扩大，应用需要该访问级别支持正常的生产调用量和多个已授权广告账户。应用只访问当前用户已经授权的资产，不在本流程中请求 Ads Insights，也不使用系统用户 Token 或服务器间认证。

填完后，勾选下面的合理使用承诺。

## 5. 是否需要录屏

上次是因为调用数量不够，不是因为录屏。

- 后台没有视频上传框：不需要单独录屏。
- 后台明确要求视频：使用状态完全成功的 `ads_management` 端到端视频。
- 当前 `ads_management` 视频出现 `Operation failed. See Logs for details.`，修正前不建议用于此项审核。

## 6. 重新提交步骤

1. 打开 Testing 页面，确认 500 次调用和 85% 成功率都显示完成。
2. 如果刚做完调用，等待最多约 24 小时再查看。
3. 编辑被退回的 `Marketing API Access Tier`。
4. 粘贴第 4 节英文说明并勾选合理使用承诺。
5. 重新提交审核。

达到条件后，`Not approved` 不会自动变成通过。必须重新提交，然后等待 Meta 审核。

官方参考：[Meta Marketing API Access](https://developers.facebook.com/docs/marketing-api/access)

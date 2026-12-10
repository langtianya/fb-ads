# Meta 应用上线审核清单

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



更新日期：2026-07-22

完整流程文档：[`Meta开发账号到应用上线完整流程.md`](Meta开发账号到应用上线完整流程.md)

## 目标

让外部客户可以用自己的 Facebook 账号授权本软件读取和管理其有权限的广告账户。

上线后不能只靠测试者身份。Meta App 需要完成必要配置、业务验证、权限审核，并切换到上线状态。

## 当前现场状态（2026-07-22）

- Meta App 正在审核，当前无法切换为 Live。
- 桌面端 `0.1.512` 已完成 Meta API 创建链的参数修复和本地验证。
- 真实 API 已成功完成图片上传、Campaign 和 Ad Set 创建。
- 创建新 Creative 时，Meta 返回 `code=100/subcode=1885183`，明确说明 App 仍处于开发状态；后续 Ad 请求未发送。
- 该错误不是预算、竞价、Page 或数据集字段错误，没有请求参数层面的绕过方案。
- 审核期间不再反复执行真实创建，避免继续留下图片、Campaign 和 Ad Set；识别、GET 查询、模拟测试、类型检查和构建可以继续。

对应错误记录：[`META-100-1885183`](../../.memory/meta-api-errors/META-100-1885183.md)

## 公司需要准备的资料

- 公司主体信息：公司法定名称、注册地址、电话、官网或业务介绍页、联系邮箱。
- 公司证明文件：营业执照、公司注册证明或等效官方文件。文件上的名称、地址、电话要和 Meta 后台填写一致。
- 管理员账号：用于管理 Meta Business、Meta Developers 和广告资产的 Facebook 账号，建议开启双重验证。
- 网站页面：隐私政策 URL、用户数据删除说明 URL。当前可用 Worker 地址：`https://域名/privacy.html`、`https://域名/data-deletion.html`。
- 应用资料：应用名称、应用图标、应用分类、客服邮箱、应用用途说明。
- 审核材料：一段操作录屏，展示用户如何登录、授权、读取广告账户、复制广告，并说明为什么需要广告权限。

## 软件建议申请的权限

当前核心广告权限：

- `ads_management`：读取、创建、复制、更新广告系列、广告组、广告和素材。
- 当前版本不申请 `ads_read`，也不提供广告成效分析或报表功能；后续增加相关功能时再单独申请和审核。

主页和素材相关权限：

- `pages_show_list`：读取用户可管理的公共主页列表，用于确认广告素材关联的主页。
- `pages_read_engagement`：读取公共主页内容、互动和帖子基础信息，用于识别原广告帖、素材和主页内容。
- `pages_manage_ads`：允许应用代表主页管理广告相关能力，适合涉及主页广告素材、帖子广告或主页身份投放的场景。
- `pages_manage_posts`：创建或管理主页帖子；如果软件后续要生成新帖子、Dark Post 或不保留原帖复制广告，需要准备这个权限。

商务资产相关权限：

- `business_management`：读取和管理 Business Manager 里的业务资产，例如广告账户、主页、人员和资产授权关系。涉及跨 Business、资产管理或系统用户时建议准备。

基础登录权限：

- `public_profile`：Facebook 登录基础信息，用于显示授权用户 ID 和姓名。

建议一并申请或确认的功能：

- `Ads Management Standard Access`：允许应用访问 Marketing API 的正式广告管理能力。
- `Business Asset User Profile Access`：如果 Meta 后台要求识别业务资产用户资料，再按审核提示补充。

说明：权限不是越多越容易过审。多申请可以提前准备，但每个权限都要有真实功能、操作录屏和文字说明。开发模式下通常只有管理员、开发者、测试者能用；要给外部客户使用，必须通过对应权限审核，并让 App 处于上线状态。

## Meta 后台要做什么

1. 在 Meta Developers 完善 App 基本信息。
2. 填写应用域名：`域名`。
3. 填写隐私政策 URL 和数据删除说明 URL：
   - 隐私政策 URL：`https://域名/privacy.html`
   - 数据删除说明 URL：`https://域名/data-deletion.html`
4. 配置 Facebook Login 的有效 OAuth 跳转 URI：
   `https://域名/facebook/oauth/callback`
5. 如果保留设备授权，开启 `Login from Devices`，并配置 Client Token。
6. 在 Cloudflare Worker 只设置 `META_APP_ID`；`META_APP_SECRET` 仅保存在受控本机，不上传到 Worker。
7. 先用管理员、开发者、测试者账号完成完整授权测试。
8. 在 Meta Business Suite / Business Settings 里完成业务验证。
9. 在 App Review / Permissions and Features 里提交 `ads_management`、`Ads Management Standard Access` 等当前功能需要的审核；暂不提交 `ads_read`。
10. 审核通过后，把 App 切换为 Live / 上线状态。

## 审核通过后的最小生产验收

1. 确认 App 已是 Live，所需权限和 Marketing API 访问级别均显示可用。
2. 重新完成 Facebook 授权或生成新 Token，并确认 Token 对应同一个已上线 App。
3. 先在 Ads Manager 检查审核期间测试留下的图片、Campaign 和 Ad Set，按业务决定保留、暂停或手动删除。
4. 只执行 1 条 `PAUSED` 创建任务，不批量运行。
5. 界面日志必须依次显示预算/资产预检、图片迁移、Campaign、Ad Set、Creative 和 Ad 完成。
6. 确认不再出现 `1885183`，并在 Ads Manager 核对 Page、Pixel、预算、竞价、素材和最终 Ad。
7. 复测成功后更新错误记忆和 `HANDOFF.md`，再扩大测试范围。

## 审核重点

Meta 通常会看这些点：

- 公司主体是否真实，资料是否一致。
- App 是否有清晰用途，是否真的需要广告读取和管理权限。
- 用户是否主动登录并授权。
- 软件是否只操作用户有权限的广告账户。
- 隐私政策是否说明收集什么、怎么使用、怎么删除。
- 录屏是否完整展示权限使用场景。

如果应用被认定为替其他企业访问业务数据的技术服务商，可能还需要做 Access Verification。这个和 App Review 是两件事。

## 时间预估

这是经验预估，不是 Meta 保证时间：

- 公司资料、隐私政策、录屏准备：1-2 天。
- Cloudflare Worker 和 Meta App 配置：0.5-1 天。
- 内部测试者完整测试：0.5-1 天。
- 业务验证：顺利时 1-7 个工作日；资料不一致可能拖到 2-4 周。
- App Review 权限审核：顺利时 3-10 个工作日；被拒后补材料通常再加 3-10 个工作日。
- 整体上线：顺利约 1-2 周；比较现实按 2-4 周准备；多次被拒可能 1-2 个月。

## 最容易被拒的点

- 公司名称、地址、电话和证明文件不一致。
- 录屏没有展示真实广告账户授权和广告操作。
- 权限说明没有对应当前实际功能，或仍声称当前版本需要 `ads_read`。
- 隐私政策或数据删除说明无法访问。
- App 仍然只对测试者可用，没有完成对应权限审核。
- 回调地址、应用域名、Worker 地址不匹配。

## 推荐提交说明

可以这样描述用途：

> 本应用是桌面端 Facebook广告自动化工具。用户使用自己的 Facebook 账号登录并授权后，应用读取用户有权限的广告账户、广告系列、广告组、广告和素材配置，并根据用户主动选择的复制配置，在目标广告账户中创建或更新广告对象。应用不会出售用户数据，也不会在未授权情况下访问广告账户。

## 官方参考

- Meta Permissions Reference: https://developers.facebook.com/docs/permissions/
- Ads Management Standard Access: https://developers.facebook.com/docs/features-reference/ads-management-standard-access/
- App Basic Settings: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings/
- Business Verification: https://developers.facebook.com/docs/development/release/business-verification/
- Access Verification: https://developers.facebook.com/docs/development/release/access-verification/

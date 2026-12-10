# Meta 开发账号、应用创建、审核与上线完整流程

<!-- status: historical; reviewed: 2026-10-13; scope: evidence-only -->

> 本文只保留原日期的审核证据和提交记录。文中的“当前”“已上传”“已通过”均指记录当时，不代表今天的状态。旧按钮、绝对路径和提交话术须重新验证；不得直接照抄。当前流程见[目录](README.md)。



更新日期：2026-07-22

## 适用范围

本文用于指导“Facebook广告自动化”从准备 Meta 开发账号、创建 Meta App、完成业务验证、提交权限审核，到最终上线给外部客户使用的完整流程。

本项目的目标是：外部客户使用自己的 Facebook 账号主动授权后，软件读取其有权限的广告账户、广告系列、广告组、广告、素材和报表数据，并按用户配置在目标广告账户中创建或更新广告对象。

## 总流程

1. 准备公司、账号、域名和法务资料。
2. 注册 Meta 开发者账号。
3. 创建或确认 Meta Business Portfolio。
4. 创建 Meta App，并绑定业务主体。
5. 配置 Facebook Login、OAuth 回调、隐私政策和数据删除页面。
6. 部署并验证 Cloudflare Worker 授权服务。
7. 用管理员、开发者或测试者身份完成内部授权和 API 调用测试。
8. 准备 App Review 材料、权限说明、数据处理说明和操作录屏。
9. 完成 Business Verification，必要时完成 Access Verification。
10. 提交 App Review / Permissions and Features 审核。
11. 审核通过后切换 Live / 上线状态。
12. 使用非角色用户做生产验收，并持续完成 Data Use Checkup 和权限维护。

## 角色分工

| 角色 | 负责内容 |
| --- | --- |
| 公司负责人 | 提供公司主体信息、营业执照或注册证明、官网、业务联系人。 |
| Meta 管理员 | 注册开发者账号，创建 Business Portfolio，管理 Meta App、Business Settings 和 App Review。 |
| 开发负责人 | 部署 Worker，配置 OAuth，提供 API 调用说明、测试账号、录屏流程和错误排查。 |
| 法务或运营 | 准备隐私政策、数据删除说明、用户数据用途说明、服务条款。 |
| 测试人员 | 用测试广告账户完成登录、授权、读取广告、复制广告和回归验证。 |

建议至少准备 2 个 Meta App 管理员账号，并全部开启双重验证，避免单个账号受限导致无法管理应用。

## 需要提前准备的资料

### 公司主体资料

| 资料 | 要求 |
| --- | --- |
| 公司法定名称 | 必须与营业执照、注册证明、官网或公开资料一致。 |
| 注册地址 | 必须与证明文件一致，英文或拼音写法要统一。 |
| 官方电话 | 能接收 Meta 验证电话或能在公开渠道证明归属。 |
| 官网或业务介绍页 | 域名需可访问，页面能看出公司真实业务。 |
| 公司邮箱 | 建议使用公司域名邮箱，避免只使用个人邮箱。 |
| 营业执照或注册证明 | 文件清晰，包含公司名称、注册地址、注册号等信息。 |
| 地址或电话证明 | 如水电账单、银行账单、税务文件、政府文件等，按 Meta 后台要求提供。 |
| 负责人信息 | 负责审核沟通的姓名、职位、邮箱、电话。 |

### Meta 账号和业务资产资料

| 资料 | 要求 |
| --- | --- |
| Facebook 个人账号 | 用真实身份账号注册为 Meta Developer。 |
| 双重验证 | 管理员账号必须开启，Business Portfolio 通常也会要求成员开启。 |
| Meta Business Portfolio | 用于承载公司主体、广告账户、主页、域名和应用。 |
| 广告账户 | 至少准备一个可用于测试读取和创建广告对象的广告账户。 |
| Facebook Page | 如广告素材涉及主页帖子、主页身份或 Dark Post，需要准备有权限的主页。 |
| 测试用户 | 加入 App roles 的管理员、开发者或测试者，用于开发模式测试。 |

### 网站和法务页面

| 页面 | 本项目建议地址 |
| --- | --- |
| 隐私政策 URL | `https://你的-worker域名/privacy.html` |
| 用户数据删除说明 URL | `https://你的-worker域名/data-deletion.html` |
| OAuth 回调 URL | `https://你的-worker域名/facebook/oauth/callback` |
| 授权入口测试 URL | `https://你的-worker域名/facebook/oauth/start` |

这些页面必须使用 HTTPS，外网可访问，不能返回 404、登录页、Cloudflare 拦截页或空白页。

### 应用资料

| 资料 | 示例或说明 |
| --- | --- |
| App 名称 | 建议使用正式产品名，不要使用容易被误解为 Meta 官方的名称。 |
| App 图标 | 方形图标，清晰展示产品或公司标识。 |
| App 分类 | 选择与广告管理、商务工具或生产力工具最接近的分类。 |
| 联系邮箱 | 可长期接收 Meta 审核通知。 |
| App 域名 | Worker 域名或正式业务域名。 |
| 服务条款 URL | 如已有则填写；没有时建议准备。 |
| 数据保护联系人 | 如后台要求，填写负责隐私和数据保护的联系人。 |

## 阶段 1：注册 Meta 开发者账号

Meta 开发者账号通常不是单独申请一个企业账号，而是由 Facebook 个人账号注册成为 Meta Developer。企业身份在后续通过 Business Portfolio 和 Business Verification 体现。

操作步骤：

1. 使用负责管理应用的 Facebook 账号登录 Meta for Developers。
2. 进入开发者注册流程。
3. 同意 Meta 平台条款和开发者政策。
4. 按后台要求完成邮箱、手机号或账号验证。
5. 注册完成后确认可以进入 App Dashboard。
6. 在 Developer Settings 中确认通知邮箱、联系方式和安全设置。

完成标准：

- 可以访问 Meta Developers 的 App Dashboard。
- 账号开启双重验证。
- 至少另一个可信账号被添加为管理员或后续可添加为管理员。

风险点：

- 不要使用临时 Facebook 账号、共享账号或长期未维护账号。
- 不要只绑定个人邮箱；审核通知和安全通知需要可长期接收。
- 管理员账号被限制、被盗或未开启双重验证，可能导致应用无法上线或无法提交审核。

## 阶段 2：创建或准备 Business Portfolio

Business Portfolio 用来承载公司业务主体、广告账户、主页、域名、人员权限和应用绑定。广告管理类 App 通常需要与已验证的业务主体关联。

操作步骤：

1. 进入 Meta Business Suite 或 Business Settings。
2. 创建或选择公司的 Business Portfolio。
3. 在 Business info 中填写公司法定名称、地址、电话、官网。
4. 添加管理员、财务联系人和必要的开发人员。
5. 添加或确认广告账户、主页、域名等业务资产。
6. 在 Security Center 中按提示开启双重验证和业务验证。

完成标准：

- Business Portfolio 中的公司名称、地址、电话、官网与证明文件一致。
- 至少一个管理员拥有完整控制权限。
- 用于测试的广告账户和主页已经加入业务资产，管理员拥有足够权限。

## 阶段 3：完成 Business Verification

Business Verification 用于让 Meta 核验公司是否是合法存在的商业实体。广告管理类权限、Ads Management Standard Access 或访问非自有业务数据时，经常会要求先完成业务验证。

需要准备：

- 公司法定名称。
- 注册地址。
- 官方电话。
- 官网。
- 营业执照、公司注册证明或等效官方文件。
- 地址或电话证明文件。
- 可接收验证码的邮箱、电话或域名验证方式。

操作步骤：

1. 进入 Business Settings / Security Center。
2. 找到 Business Verification 或 Start verification。
3. 填写公司法定信息。
4. 上传官方文件。
5. 选择并完成联系方式验证。
6. 等待审核结果。

完成标准：

- Business Portfolio 显示业务验证通过。
- 公司信息没有与证明文件冲突。
- 该 Business Portfolio 可以用于绑定 Meta App。

常见被拒原因：

- 公司简称、品牌名和营业执照法定名称不一致。
- 地址格式不一致，尤其是英文翻译、楼层、城市和邮编。
- 电话无法证明属于公司。
- 官网打不开，或官网没有体现公司主体。
- 上传的文件模糊、过期、被裁切或缺少关键信息。

## 阶段 4：创建 Meta App

操作步骤：

1. 在 Meta Developers 进入 My Apps。
2. 点击 Create App。
3. 按后台最新入口选择适合 Marketing API、Business、Facebook Login 或类似业务工具的用例。Meta 后台名称会调整，以实际可见选项为准。
4. 填写 App 名称和联系邮箱。
5. 选择或绑定公司的 Business Portfolio。
6. 创建后进入 App Dashboard。

基础设置需要填写：

| 设置项 | 建议填写 |
| --- | --- |
| App Domains | Worker 域名或正式业务域名，不带协议。 |
| Privacy Policy URL | `https://你的-worker域名/privacy.html` |
| User Data Deletion | `https://你的-worker域名/data-deletion.html` 或数据删除回调。 |
| Category | 与广告管理或商务工具接近的分类。 |
| App Icon | 正式产品图标。 |
| Contact Email | 可长期接收审核邮件的邮箱。 |
| Business Use | 如后台要求，选择代表公司业务使用。 |
| Data Protection Officer | 如后台要求，填写数据保护联系人。 |

完成标准：

- App Dashboard 中 App ID 可见。
- App Secret 已生成并仅保存在受控的本机配置中，不上传到 Worker。
- App 基础信息完整，没有红色必填项。
- App 关联到正确的 Business Portfolio。

安全要求：

- `META_APP_SECRET` 不要写入前端代码、公开文档或日志，也不要上传到 Worker。
- App Secret 仅由 Electron 主进程从本机环境变量或本地配置读取；不要在 Renderer 界面或 IPC 日志中暴露。
- 如果怀疑泄露，立即在 Meta 后台重置 Secret，并更新本机配置。

## 阶段 5：配置 Facebook Login 和 OAuth

本项目使用 Cloudflare Worker 作为 OAuth 中转服务：

1. 桌面软件打开 `/facebook/oauth/start`。
2. Worker 跳转到 Facebook 授权页。
3. Facebook 回调 `/facebook/oauth/callback`。
4. Worker 只把一次性 authorization code 转回桌面软件的本机回调地址。
5. 桌面软件在本机使用 App Secret 换取长期 User Access Token、校验权限并读取用户信息。

Meta 后台配置：

| 配置项 | 填写值 |
| --- | --- |
| Valid OAuth Redirect URIs | `https://你的-worker域名/facebook/oauth/callback` |
| App Domains | `你的-worker域名` |
| Privacy Policy URL | `https://你的-worker域名/privacy.html` |
| User Data Deletion URL | `https://你的-worker域名/data-deletion.html` |

Worker 环境变量：

| 变量 | 说明 |
| --- | --- |
| `META_APP_ID` | Meta App ID。 |

Worker 不需要也不应配置 `META_APP_SECRET`，并且不接收 Access Token。

完成标准：

- 打开 `https://你的-worker域名/privacy.html` 可以看到隐私政策。
- 打开 `https://你的-worker域名/data-deletion.html` 可以看到删除说明。
- 从桌面软件生成的完整授权链接可以进入 Facebook 授权流程；裸打开 `/facebook/oauth/start` 因缺少 `scope` 等参数而失败属于正常行为。
- 授权成功后软件能读取到授权用户、权限范围和 Token 到期时间。

## 阶段 6：确认需要申请的权限和功能

权限不是越多越好。每个权限都必须对应真实功能、真实 API 调用、文字说明和录屏演示。

### 本项目核心权限

| 权限或功能 | 是否建议申请 | 用途说明 |
| --- | --- | --- |
| `public_profile` | 必需，通常为基础登录权限 | 显示授权用户 ID、姓名和授权状态。 |
| `ads_read` | 必需 | 读取广告账户、广告系列、广告组、广告、素材和报表数据。 |
| `ads_management` | 必需 | 根据用户主动配置创建、复制、更新广告系列、广告组、广告和广告素材。 |
| Ads Management Standard Access | 必需或强烈建议 | 让应用正式访问 Marketing API，支持更多广告账户和更低速率限制；通常需要 App Review 和 Business Verification。 |

### 按功能选择的补充权限

| 权限或功能 | 适用场景 |
| --- | --- |
| `read_insights` | 如果要独立读取洞察和报表，且后台要求单独说明。 |
| `pages_show_list` | 需要列出用户可管理的主页，用于确认广告关联主页。 |
| `pages_read_engagement` | 需要读取主页内容、帖子、互动或原广告帖信息。 |
| `pages_manage_ads` | 需要代表主页处理广告相关能力。 |
| `pages_manage_posts` | 需要创建或管理主页帖子、Dark Post 或新素材帖子。 |
| `business_management` | 需要读取或管理 Business Manager 资产、人员、资产授权关系。 |

建议第一轮只提交当前产品实际可演示的权限：`ads_read`、`ads_management`、Ads Management Standard Access，以及确实会在复制广告时用到的主页权限。暂未开发完成的权限不要提前申请。

## 阶段 7：开发模式内部测试

App 在 Development 模式下通常只允许管理员、开发者、测试者等角色用户使用。正式给外部客户使用前，必须通过对应权限审核并切换到 Live 模式。

开发模式内部测试有明确边界。2026-07-22 的当前代码和真实账户验证表明：角色用户可以完成授权、GET 读取、图片上传以及 Campaign/Ad Set 创建，但新 Creative 在 `POST /act_{id}/adcreatives` 被 `code=100/subcode=1885183` 拒绝。不能因为前几层写入成功，就把 Development Mode 记录为完整端到端测试通过。

操作步骤：

1. 在 App Roles 中添加管理员、开发者、测试者。
2. 使用角色用户登录软件并授权。
3. 确认 `/me/permissions` 中包含需要的权限。
4. 用测试广告账户执行以下流程：
   - 读取广告账户列表。
   - 读取 Campaign、Ad Set、Ad、Ad Creative。
   - 读取或确认主页、素材、帖子等关联对象。
   - 优先验证识别、配置回填和只读流程。
   - 只有审核材料确实需要时，才执行一个 `PAUSED` 的最小写入任务，并在 Ads Manager 检查已创建对象。
   - 查询执行结果和日志。
5. 保存成功调用记录、关键截图和错误日志。

如果出现 `1885183`：

- 不要重复执行同一任务；当前代码会先迁移图片并创建 Campaign、Ad Set，之后才创建 Creative。
- 在 Ads Manager 检查本轮半成品，按业务决定保留、暂停或手动删除；软件不会自动清理。
- 不修改预算、竞价策略、Page、Pixel 或执行模式来绕过错误。
- App 正在审核且无法 Live 时，记录为外部阻塞，继续本地测试，等待审核完成后再做真实端到端复测。

提交 App Review 前的技术要求：

- 每个申请审核的权限都要在提交前 30 天内有至少一次成功 API 调用。
- 录屏中要展示每个权限对应的真实功能。
- 测试广告账户不能依赖本地环境或不可访问的内网服务。
- 如果审核人员需要安装桌面软件，要准备可下载的安装包、运行说明和测试数据。

## 阶段 8：准备 App Review 材料

### 权限说明表

建议按下面格式准备，每个权限一行：

| 权限或功能 | 产品功能 | 为什么需要 | 用户如何触发 | 录屏位置 |
| --- | --- | --- | --- | --- |
| `ads_read` | 读取源广告账户和广告结构 | 用户需要选择要复制的广告系列、广告组、广告和素材 | 登录后选择广告账户并加载广告列表 | 00:40-01:30 |
| `ads_management` | 复制广告到目标账户 | 用户确认复制配置后，软件在目标广告账户创建广告对象 | 点击复制并查看创建结果 | 01:30-03:00 |
| Ads Management Standard Access | 正式访问 Marketing API | 外部客户授权后需要读取和管理其有权限的广告账户 | 与 `ads_read`、`ads_management` 同流程 | 00:40-03:00 |
| `pages_show_list` | 选择广告关联主页 | 复制广告时需要确认用户有权限的主页身份 | 进入主页选择或素材检查步骤 | 视实际录屏填写 |

### 操作录屏要求

录屏必须展示如何使用应用测试提交中的每个权限和功能。建议录制完整端到端流程：

1. 从桌面软件启动，展示产品名称和版本。
2. 点击 Facebook 授权。
3. 跳转到 Facebook Login，展示用户主动授权权限。
4. 回到软件后展示授权状态、用户信息和权限范围。
5. 加载广告账户列表。
6. 选择源广告账户，读取 Campaign、Ad Set、Ad、Creative。
7. 选择目标广告账户。
8. 执行一次小规模广告复制或创建测试对象。
9. 展示复制结果、对象 ID、日志或 Meta Ads Manager 中的结果。
10. 如申请主页权限，展示主页列表、主页帖子或素材关联读取过程。
11. 展示用户可断开授权或删除本地数据的入口。

录屏注意事项：

- 画面要清晰，审核人员能看清菜单、按钮、权限名、广告账户和结果。
- 不要暴露完整 Access Token、App Secret、客户隐私数据或真实投放敏感数据。
- 每个申请权限都要能在录屏里找到对应功能。
- 如果软件需要代理、安装包、测试账号或特殊配置，必须在审核说明里写清楚。

### 审核文字说明

可使用下面的基础描述，再按实际产品名称调整：

> 本应用是桌面端 Facebook广告自动化工具。用户使用自己的 Facebook 账号登录并授权后，应用读取用户有权限的广告账户、广告系列、广告组、广告和素材配置，并根据用户主动选择的复制配置，在目标广告账户中创建或更新广告对象。应用不会出售用户数据，也不会在未授权情况下访问广告账户。用户可以随时撤销授权并删除本地保存的配置和日志。

### 数据处理问题准备

App Review 或 Data Use Checkup 可能要求回答数据处理问题。建议提前统一答案：

| 问题 | 建议准备内容 |
| --- | --- |
| 收集哪些 Meta 数据 | Facebook 用户 ID、授权权限、广告账户、广告对象、广告素材、报表、执行日志。 |
| 数据用途 | 仅用于用户主动授权后的广告读取、复制、创建、更新、日志排查。 |
| 是否出售或共享数据 | 不出售；除 Meta API 调用和用户主动提供支持材料外，不向第三方共享。 |
| 数据保存位置 | 桌面端本机配置和日志；Worker 只中转一次性 authorization code，不接收或保存 Token。 |
| 数据保留时间 | 保留至用户删除本地配置、撤销授权或卸载应用；支持记录按公司内部支持周期保留。 |
| 删除方式 | 软件内断开授权、删除本地文件、Facebook Apps and Websites 移除授权、邮件请求删除。 |
| 安全措施 | HTTPS、App Secret 仅后端保存、本地日志脱敏、管理员双重验证、最小权限访问。 |

## 阶段 9：提交 App Review

操作步骤：

1. 进入 App Dashboard。
2. 进入 App Review / Permissions and Features。
3. 搜索并选择需要申请的权限和功能。
4. 为每个权限填写用途说明、操作步骤和录屏。
5. 完成 Data Handling Questions。
6. 完成 App Settings 检查，包括 App 图标、分类、隐私政策、数据删除 URL、域名和联系邮箱。
7. 完成 App Verification 或 Business Verification 提示项。
8. 确认每个权限在 30 天内有成功 API 调用。
9. 提交审核。

提交前检查：

- App 不是空壳，审核人员能按说明完成操作。
- 录屏和文字说明完全一致。
- 申请权限与产品功能一一对应。
- 测试账号、测试广告账户、安装包、Worker 地址都可用。
- 隐私政策和删除说明可直接访问。
- 不要在说明里使用过度笼统的表述，例如“需要管理广告”，要说明具体读取和创建哪些对象。

审核中处理：

- 审核通常会针对单个权限给出通过或拒绝结果。
- 被拒后先阅读拒绝原因，不要直接重复提交相同材料。
- 若原因是无法验证功能，补充更清晰录屏、测试账号和逐步操作说明。
- 若原因是权限不匹配，移除暂不需要的权限或补充产品中的真实使用入口。
- 若原因是业务验证或访问验证，先完成对应验证再重新提交。

## 阶段 10：Access Verification 判断

Access Verification 与 App Review、Business Verification 不是同一件事。它用于判断企业是否作为 Tech Provider 访问其他企业的业务数据。

本项目面向外部客户，让客户授权后操作其广告账户，可能会被 Meta 判断为需要 Access Verification。是否触发以 Meta 后台提示和接口返回为准。

可能需要准备：

- 公司业务介绍：软件为客户提供广告复制和自动化管理能力。
- 客户授权流程：客户使用自己的 Facebook 账号登录并授权。
- 数据边界：只访问用户有权限并主动选择的广告账户和广告对象。
- 数据保护措施：不出售数据、不跨客户共享数据、Token 安全保存、支持撤销和删除。
- 产品截图或录屏：展示外部客户如何授权和使用。
- 客户服务方式：是否为 SaaS、桌面工具、代理商工具或技术服务商。

完成标准：

- Meta 后台不再阻塞相关业务数据访问。
- 外部非角色用户可以在 Live 模式下完成授权和 API 调用。

## 阶段 11：上线前验收

审核通过后不要立刻对外发布，先做生产验收。

验收清单：

1. App Review 中所有必需权限和功能显示已批准。
2. `ads_read`、`ads_management`、Ads Management Standard Access 状态正常。
3. Business Verification 已通过。
4. 如被要求，Access Verification 已通过。
5. App 已切换到 Live / 上线状态。
6. Worker 使用生产 App ID 和 Secret。
7. OAuth 回调 URL 与 Meta 后台完全一致。
8. 隐私政策、数据删除说明、服务条款均可访问。
9. 使用非 App 角色的真实外部账号完成授权测试。
10. 外部账号可以读取其广告账户并执行允许的复制操作。
11. 日志不打印完整 Token、App Secret 或敏感客户数据。
12. 软件中的错误提示能区分未授权、缺少权限、Token 过期、广告账户无权限、主页无权限和 API 限流。
13. 只执行 1 条 `PAUSED` API 创建任务，并确认图片迁移、Campaign、Ad Set、Creative 和 Ad 均完成。
14. 确认 Creative 阶段不再返回 `code=100/subcode=1885183`。
15. 在 Ads Manager 核对 Page、Pixel、预算层级/金额、竞价策略、素材和最终 Ad。

## 阶段 12：切换 Live 并正式上线

操作步骤：

1. 在 App Dashboard 确认审核结果。
2. 将 App Mode 从 Development 切换到 Live。
3. 用非管理员、非开发者、非测试者账号授权。
4. 验证授权页展示的应用名称、权限和隐私政策链接正确。
5. 完成一次真实但低风险的广告读取和复制测试。
6. 观察 Worker 日志、桌面端日志和 Meta API 错误。
7. 发布正式使用说明给客户。

上线后维护：

- 每年按 Meta 要求完成 Data Use Checkup 或权限复核。
- 新增权限或新增数据用途前，先更新隐私政策和录屏，再提交审核。
- 定期检查 App Secret、Webhook、Worker 环境变量和 OAuth 回调。
- 监控 API 错误、限流、权限撤销和 Token 过期。
- 用户请求删除数据时，按数据删除说明处理并保留处理记录。

## 时间预估

| 阶段 | 顺利情况 | 备注 |
| --- | --- | --- |
| 公司资料、隐私政策、删除说明准备 | 1-2 天 | 取决于资料是否齐全。 |
| Meta 开发者注册和 App 创建 | 0.5 天 | 账号安全验证可能耗时。 |
| Worker 配置和内部测试 | 0.5-1 天 | 需要完成真实 API 调用。 |
| Business Verification | 1-7 个工作日 | 资料不一致可能延长到 2-4 周。 |
| App Review | 3-10 个工作日 | 被拒后每轮通常再增加数天。 |
| Access Verification | 不固定 | 只有触发时需要，时间取决于 Meta 审核。 |
| 整体上线 | 1-4 周 | 多次被拒或资料不一致可能更久。 |

## 最容易被拒的点

- 申请了产品中没有真实入口的权限。
- 录屏没有展示每个权限的实际使用。
- 审核说明只写“管理广告”，没有说明具体对象和用户操作。
- 隐私政策、数据删除说明无法访问或内容过于笼统。
- 公司名称、地址、电话与证明文件不一致。
- 没有在提交前 30 天内用每个申请权限完成成功 API 调用。
- 测试账号无法登录，安装包打不开，或审核人员无法复现流程。
- App 仍处于开发模式，却期望外部客户使用。
- Worker 域名、App Domains、OAuth 回调 URL 不一致。
- 日志或录屏暴露 Token、App Secret 或客户敏感数据。

## 最终资料包清单

### 给 Meta 后台填写或上传

- 公司法定名称、注册地址、电话、官网、邮箱。
- 营业执照或注册证明。
- 地址或电话证明文件。
- App 名称、App 图标、分类、联系邮箱。
- App Domains。
- 隐私政策 URL。
- 用户数据删除说明 URL。
- OAuth 回调 URL。
- Business Portfolio 绑定信息。
- 权限和功能申请说明。
- 数据处理问题答案。
- 操作录屏。
- 测试账号、安装包和测试步骤。

### 给内部留档

- Meta App ID。
- App Secret 保存位置和轮换记录，不要明文写入共享文档。
- Business Portfolio ID。
- Worker 域名和环境变量配置记录。
- 已申请权限列表和审核状态截图。
- 录屏源文件。
- 隐私政策和数据删除说明版本。
- 被拒原因和每轮修改记录。
- 上线验收记录。

## 官方参考

- Meta Developer 注册：https://developers.facebook.com/docs/development/register/
- 创建应用：https://developers.facebook.com/docs/development/create-an-app/
- App Dashboard 基础设置：https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings/
- Facebook Login 用例：https://developers.facebook.com/docs/development/create-an-app/facebook-login-use-case/
- 应用模式：https://developers.facebook.com/docs/development/build-and-test/app-modes/
- 权限和访问级别：https://developers.facebook.com/docs/graph-api/overview/access-levels/
- Permissions Reference：https://developers.facebook.com/docs/permissions/
- Ads Management Standard Access：https://developers.facebook.com/docs/features-reference/ads-management-standard-access/
- App Review 发布说明：https://developers.facebook.com/docs/development/release/
- App Review 提交指南：https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/app-review/submission-guide/
- App Review 屏幕录制：https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings/
- Business Verification：https://developers.facebook.com/docs/development/release/business-verification/
- Access Verification：https://developers.facebook.com/docs/development/release/access-verification/
- Data Deletion Callback：https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback/
- Data Use Checkup：https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/data-use-checkup/

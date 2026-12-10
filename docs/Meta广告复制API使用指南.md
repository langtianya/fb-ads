# Meta API 复制与直接创建指南

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

[文档目录](README.md)。本文描述仓库实现，默认 API 版本以配置为准，不作为 Meta 平台通用能力保证。

## 公共请求边界

所有广告操作进入专用 Meta API Client 和共享网关。资产概览与执行互斥；请求按业务顺序串行执行，共享应用级限流。GET 网络错误最多 3 次尝试，失败后固定等待 5 秒；POST 不因网络错误重试。明确限流响应走独立等待策略。

执行前检查账户、源对象和创建参数。请求量受分页、源结构、预检和回读影响，不能固定为每条 5 次或 6 次。

## 复制

入口为 `metaApi/copy` 与 `metaApiExecutor.ts`。Campaign / Ad Set 复制按源层级读取必要结构，复制或创建对象，再更新预算、名称、排期等配置并补齐广告。原帖与非原帖分别处理 Creative；非原帖会预检源内容和 Page 访问能力。

不要把复制参数和直接创建参数混用。复制仍需要源对象，直接创建不读取源广告。批量任务逐条执行，不使用 Batch API 并发提交。

## 直接创建

配置 `CreateAdApiConfig` 只包含目标账户、Page、Pixel、格式和素材 ID/type。主进程入口为 `CreateAdApiService.execute`，核心实现位于 `src/main/services/metaApi/createAd/api`。

```text
表单校验 → 目标账户/Page/Pixel/素材预检
→ Campaign → Ad Set → Creative → Ad
```

Flexible 的 Creative 和素材组随 Ad 一起提交。资产查询按账户基础信息、Page、Pixel、图片/视频库顺序执行。执行前重新校验账户状态、币种、时区、Page ADVERTISE 能力、Pixel 归属及素材可用性。

| 项目 | 当前实现 |
|---|---|
| 格式 | 单图片/视频；2–10 个素材轮播；最多 10 个素材的一个 Flexible 组 |
| 素材 | 账户素材库或本地上传；图片 POST adimages，视频 POST advideos；视频要求处理完成并有封面 |
| 预算 | 每日 Campaign 或 Ad Set 预算；LOWEST_COST_WITHOUT_CAP |
| 网站转化 | Pixel + PURCHASE，OFFSITE_CONVERSIONS，WEBSITE |
| 站内互动 | 目标 Page；主页访问 PROFILE_AND_PAGE_ENGAGEMENT / FACEBOOK_PAGE、VISIT_PROFILE（手工广告回读已确认，新建待验证）；主页获赞 PAGE_LIKES / ON_PAGE、LIKE_PAGE |
| 计费 | IMPRESSIONS |
| 定位 | 当前表单的国家、年龄、性别、有效细分定位 ID |
| 版位 | 自动模式省略位置限制；手动模式仅提交所选受支持位置 |
| 链接与文案 | 使用当前表单；轮播卡片、CTA 与 Flexible 链接一致 |
| 排期 | 目标账户时区 → UTC；拒绝夏令时不存在或重复的本地时间 |

共享校验位于 `src/shared/directCreateAd.ts`。不保留源识别字段和旧配置迁移。所有必填项和素材校验失败都应在创建 POST 前中止。

## 增强、失败与人工复核

增强配置只覆盖实现中明确支持的字段；具体约束见 [设计规范](DESIGN.md)。创建后串行 GET 回读，回读失败只警告，保留创建成功，不重建对象。字段回传不代表 Ads Manager 中所有开关均开启。

服务错误信息会包含已知对象 ID；普通执行器的失败结果 newObjectId 可能为空，应结合日志核对，不应只依赖结果单元格。不自动删除已创建对象。网络中断后先人工核对，避免重复提交。历史 Meta 错误按 [.memory 索引](../.memory/README.md) 检索，再用当前日志与实现核验。

## 多账户与当前限制

- Facebook 主页访问创建已出现同账户手工创建成功、API 返回资格错误 `100/2016153` 的现场案例，尚未解决。完整对照、排查经过与后续处理仅维护在 [问题总结](../.memory/meta-api-errors/META-100-2016153.md)。

- taskPlanner 为每个已选账户生成任务；createAdAccounts 保存账户资产、币种和时区，其他表单参数共享。
- 上传串行处理各账户，部分失败停止后续上传并保留成功结果。创建不跨账户复用图片 hash 或猜测素材映射。
- 当前桌面执行入口强制 live；底层模拟分支不构成界面可用功能。
- ExcelBatchService 提供独立预览、日志和回写接口，但当前导入面板仅连接导入及账户选择，未连接该服务的执行/回写闭环。
- 图片上传和创建预检复用本软件尺寸规则：单图/Flexible 至少 600×600、比例 9:16 至 1.91:1（边界允许像素取整）；轮播至少 1080×1080 且为方图；手动激励视频版位拒绝图片。上传不再强制 4:5，创建前重新读取尺寸，缺失时停止。完整 Meta 官方版位规格矩阵尚未核实，本地通过不保证投放成功。
- 视频上传返回 processing，不轮询处理完成；预检不通过时需等待并重新查询。
- 直接创建不执行自动规则；普通执行链路的部分结果结构仍需与错误日志交叉核对。

源码：src/main/domain/taskPlanner.ts、src/main/ipc.ts、src/main/services/metaApiExecutor.ts、src/main/services/excelBatch/service.ts。

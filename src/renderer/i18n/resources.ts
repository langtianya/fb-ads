export const zhCN = {
  app: { name: 'Facebook广告自动化', status: '状态', language: '界面语言' },
  workspace: {
    preview: '预览', logs: '日志', results: '结果', api: 'API', businesses: '商务资产', pages: '公共主页', accounts: '广告账户', rules: '自动规则',
    check: '检查', start: '开始', stop: '停止', stopping: '停止中...', export: '导出',
    queryAccountsFirst: '请先查询广告账户', rulesPending: '自动规则列表待接入'
  },
  common: {
    yes: '是', no: '否', save: '保存', query: '查询', querying: '正在查询', queried: '已查询', add: '添加', remove: '移除', all: '全部', none: '无',
    success: '成功', failed: '失败', warning: '提醒', skipped: '跳过', apply: '应用', selected: '已选',
    status: '状态', loading: '加载中...', unknown: '未知', notQueried: '未查询', items: '{{count}} 项'
  },
  cockpit: {
    adAccounts: '广告账户', operationMode: '操作模式', mode: '模式', copyAds: '复制广告',
    createAds: '创建广告', createAd: '创建广告', copyObjects: '复制对象', ruleTemplate: '规则模板'
  },
  permissions: { load: '查询权限', loading: '正在查询权限...' },
  accounts: { title: '广告账户', query: '查询', selectAll: '全选', invertSelection: '反选', selectExcel: 'Excel账户', loadSelectedSummaries: '加载资产概览（{{count}}）', summaryProgress: '加载中 {{current}}/{{total}}', manual: '手动添加账号', add: '添加', selected: '已选广告账户 {{count}} 个', source: '源对象', querySource: '查询源对象', chooseAccount: '选择广告账户后填写源对象', summary: '已查询 {{total}} 个 / 已选 {{selected}} 个', loadSummary: '加载资产概览', loadingSummary: '正在加载…', reloadSummary: '重新加载', summaryPending: '待加载', summaryPendingTitle: '资产概览待加载', summaryPendingHint: '按需加载广告系列、广告组和广告信息', summaryLoading: '加载中', summaryLoaded: '已加载', summaryLoadingHint: '正在依次查询三层资产，请稍候', manualObject: '手动添加复制对象', numericOnly: '只支持纯数字源对象 ID', queriedObjects: '已查询 {{count}} 个，可按名称和 ID 区分', noObjects: '未查询源对象', chooseObject: '请选择源对象', queryObjectsFirst: '先查询源对象', savedObject: '已保存源对象', unnamedObject: '未命名源对象', manualObjectName: '手动输入源对象', manualCurrent: '当前手动源对象：{{id}}' },
  businesses: {
    title: '商务资产', load: '查询商务资产', loading: '正在查询商务资产...', reauthorizeRequired: '当前授权缺少 business_management，请重新授权后再查询。',
    summary: '{{businesses}} 个 Business / {{accounts}} 个广告账户', facebookUser: '当前 Facebook 用户', facebookUserId: '用户 ID', authorizationStatus: '授权状态',
    notLoaded: '尚未查询商务资产。请在左侧授权区域点击“查询商务资产”。', empty: '当前授权用户没有可访问的 Business 商务资产。',
    businessId: 'BM ID', verificationStatus: '验证状态', noAccounts: '此 Business 下未查询到 Owned 或 Client 广告账户。', accountId: '广告账户 ID', accountStatus: '账号状态',
    relationship: { owned: 'Owned / 自有', client: 'Client / 客户' },
    error: { permission: '缺少 business_management 权限，请重新授权后再试。', token: 'Access Token 已过期、无效或尚未授权，请重新登录。', pagination: '商务资产分页查询失败，结果不完整，请检查网络后重试。', other: '商务资产查询失败，请按下方错误信息处理。' },
    accountStatuses: { active: 'Active / 正常', disabled: 'Disabled / 停用', unsettled: 'Unsettled / 未结清', pendingRiskReview: 'Pending Risk Review / 风险审核中', pendingSettlement: 'Pending Settlement / 结算中', gracePeriod: 'In Grace Period / 宽限期', pendingClosure: 'Pending Closure / 待关闭', closed: 'Closed / 已关闭' }
  },
  pages: {
    title: '公共主页', load: '查询公共主页', loading: '正在查询公共主页...', summary: '{{count}} 个 Page',
    facebookUser: '当前 Facebook 用户', facebookUserId: '用户 ID', authorizationStatus: '授权状态', selectedPage: '已选 Page',
    notLoaded: '尚未查询公共主页。请在左侧授权区域点击“查询公共主页”。', empty: '当前授权用户没有可访问的 Facebook Page。',
    pageId: 'Page ID', managementTasks: '管理任务', noTasks: '未返回管理任务', accessStatus: '访问状态', accessible: '当前用户可访问', select: '选择', selected: '已选择',
    loadDetails: '查询主页资料', detailsLoading: '正在查询...', detailsTitle: '主页资料', readOnly: '只读', category: '类别', facebookLink: 'Facebook 链接', notProvided: '未提供', noPicture: '未提供头像', pictureAlt: '{{name}} 的主页头像',
    error: { network: '无法连接 Meta API', permission: '缺少 pages_show_list 权限，请重新授权后再试。', token: 'Access Token 已过期、无效或尚未授权，请重新登录。', pagination: '公共主页分页查询失败，结果不完整，请检查网络后重试。', other: '公共主页查询失败，请按下方错误信息处理。' },
    detailsError: { network: '无法连接 Meta API', permission: '缺少 pages_read_engagement 或 pages_show_list 权限，请重新授权后再试。', token: 'Access Token 已过期、无效或尚未授权，请重新登录。', pagination: 'Page Access Token 分页查询失败，结果不完整，请检查网络后重试。', unavailable: '当前用户无法访问该 Page，或 Meta 未返回 Page Access Token。', other: '主页资料查询失败，请按下方错误信息处理。' }
  },
  copy: { type: '复制类型', standard: '标准复制', crossAccount: '跨账户复制', sourceAccount: '源广告账户', sourceObject: '源对象 ID', targetAccount: '目标广告账户', targetPage: 'Facebook公共主页', targetPixel: '目标 Pixel ID', creativeKind: '创意类型', imageCarouselAuto: '图片轮播（自动识别）', level: '层级', campaign: '广告系列', adset: '广告组', initialStatus: '初始状态', original: '原始', paused: '暂停', active: '启用', count: '复制数量', method: '复制方式', originalPost: '原帖', newPost: '非原帖', direct: '直接复制', enhancements: '增强选项', campaignName: '广告系列名称', adsetName: '广告组名称', adName: '广告名称' },
  settings: { executionChannel: '执行模式', metaApiChannelNote: '通过 Meta Marketing API 查询资产并执行任务。', profile: '配置档案', chooseProfile: '选择历史配置', apiVersion: 'API 版本', pixelDataset: 'Pixel / 数据集', budgetSchedule: '预算与排期', budget: '预算', adsetBudget: '广告组预算', campaignBudget: '广告系列预算', amount: '金额', startTime: '开始时间', timezone: '时区', proxy: '网络代理', proxyType: '代理类型', noProxy: '无代理', testing: '检测中', test: '检测', host: '代理主机', port: '代理端口', username: '代理账号', password: '代理密码', apiHost: 'API 地址', apiPort: 'API 端口', profileId: '账号 ID' },
  preview: {
    empty: '尚未生成预览', configError: '配置错误', account: '广告账户', source: '源对象',
    type: '类型', budget: '预算', startTime: '开始时间', rule: '规则', status: '状态', createAd: '创建广告', salesAd: '销量广告', engagementAd: '互动广告', genericError: '配置存在问题，请在日志中查看详细信息。', genericCheckDetail: '详细信息请查看日志。', notChecked: '尚未检查连接', available: '连接可用', needsAttention: '连接需要处理', passed: '通过', warning: '提醒', failed: '失败', skipped: '跳过'
  },
  results: {
    empty: '尚无执行结果', account: '广告账户', source: '源对象', newObjectId: '新对象 ID',
    status: '状态', completed: '已完成', failedStep: '失败阶段', manual: '人工处理',
    reason: '错误原因', action: '建议操作', finishedAt: '完成时间'
  },
  apiDebug: { count: '{{count}} 条请求', empty: '尚未捕获 Meta Graph API 请求', clear: '清空', copy: '复制脱敏 JSON', request: 'Request', responseHeaders: 'Response Headers', response: 'Response', networkError: '网络错误', attempt: '第 {{count}} 次请求', copied: '已复制脱敏 JSON', method: '请求方法', url: 'Graph API URL', urlPlaceholder: '/me/permissions?fields=...', send: '发送', sending: '发送中...', urlRequired: '请输入 Meta Graph API URL', externalSource: '调试接口', externalStatus: { disabled: '调试接口未启用', listening: '调试接口已启动，等待连接', 'authentication-not-configured': '调试接口已启动，认证未配置', connected: '调试接口已连接', error: '调试接口启动失败' }, tokenContext: { user: '用户 Token', page: '主页 Token', none: '无 Token' } },
  auth: {
    method: '授权方式', web: '网页登录授权', device: '设备授权', token: 'Access Token',
    useDevice: '使用 设备授权', reconnect: '重新授权', generateLink: '生成授权链接', copyLink: '复制授权链接',
    waiting: '等待浏览器授权回传...', refresh: '刷新授权', disconnect: '退出授权',
    notConnected: '未连接', connected: '已连接', saveToken: '保存 Access Token',
    linkHelp: '授权链接已生成。复制到已登录 Facebook 的浏览器打开，授权完成后浏览器会自动回传到本机，软件会自动保存授权。', user: 'Facebook 用户', unknownUser: '未获取用户名称', status: '授权状态', regenerate: '重新生成链接', appNotConfigured: '软件未配置 Meta App', serverNotConfigured: '请在本地配置文件中填写 facebookOAuthWorkerUrl', insufficient: '权限不足', expired: 'Token 已过期', requiredPermissionsMissing: '当前授权缺少 pages_show_list、pages_read_engagement 或其他必需权限，请重新授权后再查询。'
  },
  createAd: {
      directFormat: '素材格式',
      directFormats: { single: '单图片', carousel: '轮播', flexible: 'Flexible 灵活广告' },
      directChooseMaterial: '请选择目标素材', accountMaterial: '广告账户素材',
      uploadMaterial: '上传', uploadingMaterial: '处理中...', uploadFailed: '素材上传失败',
      imageMatched: '已匹配图片，使用已有图片（未上传）', imageUploaded: '未匹配到图片，已上传新图片', videoUploaded: '已上传视频',
      directManualPlacements: '手动版位',
 sourceUrl: '源广告链接', inspect: '识别', inspecting: '识别中', objective: '广告类型', sales: '销量', engagement: '互动', conversionLocation: '转化发生位置', performanceGoal: '成效目标', pageVisits: 'Facebook 公共主页访问量最大化', pageLikes: '公共主页获赞数最大化', website: '网站', instagramFacebook: 'Instagram 或 Facebook', dataset: '数据集', conversionEvent: '转化事件', purchase: '购物', suggestedAudience: '建议受众', age: '年龄', gender: '性别', region: '地区', detailedTargeting: '细分定位', websiteUrl: '网址', creative: '素材', unrecognized: '未识别', video: '视频', image: '图片', primaryText: '正文', headline: '广告标题', description: '描述', callToAction: '行动号召', visitFacebookPage: '访问 Facebook 公共主页', unnamedImage: '未命名图片', unnamedVideo: '未命名视频', campaignName: '广告系列名称', adsetName: '广告组名称', adName: '广告名称', all: '不限', men: '男性', women: '女性', none: '无', placements: '版位控制选项', automaticPlacements: 'Advantage+ 自动版位', placementStatusSummary: '自动版位状态汇总', placementGroups: { feed: '动态信息流', story: '快拍、动态（WhatsApp）、Reels', stream: 'Reels 插播广告', search: '搜索结果', external: '应用和网站' }, placementStates: { included: '包含', limited: '允许但花费受限', excluded: '排除' }, includedOfTotal: '已包含 {{included}}/{{total}}', automaticPlacementGroupInfo: '本组包含 {{included}}/{{total}} 个版位；状态只读，不会转换为手动版位', currentEffectivePlacements: '当前有效版位 {{count}} 项', effectivePlacements: '{{count}} 项有效', effectivePlacementInfo: '由 Meta 根据源广告组当前条件计算，本组有 {{count}} 项有效版位；不会转换为手动版位', effectiveState: '当前有效', includedPlacements: '包含的版位', limitedPlacements: '允许但花费受限的版位', excludedPlacements: '排除的版位', provenance: { api: 'API 返回', 'platform-inferred': '平台推导', 'catalog-inferred': '目录推导' }, manualPlacementsUnresolved: '手动版位（未返回具体版位）', selectedPlacements: '已选择 {{count}} 项', placementInfo: '识别自源广告，创建时将按底层标识同步；本组已选择 {{selected}}/{{total}} 项', noPlacementInfo: '识别自源广告，本组没有识别到具体版位', selectedState: '已选择', unselectedState: '未选择' },
  metrics: { previewTasks: '预览任务', batches: '预计批次', success: '成功', failed: '失败', skipped: '跳过', partial: '已创建待处理', manual: '人工处理' },
  copyResults: { apply: '一键带入复制', empty: '暂无创建结果可带入', one: '可带入：{{id}}', many: '可带入：{{count}} 个账户的新广告系列' },
  proxyLatency: { testing: '检测中...', idle: '未检测', failed: '检测失败', report: '平均延迟：{{average}}ms，最大延迟：{{max}}ms，最小延迟：{{min}}ms' },
  rules: { saved: '已保存规则', new: '新建规则', conditionsJson: '规则条件 JSON', actionJson: '规则动作 JSON', name: '规则名称', appliesTo: '规则应用对象', action: '操作', applyHint: '你的规则将应用于规则运行时选择的投放对象。', conditions: '条件', removeCondition: '删除条件 {{index}}', metric: '指标', comparison: '比较', value: '值', add: '添加', apply: '应用', clear: '清空条件输入', timeRange: '时间范围', schedule: '排期', notification: '通知', facebookNotification: 'Facebook通知', notificationHint: '你会在规则条件被满足时收到通知。', recipients: '通知接收者', title: '创建自定义规则', description: '创建规则，自动更新广告系列、广告组或广告的设置。', publicationTitle: 'Facebook 自动规则', saveRule: '保存规则', currentUser: '当前授权用户', basic: '基础模式', advanced: '高级模式', localOnly: '仅保存模板', localOnlyDescription: '不添加到 Facebook', disabled: '添加后停用', disabledDescription: '创建但不检查', enabled: '添加后启用', enabledDescription: '按排期检查', allCampaigns: '投放中的全部广告系列', allAdsets: '投放中的全部广告组', allAds: '投放中的全部广告', pauseCampaign: '关闭广告系列', activateCampaign: '开启广告系列', pauseAdset: '关闭广告组', activateAdset: '开启广告组', pauseAd: '关闭广告', activateAd: '开启广告', notifyOnly: '只发送通知', longTerm: '长期', longTermDescription: '通常每30-60分钟运行一次。', daily: '每天', dailyDescription: '每天北京时间00:00-01:00运行。', greaterThan: '大于', lessThan: '小于', spent: '已花费', totalSpent: '总花费', impressions: '总展示量', cpm: '千次展示费用', linkClickCost: '单次链接点击费用', ctr: '点击率' },
  status: {
    waiting: '等待配置', working: '处理中...', completed: '操作已完成', actionRequired: '请检查配置和日志中的详细信息。', genericFailure: '操作失败，请在日志中查看详细信息。', executionSummary: '执行完成：成功 {{success}}，失败 {{failed}}，跳过 {{skipped}}', executionSummaryWithPartial: '执行完成：成功 {{success}}，失败 {{failed}}，跳过 {{skipped}}，已创建待处理 {{partialSuccess}}'
  }
} as const;

export const enUS = {
  app: { name: 'Facebook Ads Automation', status: 'Status', language: 'Interface language' },
  workspace: {
    preview: 'Preview', logs: 'Logs', results: 'Results', api: 'API', businesses: 'Businesses', pages: 'Pages', accounts: 'Ad Accounts', rules: 'Automated Rules',
    check: 'Check', start: 'Start', stop: 'Stop', stopping: 'Stopping...', export: 'Export',
    queryAccountsFirst: 'Query ad accounts first', rulesPending: 'Automated rules list is not available yet'
  },
  common: {
    yes: 'Yes', no: 'No', save: 'Save', query: 'Query', querying: 'Querying', queried: 'Queried', add: 'Add', remove: 'Remove', all: 'All', none: 'None',
    success: 'Success', failed: 'Failed', warning: 'Warning', skipped: 'Skipped', apply: 'Apply', selected: 'Selected',
    status: 'Status', loading: 'Loading...', unknown: 'Unknown', notQueried: 'Not queried', items: '{{count}} item(s)'
  },
  cockpit: {
    adAccounts: 'Ad Accounts', operationMode: 'Operation Mode', mode: 'Mode', copyAds: 'Copy Ads',
    createAds: 'Create Ads', createAd: 'Create Ad', copyObjects: 'Copy Objects', ruleTemplate: 'Rule Template'
  },
  permissions: { load: 'Load Permissions', loading: 'Loading Permissions...' },
  accounts: { title: 'Ad Accounts', query: 'Query', selectAll: 'Select All', invertSelection: 'Invert', selectExcel: 'Excel accounts', loadSelectedSummaries: 'Load summaries ({{count}})', summaryProgress: 'Loading {{current}}/{{total}}', manual: 'Add account manually', add: 'Add', selected: '{{count}} ad account(s) selected', source: 'Source Object', querySource: 'Query Source Objects', chooseAccount: 'Select an ad account before choosing a source object', summary: '{{total}} queried / {{selected}} selected', loadSummary: 'Load asset summary', loadingSummary: 'Loading…', reloadSummary: 'Reload', summaryPending: 'Pending', summaryPendingTitle: 'Asset summary pending', summaryPendingHint: 'Load campaigns, ad sets, and ads only when needed', summaryLoading: 'Loading', summaryLoaded: 'Loaded', summaryLoadingHint: 'Querying the three asset levels in order', manualObject: 'Add copy object manually', numericOnly: 'Only numeric source object IDs are supported', queriedObjects: '{{count}} object(s) found; distinguish by name and ID', noObjects: 'Source objects not queried', chooseObject: 'Select a source object', queryObjectsFirst: 'Query source objects first', savedObject: 'Saved source object', unnamedObject: 'Unnamed source object', manualObjectName: 'Manually entered source object', manualCurrent: 'Current manual source object: {{id}}' },
  businesses: {
    title: 'Businesses', load: 'Load Businesses', loading: 'Loading Businesses...', reauthorizeRequired: 'business_management is missing. Reconnect before loading Businesses.',
    summary: '{{businesses}} Business(es) / {{accounts}} ad account(s)', facebookUser: 'Current Facebook User', facebookUserId: 'User ID', authorizationStatus: 'Authorization Status',
    notLoaded: 'Businesses have not been loaded. Click “Load Businesses” in the authorization area.', empty: 'The authorized user has no accessible Businesses.',
    businessId: 'BM ID', verificationStatus: 'Verification Status', noAccounts: 'No Owned or Client ad accounts were returned for this Business.', accountId: 'Ad Account ID', accountStatus: 'Account Status',
    relationship: { owned: 'Owned', client: 'Client' },
    error: { permission: 'business_management is missing. Reconnect and try again.', token: 'The Access Token is expired, invalid, or missing. Reconnect to Facebook.', pagination: 'Business pagination failed. The result is incomplete; check the network and retry.', other: 'Loading Businesses failed. Use the error details below to resolve it.' },
    accountStatuses: { active: 'Active', disabled: 'Disabled', unsettled: 'Unsettled', pendingRiskReview: 'Pending Risk Review', pendingSettlement: 'Pending Settlement', gracePeriod: 'In Grace Period', pendingClosure: 'Pending Closure', closed: 'Closed' }
  },
  pages: {
    title: 'Pages', load: 'Load Pages', loading: 'Loading Pages...', summary: '{{count}} Page(s)',
    facebookUser: 'Current Facebook User', facebookUserId: 'User ID', authorizationStatus: 'Authorization Status', selectedPage: 'Selected Page',
    notLoaded: 'Pages have not been loaded. Click “Load Pages” in the authorization area.', empty: 'The authorized user has no accessible Facebook Pages.',
    pageId: 'Page ID', managementTasks: 'Management Tasks', noTasks: 'No management tasks returned', accessStatus: 'Access Status', accessible: 'Available to current user', select: 'Select', selected: 'Selected',
    loadDetails: 'Load Page Details', detailsLoading: 'Loading...', detailsTitle: 'Page Details', readOnly: 'Read-only', category: 'Category', facebookLink: 'Facebook Link', notProvided: 'Not provided', noPicture: 'No profile picture provided', pictureAlt: '{{name}} Page profile picture',
    error: { network: 'Unable to connect to the Meta API', permission: 'pages_show_list is missing. Reconnect and try again.', token: 'The Access Token is expired, invalid, or missing. Reconnect to Facebook.', pagination: 'Page pagination failed. The result is incomplete; check the network and retry.', other: 'Loading Pages failed. Use the error details below to resolve it.' },
    detailsError: { network: 'Unable to connect to the Meta API', permission: 'pages_read_engagement or pages_show_list is missing. Reconnect and try again.', token: 'The Access Token is expired, invalid, or missing. Reconnect to Facebook.', pagination: 'Page Access Token pagination failed. The result is incomplete; check the network and retry.', unavailable: 'The current user cannot access this Page, or Meta did not return a Page Access Token.', other: 'Loading Page details failed. Use the error details below to resolve it.' }
  },
  copy: { type: 'Copy Type', standard: 'Standard Copy', crossAccount: 'Cross-account Copy', sourceAccount: 'Source Ad Account', sourceObject: 'Source Object ID', targetAccount: 'Target Ad Account', targetPage: 'Facebook Page', targetPixel: 'Target Pixel ID', creativeKind: 'Creative Type', imageCarouselAuto: 'Image Carousel (auto-detected)', level: 'Level', campaign: 'Campaign', adset: 'Ad Set', initialStatus: 'Initial Status', original: 'Source Status', paused: 'Paused', active: 'Active', count: 'Copy Count', method: 'Copy Method', originalPost: 'Existing Post', newPost: 'New Post', direct: 'Direct Copy', enhancements: 'Creative Enhancements', campaignName: 'Campaign Name', adsetName: 'Ad Set Name', adName: 'Ad Name' },
  settings: { executionChannel: 'Execution Mode', metaApiChannelNote: 'Query assets and execute tasks through the Meta Marketing API.', profile: 'Configuration Profile', chooseProfile: 'Select saved configuration', apiVersion: 'API Version', pixelDataset: 'Pixel / Dataset', budgetSchedule: 'Budget & Schedule', budget: 'Budget Level', adsetBudget: 'Ad Set Budget', campaignBudget: 'Campaign Budget', amount: 'Amount', startTime: 'Start Time', timezone: 'Time Zone', proxy: 'Network Proxy', proxyType: 'Proxy Type', noProxy: 'No Proxy', testing: 'Testing', test: 'Test', host: 'Proxy Host', port: 'Proxy Port', username: 'Proxy Username', password: 'Proxy Password', apiHost: 'API Host', apiPort: 'API Port', profileId: 'Profile ID' },
  preview: {
    empty: 'No preview generated', configError: 'Configuration Errors', account: 'Ad Account', source: 'Source Object',
    type: 'Type', budget: 'Budget', startTime: 'Start Time', rule: 'Rule', status: 'Status', createAd: 'Create Ad', salesAd: 'Sales Ad', engagementAd: 'Engagement Ad', genericError: 'The configuration needs attention. See Logs for details.', genericCheckDetail: 'See Logs for details.', notChecked: 'Connection not checked', available: 'Connection available', needsAttention: 'Connection needs attention', passed: 'Passed', warning: 'Warning', failed: 'Failed', skipped: 'Skipped'
  },
  results: {
    empty: 'No execution results', account: 'Ad Account', source: 'Source Object', newObjectId: 'New Object ID',
    status: 'Status', completed: 'Completed', failedStep: 'Failed Step', manual: 'Manual Review',
    reason: 'Error', action: 'Suggested Action', finishedAt: 'Finished At'
  },
  apiDebug: { count: '{{count}} request(s)', empty: 'No Meta Graph API requests captured', clear: 'Clear', copy: 'Copy redacted JSON', request: 'Request', responseHeaders: 'Response Headers', response: 'Response', networkError: 'Network Error', attempt: 'Attempt {{count}}', copied: 'Redacted JSON copied', method: 'Request method', url: 'Graph API URL', urlPlaceholder: '/me/permissions?fields=...', send: 'Send', sending: 'Sending...', urlRequired: 'Enter a Meta Graph API URL', externalSource: 'Debug Interface', externalStatus: { disabled: 'Debug interface disabled', listening: 'Debug interface listening', 'authentication-not-configured': 'Debug interface authentication not configured', connected: 'Debug interface connected', error: 'Debug interface failed to start' }, tokenContext: { user: 'User Token', page: 'Page Token', none: 'No Token' } },
  auth: {
    method: 'Authorization Method', web: 'Web Authorization', device: 'Device Authorization', token: 'Access Token',
    useDevice: 'Connect with Device Authorization', reconnect: 'Reconnect', generateLink: 'Generate Authorization Link',
    copyLink: 'Copy Authorization Link', waiting: 'Waiting for browser authorization...', refresh: 'Refresh Authorization',
    disconnect: 'Disconnect', notConnected: 'Not connected', connected: 'Connected', saveToken: 'Save Access Token',
    linkHelp: 'The authorization link is ready. Open it in a browser signed in to Facebook. The app will securely receive and save the authorization result.', user: 'Facebook User', unknownUser: 'Name unavailable', status: 'Authorization Status', regenerate: 'Regenerate Link', appNotConfigured: 'Meta App is not configured', serverNotConfigured: 'Set facebookOAuthWorkerUrl in the local configuration file', insufficient: 'Insufficient permissions', expired: 'Token expired', requiredPermissionsMissing: 'pages_show_list, pages_read_engagement, or another required permission is missing. Reconnect before loading assets.'
  },
  createAd: {
      directFormat: 'Creative format',
      directFormats: { single: 'Single image', carousel: 'Carousel', flexible: 'Flexible' },
      directChooseMaterial: 'Select target material', accountMaterial: 'Ad account materials',
      uploadMaterial: 'Upload', uploadingMaterial: 'Processing...', uploadFailed: 'Material upload failed',
      imageMatched: 'Image matched; using existing image (no upload)', imageUploaded: 'No matching image; new image uploaded', videoUploaded: 'Video uploaded',
      directManualPlacements: 'Manual placements',
 sourceUrl: 'Source Ad URL', inspect: 'Inspect', inspecting: 'Inspecting', objective: 'Ad Objective', sales: 'Sales', engagement: 'Engagement', conversionLocation: 'Conversion Location', performanceGoal: 'Performance goal', pageVisits: 'Maximize Facebook Page visits', pageLikes: 'Maximize Page likes', website: 'Website', instagramFacebook: 'Instagram or Facebook', dataset: 'Dataset', conversionEvent: 'Conversion Event', purchase: 'Purchase', suggestedAudience: 'Suggested Audience', age: 'Age', gender: 'Gender', region: 'Region', detailedTargeting: 'Detailed Targeting', websiteUrl: 'Website URL', creative: 'Creative', unrecognized: 'Not recognized', video: 'Video', image: 'Image', primaryText: 'Primary Text', headline: 'Headline', description: 'Description', callToAction: 'Call to Action', visitFacebookPage: 'Visit Facebook Page', unnamedImage: 'Unnamed image', unnamedVideo: 'Unnamed video', campaignName: 'Campaign Name', adsetName: 'Ad Set Name', adName: 'Ad Name', all: 'All', men: 'Men', women: 'Women', none: 'None', placements: 'Placement Controls', automaticPlacements: 'Advantage+ automatic placements', placementStatusSummary: 'Automatic placement status summary', placementGroups: { feed: 'Feeds', story: 'Stories, WhatsApp Status and Reels', stream: 'In-stream ads for Reels', search: 'Search results', external: 'Apps and sites' }, placementStates: { included: 'Included', limited: 'Limited spend allowed', excluded: 'Excluded' }, includedOfTotal: '{{included}}/{{total}} included', automaticPlacementGroupInfo: '{{included}} of {{total}} placements are included in this group; statuses are read-only and will not be converted to manual placements', currentEffectivePlacements: '{{count}} currently effective placements', effectivePlacements: '{{count}} effective', effectivePlacementInfo: 'Calculated by Meta from the source ad set conditions; {{count}} placements are currently effective in this group and will not be converted to manual placements', effectiveState: 'Currently effective', includedPlacements: 'Included placements', limitedPlacements: 'Placements with limited spend allowed', excludedPlacements: 'Excluded placements', provenance: { api: 'API returned', 'platform-inferred': 'Platform inferred', 'catalog-inferred': 'Catalog inferred' }, manualPlacementsUnresolved: 'Manual placements (specific placements unavailable)', selectedPlacements: '{{count}} selected', placementInfo: 'Recognized from the source ad and synchronized by stable identifiers; {{selected}}/{{total}} selected in this group', noPlacementInfo: 'Recognized from the source ad; no specific placements were found in this group', selectedState: 'Selected', unselectedState: 'Not selected' },
  metrics: { previewTasks: 'Preview Tasks', batches: 'Estimated Batches', success: 'Success', failed: 'Failed', skipped: 'Skipped', partial: 'Created, Action Needed', manual: 'Manual Review' },
  copyResults: { apply: 'Use Results for Copying', empty: 'No created results available', one: 'Available: {{id}}', many: 'New campaigns from {{count}} accounts are available' },
  proxyLatency: { testing: 'Testing...', idle: 'Not tested', failed: 'Test failed', report: 'Average: {{average}}ms, Max: {{max}}ms, Min: {{min}}ms' },
  rules: { saved: 'Saved Rules', new: 'New Rule', conditionsJson: 'Rule Conditions JSON', actionJson: 'Rule Action JSON', name: 'Rule Name', appliesTo: 'Apply Rule To', action: 'Action', applyHint: 'Your rule will apply to the delivery objects selected when it runs.', conditions: 'Conditions', removeCondition: 'Remove condition {{index}}', metric: 'Metric', comparison: 'Comparison', value: 'Value', add: 'Add', apply: 'Apply', clear: 'Clear condition input', timeRange: 'Time Range', schedule: 'Schedule', notification: 'Notifications', facebookNotification: 'Facebook Notifications', notificationHint: 'You will be notified when the rule conditions are met.', recipients: 'Notification Recipients', title: 'Create Custom Rule', description: 'Create a rule that automatically updates campaign, ad set, or ad settings.', publicationTitle: 'Facebook Automated Rules', saveRule: 'Save Rule', currentUser: 'Current Authorized User', basic: 'Basic Mode', advanced: 'Advanced Mode', localOnly: 'Save Template Only', localOnlyDescription: 'Do not add to Facebook', disabled: 'Add as Inactive', disabledDescription: 'Create without evaluation', enabled: 'Add as Active', enabledDescription: 'Evaluate on schedule', allCampaigns: 'All Active Campaigns', allAdsets: 'All Active Ad Sets', allAds: 'All Active Ads', pauseCampaign: 'Turn Off Campaign', activateCampaign: 'Turn On Campaign', pauseAdset: 'Turn Off Ad Set', activateAdset: 'Turn On Ad Set', pauseAd: 'Turn Off Ad', activateAd: 'Turn On Ad', notifyOnly: 'Send Notification Only', longTerm: 'Continuous', longTermDescription: 'Usually runs every 30–60 minutes.', daily: 'Daily', dailyDescription: 'Runs daily from 00:00–01:00 Beijing time.', greaterThan: 'Greater Than', lessThan: 'Less Than', spent: 'Amount Spent', totalSpent: 'Total Spent', impressions: 'Impressions', cpm: 'Cost per 1,000 Impressions', linkClickCost: 'Cost per Link Click', ctr: 'Click-Through Rate' },
  status: {
    waiting: 'Waiting for configuration', working: 'Working...', completed: 'Operation completed', actionRequired: 'Review the configuration and Logs for details.', genericFailure: 'Operation failed. See Logs for details.', executionSummary: 'Completed: {{success}} succeeded, {{failed}} failed, {{skipped}} skipped', executionSummaryWithPartial: 'Completed: {{success}} succeeded, {{failed}} failed, {{skipped}} skipped, {{partialSuccess}} created and needs attention'
  }
} as const;

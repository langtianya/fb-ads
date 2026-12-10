export const ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS = [
  { value: '_NULL_', label: '无按钮' },
  { value: 'BOOK_TRAVEL', label: '立即预订' },
  { value: 'BUY_TICKETS', label: '购票' },
  { value: 'CONTACT_US', label: '联系我们' },
  { value: 'DOWNLOAD', label: '下载' },
  { value: 'GET_OFFER_VIEW', label: '领取优惠' },
  { value: 'GET_QUOTE', label: '立即询价' },
  { value: 'GET_SHOWTIMES', label: '查看场次信息' },
  { value: 'SEE_DETAILS', label: '查看详情' },
  { value: 'LEARN_MORE', label: '详细了解' },
  { value: 'VISIT_PROFILE', label: '访问 Facebook 公共主页' },
  { value: 'LIKE_PAGE', label: '赞公共主页' },
  { value: 'LISTEN_NOW', label: '立即收听' },
  { value: 'ORDER_NOW', label: '立即订购' },
  { value: 'PLAY_GAME', label: '玩游戏' },
  { value: 'REQUEST_TIME', label: '预约时间' },
  { value: 'SEE_MENU', label: '查看菜单' },
  { value: 'SHOP_NOW', label: '去逛逛' },
  { value: 'SIGN_UP', label: '立即注册' },
  { value: 'SUBSCRIBE', label: '订阅' },
  { value: 'WATCH_MORE', label: '更多视频' },
  { value: 'DONATE_NOW', label: '立即捐款' },
  { value: 'APPLY_NOW', label: '立即申请' }
] as const;

export type AdsManagerCallToActionValue =
  (typeof ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS)[number]['value'];

const ADS_MANAGER_CALL_TO_ACTION_VALUES = new Set<string>(
  ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS.map((definition) => definition.value)
);

const ADS_MANAGER_CALL_TO_ACTION_LABELS = new Map<string, string>(
  ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS.map((definition) => [
    definition.value,
    definition.label
  ])
);

export function isAdsManagerCallToActionValue(
  value: unknown
): value is AdsManagerCallToActionValue {
  return typeof value === 'string' && ADS_MANAGER_CALL_TO_ACTION_VALUES.has(value);
}

export function formatAdsManagerCallToActionLabel(value: string): string {
  return ADS_MANAGER_CALL_TO_ACTION_LABELS.get(value) ?? value;
}

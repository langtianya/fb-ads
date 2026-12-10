export interface MetaCopyResponse {
  id: string;
}

export interface MetaRuleResponse {
  id: string;
}

export interface MetaUpdateResponse {
  adSetBudgetSkipped: boolean;
  budgetSkipReason: string;
}

export interface MetaLayeredCopyResponse {
  required: boolean;
  adsetsCreated: number;
  adsCreated: number;
  creativesCreated: number;
}

export interface MetaLayeredCopyOptions {
  onProgress?: (message: string) => void;
  preparation?: import('./copy/standard/metaNonOriginalPostCreative.js').MetaCopyPreparation;
}

export interface MetaAdAccountProbe {
  id?: string;
  name?: string;
  account_status?: number;
  currency?: string;
  timezone_name?: string;
}

export interface MetaSourceProbe {
  id?: string;
  name?: string;
  status?: string;
  effective_status?: string;
  configured_status?: string;
  account_id?: string;
  campaign_id?: string;
  daily_budget?: string;
  start_time?: string;
}

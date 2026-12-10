import { AsyncLocalStorage } from 'node:async_hooks';
import type { MetaApiDebugEntry } from '../../shared/types.js';
import { MetaAssetService } from './metaApi/assets/metaAssetService.js';
import { MetaCopyService } from './metaApi/copy/metaCopyService.js';
import { CreateAdApiService } from './metaApi/createAd/api/createAdApiService.js';
import { MetaGraphDebugService } from './metaApi/debug/metaGraphDebugService.js';
import { MetaGraphGateway } from './metaApi/metaGraphGateway.js';
import type { MetaGraphTransportOptions } from './metaApi/metaApiContracts.js';
import { MetaRuleService } from './metaApi/rules/metaRuleService.js';
import {
  MetaApiActivityCoordinator,
  type MetaApiActivity
} from './metaApiActivityCoordinator.js';

export interface MetaApiRuntimeObservers {
  onDebugEntry?: (entry: MetaApiDebugEntry) => void | Promise<void>;
  onUsage?: MetaGraphTransportOptions['onUsage'];
  onRateLimitRetry?: MetaGraphTransportOptions['onRateLimitRetry'];
}

/** One main-process Meta API object graph. Business-operation leases live above HTTP pagination. */
export class MetaApiRuntime {
  readonly activity = new MetaApiActivityCoordinator();
  readonly assets: MetaAssetService;
  readonly copy: MetaCopyService;
  readonly rules: MetaRuleService;
  readonly debug: MetaGraphDebugService;
  readonly createAd: CreateAdApiService;
  private readonly observers = new AsyncLocalStorage<MetaApiRuntimeObservers>();

  constructor(options: MetaGraphTransportOptions = {}) {
    const gateway = new MetaGraphGateway({
      ...options,
      onDebugEntry: (entry) => (this.observers.getStore()?.onDebugEntry ?? options.onDebugEntry)?.(entry),
      onUsage: (entry) => (this.observers.getStore()?.onUsage ?? options.onUsage)?.(entry),
      onRateLimitRetry: (entry) => (this.observers.getStore()?.onRateLimitRetry ?? options.onRateLimitRetry)?.(entry)
    });
    this.assets = new MetaAssetService(gateway);
    this.copy = new MetaCopyService(gateway);
    this.rules = new MetaRuleService(gateway);
    this.debug = new MetaGraphDebugService(gateway);
    this.createAd = new CreateAdApiService(gateway, this.assets);
  }

  run<T>(
    activity: MetaApiActivity,
    observers: MetaApiRuntimeObservers,
    action: () => Promise<T>
  ): Promise<T> {
    return this.activity.run(activity, () => this.observers.run(observers, action));
  }
}

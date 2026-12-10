import { vi } from 'vitest';
import { defaultAutomationConfig } from '../src/shared/defaultConfig.js';
import { createTaskPreview } from '../src/main/domain/taskPlanner.js';
import { CreateAdApiService, type CreateAdApiDependencies } from '../src/main/services/metaApi/createAd/api/createAdApiService.js';
import type { MetaRequest } from '../src/main/services/metaApi/metaApiContracts.js';

export function scenario() {
  const config = defaultAutomationConfig();
  Object.assign(config, {
    operationMode: 'create-ad', accessToken: 'test-token', createRules: false,
    campaignName: 'New campaign', adsetName: 'New ad set', adName: 'New ad',
    startTime: '2099-01-01T00:00', createAdSalesWebsiteUrl: 'https://new.example/landing',
    createAdSalesRegion: ['US'], createAdPerformanceGoal: 'page-visits', createAdCallToAction: 'VISIT_PROFILE'
  });
  config.createAdApi = { targetAccountId: 'act_target', targetPageId: 'page', targetPixelId: '333',
    format: 'single', materials: [{ kind: 'image', id: 'image-1' }] };
  const requests: MetaRequest[] = [];
  const reads: string[] = [];
  const operations = {
    get: vi.fn(async (path: string) => {
      reads.push(path);
      if (path === 'act_target') return { id: path, name: 'Target', currency: config.currency, timezone_name: config.timezone, account_status: 1 };
      if (path.startsWith('created-')) return { creative: {} };
      throw Error('Unexpected read: ' + path);
    }),
    listAll: vi.fn(async (path: string) => {
      reads.push(path);
      if (path === 'act_target/adimages') return [{ hash: 'image-1', name: 'one', width: 1080, height: 1080 }, { hash: 'image-2', name: 'two', width: 1080, height: 1080 }];
      if (path === 'act_target/advideos') return [{ id: 'video-1', title: 'video', picture: 'https://target.example/cover.jpg', status: { video_status: 'ready' } }];
      throw Error('Unexpected list: ' + path);
    }),
    request: vi.fn(async (request: MetaRequest) => { requests.push(request); return { id: 'created-' + requests.length }; }),
    listPages: vi.fn(async () => [{ id: 'page', name: 'Page', tasks: ['ADVERTISE'] }]),
    listCreateAdPixels: vi.fn(async () => [{ id: '333', name: 'Pixel' }]),
    post: vi.fn(), url: vi.fn()
  } as unknown as CreateAdApiDependencies;
  const task = () => {
    const preview = createTaskPreview(config);
    if (preview.validationErrors.length) throw Error(JSON.stringify(preview.validationErrors));
    return preview.tasks[0]!;
  };
  return { config, operations, requests, reads, task, service: new CreateAdApiService(operations, operations) };
}

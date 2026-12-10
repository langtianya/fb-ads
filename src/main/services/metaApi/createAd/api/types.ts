import type { CreateAdApiMaterialAsset, CreateAdApiCreativeMode } from '../../../../../shared/types.js';
export interface CreateAdCreative {
  kind: 'image' | 'video' | 'carousel' | 'flexible';
  mediaKind: 'image' | 'video' | 'mixed';
  materials: CreateAdApiMaterialAsset[];
}
export type CreateAdApiCreativeKind = CreateAdApiCreativeMode;
export interface CreatedMetaObject {
  type: 'campaign' | 'adset' | 'creative' | 'ad';
  id: string;
}

export interface CreateAdApiExecutionOptions {
  onObjectCreated?(object: CreatedMetaObject): void | Promise<void>;
  onStageProgress?(progress: CreateAdApiStageProgress): void;
}

export type CreateAdApiStage =
  | 'budget-preflight'
  | 'campaign'
  | 'adset'
  | 'creative'
  | 'ad'
  | 'campaign-activation';

export interface CreateAdApiStageProgress {
  stage: CreateAdApiStage;
  status: 'started' | 'completed';
}

export interface CreateAdApiResult {
  deliveryStatus?: string | undefined;
  enhancementCoverageNotes?: string[];
  enhancementVerification?: import('./creativeEnhancements.js').CreateAdEnhancementVerification;
  id: string;
  creativeKind: CreateAdApiCreativeKind;
  createdObjects: CreatedMetaObject[];
}

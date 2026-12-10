import type { AuthorizationMode, FacebookAuthorizationState } from './types.js';

export interface AuthorizationProfile extends FacebookAuthorizationState {
  id: string;
  bmId: string;
  displayName: string;
  authorizationMode: AuthorizationMode;
}

export interface AuthorizationProfileStore {
  selectedId: string;
  profiles: AuthorizationProfile[];
}

export interface AuthorizationProfilesView {
  selectedId: string;
  profiles: Array<Omit<AuthorizationProfile, 'accessToken'> & { authorized: boolean }>;
  selected: AuthorizationProfile | null;
}

export const emptyAuthorization = {
  accessToken: '', accessTokenExpiresAt: '', facebookUserId: '', facebookUserName: ''
};

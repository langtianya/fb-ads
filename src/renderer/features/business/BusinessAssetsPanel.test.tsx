// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import type { BusinessPortfolio } from '../../../shared/types.js';
import i18n from '../../i18n/index.js';
import { BusinessAssetsPanel } from './BusinessAssetsPanel.js';

const businesses: BusinessPortfolio[] = [{
  id: '866471000000001',
  name: 'TL BM 866471',
  verificationStatus: 'verified',
  adAccounts: [
    {
      id: 'act_1490331819807004',
      name: 'Modern Block City-A2',
      accountStatus: 2,
      relationship: 'owned'
    },
    {
      id: 'act_1490331819807005',
      name: 'Client Account',
      accountStatus: 1,
      relationship: 'client'
    }
  ]
}];

afterEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('BusinessAssetsPanel', () => {
  it('shows full Business and ad-account data in Chinese and English', async () => {
    const view = render(
      <BusinessAssetsPanel
        businesses={businesses}
        businessesError={null}
        businessesLoaded={true}
        facebookAuthorizationStatus="connected"
        facebookUserId="2430240154142789"
        facebookUserName="Marcin Dzienio"
      />
    );

    expect(screen.getByText('商务资产')).toBeInTheDocument();
    expect(screen.getByText('Marcin Dzienio')).toBeInTheDocument();
    expect(screen.getByText(/用户 ID: 2430240154142789/)).toBeInTheDocument();
    expect(screen.getByText('TL BM 866471')).toBeInTheDocument();
    expect(screen.getByText(/BM ID: 866471000000001/)).toBeInTheDocument();
    expect(screen.getByText('Modern Block City-A2')).toBeInTheDocument();
    expect(screen.getByText(/广告账户 ID: act_1490331819807004/)).toBeInTheDocument();
    expect(screen.getByText('Owned / 自有')).toBeInTheDocument();
    expect(screen.getByText('Client / 客户')).toBeInTheDocument();
    expect(screen.getByText(/Disabled \/ 停用 \(2\)/)).toBeInTheDocument();

    await i18n.changeLanguage('en-US');
    view.rerender(
      <BusinessAssetsPanel
        businesses={businesses}
        businessesError={null}
        businessesLoaded={true}
        facebookAuthorizationStatus="connected"
        facebookUserId="2430240154142789"
        facebookUserName="Marcin Dzienio"
      />
    );

    expect(screen.getByText('Businesses')).toBeInTheDocument();
    expect(screen.getByText(/User ID: 2430240154142789/)).toBeInTheDocument();
    expect(screen.getByText(/BM ID: 866471000000001/)).toBeInTheDocument();
    expect(screen.getByText(/Ad Account ID: act_1490331819807004/)).toBeInTheDocument();
    expect(screen.getByText('Owned')).toBeInTheDocument();
    expect(screen.getByText('Client')).toBeInTheDocument();
    expect(screen.getByText(/Account Status: Disabled \(2\)/)).toBeInTheDocument();
  });

  it('shows explicit empty and permission error states', () => {
    const view = render(
      <BusinessAssetsPanel
        businesses={[]}
        businessesError={null}
        businessesLoaded={true}
        facebookAuthorizationStatus="connected"
        facebookUserId="2430240154142789"
        facebookUserName="Marcin Dzienio"
      />
    );
    expect(screen.getByText('当前授权用户没有可访问的 Business 商务资产。')).toBeInTheDocument();

    view.rerender(
      <BusinessAssetsPanel
        businesses={[]}
        businessesError={{ kind: 'permission', detail: 'code=200; business_management' }}
        businessesLoaded={true}
        facebookAuthorizationStatus="permission-missing"
        facebookUserId="2430240154142789"
        facebookUserName="Marcin Dzienio"
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('缺少 business_management 权限，请重新授权后再试。');
    expect(screen.getByRole('alert')).toHaveTextContent('code=200; business_management');
  });
});

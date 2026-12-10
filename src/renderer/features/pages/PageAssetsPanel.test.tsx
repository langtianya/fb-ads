// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FacebookPageAsset, FacebookPageDetails } from '../../../shared/types.js';
import i18n from '../../i18n/index.js';
import { PageAssetsPanel } from './PageAssetsPanel.js';

const pages: FacebookPageAsset[] = [{
  id: '568179229703449',
  name: 'Islamic TV',
  tasks: ['ADVERTISE', 'ANALYZE', 'CREATE_CONTENT']
}];

const pageDetails: FacebookPageDetails = {
  id: '568179229703449',
  name: 'Islamic TV',
  category: 'Media',
  pictureUrl: 'https://images.example.test/islamic-tv.jpg',
  link: 'https://www.facebook.com/islamic-tv'
};

const commonProps = {
  pages,
  pagesError: null,
  pagesLoaded: true,
  selectedPageId: '',
  pageDetails: null,
  pageDetailsError: null,
  pageDetailsLoadingPageId: '',
  facebookAuthorizationStatus: 'connected' as const,
  facebookUserId: '2430240154142789',
  facebookUserName: 'Marcin Dzienio',
  onSelectPage: vi.fn(),
  onLoadPageDetails: vi.fn()
};

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('zh-CN');
});

describe('PageAssetsPanel', () => {
  it('shows full Page data in Chinese and English and allows selection', async () => {
    const onSelectPage = vi.fn();
    const view = render(
      <PageAssetsPanel
        {...commonProps}
        onSelectPage={onSelectPage}
      />
    );

    expect(screen.getByText('公共主页')).toBeInTheDocument();
    expect(screen.getByText('Marcin Dzienio')).toBeInTheDocument();
    expect(screen.getByText(/用户 ID: 2430240154142789/)).toBeInTheDocument();
    expect(screen.getByText('Islamic TV')).toBeInTheDocument();
    expect(screen.getByText(/Page ID: 568179229703449/)).toBeInTheDocument();
    expect(screen.getByText('ADVERTISE, ANALYZE, CREATE_CONTENT')).toBeInTheDocument();
    expect(screen.getByText('当前用户可访问')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '选择' }));
    expect(onSelectPage).toHaveBeenCalledWith('568179229703449');

    await i18n.changeLanguage('en-US');
    view.rerender(
      <PageAssetsPanel
        {...commonProps}
        selectedPageId="568179229703449"
        onSelectPage={onSelectPage}
      />
    );

    expect(screen.getByText('Pages')).toBeInTheDocument();
    expect(screen.getByText(/User ID: 2430240154142789/)).toBeInTheDocument();
    expect(screen.getAllByText(/Page ID: 568179229703449/)).toHaveLength(2);
    expect(screen.getByText('Available to current user')).toBeInTheDocument();
    expect(screen.getAllByText('Selected')).toHaveLength(1);
  });

  it('loads and displays unmasked Page profile details in Chinese and English', async () => {
    const onLoadPageDetails = vi.fn();
    const view = render(
      <PageAssetsPanel
        {...commonProps}
        onLoadPageDetails={onLoadPageDetails}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '查询主页资料' }));
    expect(onLoadPageDetails).toHaveBeenCalledWith('568179229703449');

    view.rerender(
      <PageAssetsPanel
        {...commonProps}
        pageDetails={pageDetails}
        onLoadPageDetails={onLoadPageDetails}
      />
    );
    expect(screen.getByRole('region', { name: '主页资料' })).toHaveTextContent('568179229703449');
    expect(screen.getByRole('region', { name: '主页资料' })).toHaveTextContent('Media');
    expect(screen.getByRole('region', { name: '主页资料' })).toHaveTextContent('https://www.facebook.com/islamic-tv');
    expect(screen.getByAltText('Islamic TV 的主页头像')).toHaveAttribute('src', pageDetails.pictureUrl);
    expect(screen.getByText('只读')).toBeInTheDocument();

    await i18n.changeLanguage('en-US');
    view.rerender(
      <PageAssetsPanel
        {...commonProps}
        pageDetails={pageDetails}
        onLoadPageDetails={onLoadPageDetails}
      />
    );
    expect(screen.getByRole('button', { name: 'Load Page Details' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Page Details' })).toHaveTextContent('Facebook Link');
    expect(screen.getByText('Read-only')).toBeInTheDocument();
  });

  it('shows explicit Page detail errors and missing optional fields', () => {
    const view = render(
      <PageAssetsPanel
        {...commonProps}
        pageDetailsError={{ kind: 'permission', detail: 'code=200; pages_read_engagement' }}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('缺少 pages_read_engagement 或 pages_show_list 权限');

    view.rerender(
      <PageAssetsPanel
        {...commonProps}
        pageDetails={{ ...pageDetails, category: null, pictureUrl: null, link: null }}
      />
    );
    expect(screen.getAllByText('未提供')).toHaveLength(2);
    expect(screen.getByText('未提供头像')).toBeInTheDocument();
  });

  it('shows a network error once without a token-expired heading', () => {
    const networkMessage = '无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook';
    render(<PageAssetsPanel {...commonProps} pageDetailsError={{ kind: 'network', detail: networkMessage }} />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(networkMessage);
    expect(alert).not.toHaveTextContent('Access Token 已过期');
    expect(alert.querySelectorAll('small')).toHaveLength(0);
  });

  it('shows explicit empty and permission error states', () => {
    const commonProps = {
      pages: [],
      pagesLoaded: true,
      selectedPageId: '',
      pageDetails: null,
      pageDetailsError: null,
      pageDetailsLoadingPageId: '',
      facebookAuthorizationStatus: 'connected' as const,
      facebookUserId: '2430240154142789',
      facebookUserName: 'Marcin Dzienio',
      onSelectPage: vi.fn(),
      onLoadPageDetails: vi.fn()
    };
    const view = render(<PageAssetsPanel {...commonProps} pagesError={null} />);
    expect(screen.getByText('当前授权用户没有可访问的 Facebook Page。')).toBeInTheDocument();

    view.rerender(
      <PageAssetsPanel
        {...commonProps}
        pagesError={{ kind: 'permission', detail: 'code=200; pages_show_list' }}
        facebookAuthorizationStatus="permission-missing"
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('缺少 pages_show_list 权限，请重新授权后再试。');
    expect(screen.getByRole('alert')).toHaveTextContent('code=200; pages_show_list');
  });
});

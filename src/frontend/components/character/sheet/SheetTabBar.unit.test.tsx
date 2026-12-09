import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { SheetTabBar } from './SheetTabBar';

const route = vi.hoisted(() => ({ pathname: '/', search: '' }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
}));

const tabs = messages.characters.tabs;

describe('SheetTabBar', () => {
  it('leva às quatro abas da ficha e marca a aberta', () => {
    route.pathname = '/system/dnd5e/character/c1/spells';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);

    const nav = screen.getByRole('navigation', { name: tabs.label });
    expect(nav.querySelectorAll('a')).toHaveLength(4);
    expect(screen.getByRole('link', { name: tabs.spells })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: tabs.status })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: tabs.status })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/c1',
    );
  });

  it('Status fica marcado só na raiz da ficha', () => {
    route.pathname = '/system/dnd5e/character/c1';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);

    expect(screen.getByRole('link', { name: tabs.status })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: tabs.lore })).not.toHaveAttribute('aria-current');
  });

  it('entre sm e md começa à direita do menu lateral, em vez de ficar por baixo dele', () => {
    route.pathname = '/system/dnd5e/character/c1';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);

    // The menu shows from sm up and the bar hides from md up: same breakpoints as the Sidebar
    const nav = screen.getByRole('navigation', { name: tabs.label });
    expect(nav).toHaveClass('sm:left-(--sidebar-offset)', 'md:hidden');
  });

  it('o contexto da mesa (?party=) segue de aba em aba; um valor que não é id não segue', () => {
    route.pathname = '/system/dnd5e/character/c1';
    route.search = '?party=6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
    const { unmount } = renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);
    expect(screen.getByRole('link', { name: tabs.lore })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/c1/lore?party=6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60',
    );
    unmount();
    route.search = '?party=<script>';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);
    expect(screen.getByRole('link', { name: tabs.lore })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/c1/lore',
    );
    route.search = '';
  });
});

import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { SheetTabBar } from './SheetTabBar';

const route = vi.hoisted(() => ({
  pathname: '/',
  search: '',
  params: { id: 'c1' } as Record<string, string>,
}));
vi.mock('next/navigation', () => ({
  useParams: () => route.params,
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
}));

const tabs = messages.characters.tabs;

describe('SheetTabBar', () => {
  it('leva às cinco abas da ficha, a Batalha depois do Status, e marca a aberta', () => {
    route.pathname = '/system/dnd5e/character/c1/spells';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);

    const nav = screen.getByRole('navigation', { name: tabs.label });
    const links = [...nav.querySelectorAll('a')].map((a) => a.textContent);
    expect(links).toEqual([tabs.status, tabs.battle, tabs.lore, tabs.spells, tabs.inventory]);
    expect(nav.querySelector('ul')).toHaveClass('grid-cols-5');
    expect(screen.getByRole('link', { name: tabs.battle })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/c1/battle',
    );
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

  // Rolling by someone else's sheet is #367: the GM reading a player's sheet gets no Battle
  it('na ficha lida pelo mestre na mesa, sem a Batalha: quatro abas', () => {
    route.params = { partyId: 'p1', id: 'c1' };
    route.pathname = '/parties/p1/characters/c1';
    renderWithProviders(<SheetTabBar characterId="c1" system="dnd5e" />);
    const nav = screen.getByRole('navigation', { name: tabs.label });
    expect(nav.querySelectorAll('a')).toHaveLength(4);
    expect(screen.queryByRole('link', { name: tabs.battle })).not.toBeInTheDocument();
    expect(nav.querySelector('ul')).toHaveClass('grid-cols-4');
    route.params = { id: 'c1' };
  });
});

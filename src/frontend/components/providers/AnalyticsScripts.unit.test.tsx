import { render, screen } from '@testing-library/react';
import type { BeforeSend } from '@vercel/analytics/next';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AnalyticsScripts } from './AnalyticsScripts';

let pathname = '/';
let beforeSend: BeforeSend;
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/script', () => ({ default: () => <div data-testid="cloudflare" /> }));
vi.mock('@vercel/analytics/next', () => ({
  Analytics: (props: { beforeSend: BeforeSend }) => {
    beforeSend = props.beforeSend;
    return <div data-testid="vercel" />;
  },
}));
vi.mock('sonner', () => ({ toast: vi.fn() }));

const UUID = '11111111-2222-4333-8444-555555555555';
const cloudflare = () => screen.queryByTestId('cloudflare');
const vercel = () => screen.queryByTestId('vercel');
const send = (url: string) => beforeSend({ type: 'pageview', url });

describe('AnalyticsScripts', () => {
  beforeEach(() => {
    pathname = '/';
    localStorage.clear();
    document.cookie = 'sb-x-auth-token=; max-age=0';
    window.history.replaceState(null, '', '/');
    vi.mocked(toast).mockClear();
    vi.restoreAllMocks();
  });

  it('visitante sem sessão numa página pública: os dois', () => {
    render(<AnalyticsScripts enabled />);

    expect(cloudflare()).not.toBeNull();
    expect(vercel()).not.toBeNull();
  });

  it('com sessão, só a Vercel', () => {
    document.cookie = 'sb-x-auth-token=abc';
    render(<AnalyticsScripts enabled />);

    expect(cloudflare()).toBeNull();
    expect(vercel()).not.toBeNull();
  });

  it.each([`/parties/${UUID}`, '/parties/join/AbC123xy', `/system/dnd5e/character/${UUID}`])(
    'quem entra por %s não carrega o Cloudflare, nem ao ir para uma página pública',
    (path) => {
      pathname = path;
      const { rerender } = render(<AnalyticsScripts enabled />);
      pathname = '/login';
      rerender(<AnalyticsScripts enabled />);

      expect(cloudflare()).toBeNull();
      expect(vercel()).not.toBeNull();
    },
  );

  it.each([`/parties/${UUID}`, '/parties/join/AbC123xy'])(
    'vindo de %s num carregamento completo (sair da conta), não carrega o Cloudflare',
    (path) => {
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(window.location.origin + path);
      pathname = '/login';
      render(<AnalyticsScripts enabled />);

      expect(cloudflare()).toBeNull();
    },
  );

  it.each(['https://discord.com/channels/1', `${window.location.origin}/features`])(
    'vindo de %s, o Cloudflare carrega',
    (referrer) => {
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
      render(<AnalyticsScripts enabled />);

      expect(cloudflare()).not.toBeNull();
    },
  );

  it.each(['/delete-account', '/en/delete-account', '/delete-account/'])(
    'não carrega nenhum em %s, onde a URL leva o token',
    (path) => {
      pathname = path;
      render(<AnalyticsScripts enabled />);

      expect(cloudflare()).toBeNull();
      expect(vercel()).toBeNull();
    },
  );

  it('fora da produção não carrega nada', () => {
    render(<AnalyticsScripts enabled={false} />);

    expect(cloudflare()).toBeNull();
    expect(vercel()).toBeNull();
  });

  it('?analytics=off marca o navegador, avisa e não carrega nada, nem depois', () => {
    window.history.replaceState(null, '', '/?analytics=off');
    render(<AnalyticsScripts enabled />).unmount();
    window.history.replaceState(null, '', '/');
    render(<AnalyticsScripts enabled />);

    expect(cloudflare()).toBeNull();
    expect(vercel()).toBeNull();
    expect(toast).toHaveBeenCalledExactlyOnceWith('analytics: off');
  });

  it('?analytics=on volta a medir', () => {
    localStorage.setItem('rpgworld:no-analytics', '1');
    window.history.replaceState(null, '', '/?analytics=on');
    render(<AnalyticsScripts enabled />);

    expect(vercel()).not.toBeNull();
    expect(toast).toHaveBeenCalledWith('analytics: on');
  });

  it('o que vai para a Vercel sai sem ID', () => {
    render(<AnalyticsScripts enabled />);

    expect(send(`https://rpgworldapp.com/parties/${UUID}`)).toEqual({
      type: 'pageview',
      url: 'https://rpgworldapp.com/parties/[id]',
    });
  });

  it('uma aba já aberta para de enviar quando o navegador é marcado em outra', () => {
    render(<AnalyticsScripts enabled />);
    localStorage.setItem('rpgworld:no-analytics', '1');

    expect(send('https://rpgworldapp.com/')).toBeNull();
  });

  it('não envia a exclusão de conta, mesmo com o script já carregado', () => {
    render(<AnalyticsScripts enabled />);

    expect(send('https://rpgworldapp.com/en/delete-account?token=abc')).toBeNull();
  });
});

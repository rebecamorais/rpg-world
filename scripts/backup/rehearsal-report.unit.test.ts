import { describe, expect, it } from 'vitest';

import { renderReport } from './rehearsal-report';

const IDS =
  'version empty keys dump restore images schema managed data history login image signup storage rls realtime-member realtime-stranger'.split(
    ' ',
  );
const passing = IDS.map((id) => `check\t${id}\tpass`);
const render = (...lines: string[]) => renderReport(lines.join('\n'), '2026-12-16', false);

describe('renderReport', () => {
  it('passa só quando todas as verificações passaram', () => {
    const { text, passed } = render(
      ...passing,
      'check\tdata\tpass\t163',
      'version\tpostgres-target\t17.6',
      'version\tauth-target\tv2.198.0',
      'time\trestore\t12',
      'object\trelation auth.scim_users',
      'platform\t3',
    );
    expect(passed).toBe(true);
    expect(text).toContain('**Resultado: passou** em 2026-12-16');
    expect(text).toContain('| Dados do app e das contas iguais | passou | 163 |');
    expect(text).toContain('Postgres do projeto novo: 17.6');
    expect(text).toContain('`relation auth.scim_users`');
  });

  it.each(IDS)('falha se "%s" falhar, ou não rodar', (id) => {
    const others = passing.filter((line) => !line.includes(`\t${id}\t`));
    const failed = render(...passing, `check\t${id}\tfail`);
    expect(failed.passed).toBe(false);
    expect(failed.text).toContain('**FALHOU** |');
    const skipped = render(...others);
    expect(skipped.passed).toBe(false);
    expect(skipped.text).toContain('| não rodou |');
  });

  it.each([
    ['a quantidade', 'check\tdata\tpass\tabcdefghijklmnopqrst'],
    ['o resultado', 'check\tdata\tsb_secret_x'],
    ['o nome da verificação', 'check\thttps://abc.supabase.co\tpass'],
    ['um nome herdado de objeto', 'check\tconstructor\tpass'],
    ['o objeto', 'object\trelation public.someone@example.test'],
    ['o tempo', 'time\trestore\tsecret'],
    ['o tipo de linha', 'postgresql://x'],
  ])('não escreve o relatório se %s trouxer um texto inesperado', (_, line) => {
    expect(() => render(...passing, line)).toThrow(/^a result has/);
  });

  it('uma versão estranha vira "desconhecida"', () => {
    const { text } = render(...passing, 'version\tauth-target\thttps://x.supabase.co');
    expect(text).toContain('Auth do projeto novo: desconhecida');
    expect(text).not.toContain('supabase.co');
  });

  it('diz quando foi só um substituto local', () => {
    expect(renderReport('', '2026-12-16', true).text).toContain('não é o projeto hospedado');
  });
});

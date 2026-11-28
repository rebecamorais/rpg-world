import { describe, expect, it } from 'vitest';

import { checkIcu } from './icu';

const check = (source: string, target: string) => checkIcu(source, target, 'pt-BR');
const checks = (source: string, target: string) => check(source, target).map((i) => i.check);

describe('checkIcu', () => {
  it('literal text may change freely', () => {
    expect(check('Hello, {name}!', 'Olá, {name}!')).toEqual([]);
    expect(check('Save <b>now</b>', 'Salvar <b>agora</b>')).toEqual([]);
  });

  it('a renamed argument is an error ({coin} → {moeda})', () => {
    expect(checks('Pay 5 {coin}', 'Pague 5 {moeda}')).toEqual(['icu-structure']);
  });

  it('a removed or added argument is an error', () => {
    expect(checks('{count} spells', 'magias')).toEqual(['icu-structure']);
    expect(checks('spells', '{count} magias')).toEqual(['icu-structure']);
  });

  it('a changed argument type is an error', () => {
    expect(checks('{n, number} gp', '{n} po')).toEqual(['icu-structure']);
    expect(checks('{d, date, short}', '{d, date, long}')).toEqual(['icu-structure']);
  });

  it('translated plural branches pass (one {hour} → one {hora})', () => {
    expect(
      check(
        '{count, plural, one {hour} other {hours}}',
        '{count, plural, one {hora} other {horas}}',
      ),
    ).toEqual([]);
  });

  it('a translated plural or select key is an error', () => {
    expect(
      checks(
        '{count, plural, one {# hour} other {# hours}}',
        '{count, plural, um {# hora} other {# horas}}',
      ),
    ).toEqual(['icu-structure']);
    expect(
      checks('{g, select, male {he} other {they}}', '{g, select, masculino {ele} other {elu}}'),
    ).toEqual(['icu-structure']);
  });

  it('a plural category the target language has is allowed; one it lacks is not', () => {
    expect(
      check(
        '{n, plural, one {# spell} other {# spells}}',
        '{n, plural, one {# magia} many {# de magias} other {# magias}}',
      ),
    ).toEqual([]);
    expect(
      checks(
        '{n, plural, one {# spell} other {# spells}}',
        '{n, plural, one {# magia} few {# magias} other {# magias}}',
      ),
    ).toEqual(['icu-structure']);
    // a category of the source the target language has must stay
    expect(
      checks('{n, plural, one {# spell} other {# spells}}', '{n, plural, other {# magias}}'),
    ).toEqual(['icu-structure']);
  });

  it('exact keys (=0) must stay', () => {
    expect(
      checks('{n, plural, =0 {none} other {# items}}', '{n, plural, other {# itens}}'),
    ).toEqual(['icu-structure']);
  });

  it('the count (#) must stay in the other branch', () => {
    expect(
      checks(
        '{n, plural, one {# item} other {# items}}',
        '{n, plural, one {# item} other {itens}}',
      ),
    ).toEqual(['icu-structure']);
    // "one" may say the number in words
    expect(
      check(
        '{n, plural, one {# item} other {# items}}',
        '{n, plural, one {um item} other {# itens}}',
      ),
    ).toEqual([]);
  });

  it('tags must stay, with the same name', () => {
    expect(checks('Read <link>the rules</link>', 'Leia as regras')).toEqual(['icu-structure']);
    expect(checks('Read <link>the rules</link>', 'Leia <a>as regras</a>')).toEqual([
      'icu-structure',
    ]);
  });

  it('invalid ICU in the target is a syntax error', () => {
    expect(checks('{count} spells', '{count magias')).toEqual(['icu-syntax']);
  });

  it('the target may add a plural or select to an argument the source uses plainly', () => {
    expect(
      check('{count} prepared', '{count, plural, one {# preparada} other {# preparadas}}'),
    ).toEqual([]);
    expect(
      check('{value} Action by {name}', '{value, plural, one {# Ação} other {# Ações}} de {name}'),
    ).toEqual([]);
    // what the plural carries is still compared: an argument lost in it is an error
    expect(checks('{count} spells by {name}', '{count, plural, other {# magias}}')).toEqual([
      'icu-structure',
    ]);
    // every branch of the added plural is checked, not only "other"
    expect(
      checks('{count} prepared', '{count, plural, one {# {evil} preparada} other {# preparadas}}'),
    ).toEqual(['icu-structure']);
    expect(checks('{count} prepared', '{count, plural, few {# x} other {# preparadas}}')).toEqual([
      'icu-structure',
    ]);
    expect(
      checks('<b>{count}</b>', '<b>{count, plural, one {<i>#</i>} other {# preparadas}}</b>'),
    ).toEqual(['icu-structure']);
    // the other way round loses branches: an error
    expect(checks('{n, plural, =0 {none} other {# items}}', '{n} itens')).toEqual([
      'icu-structure',
    ]);
  });

  it('a source that is not ICU is not judged here', () => {
    expect(check('A {@spell fireball} {broken', 'Uma {@spell fireball}')).toEqual([]);
  });
});

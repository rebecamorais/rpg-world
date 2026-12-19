import { describe, expect, it } from 'vitest';

import { type TargetInput, envFileRefs, linkedRef, redact, refusal } from './hosted-target';

const REF = 'abcdefghijklmnopqrst';
const OTHER = 'zzzzzzzzzzzzzzzzzzzz';
const PASSWORD = 'p%2Fss-w0rd';
const jwt = (claims: object) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.c2lnbmF0dXJl`;

const hosted: TargetInput = {
  dbUrl: `postgresql://postgres.${REF}:${PASSWORD}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`,
  apiUrl: `https://${REF}.supabase.co`,
  typedAddress: `${REF}.supabase.co`,
  serviceKey: jwt({ role: 'service_role', ref: REF }),
  publicKey: jwt({ role: 'anon', ref: REF }),
  knownRefs: [OTHER],
  localStandIn: false,
};
const standIn: TargetInput = {
  dbUrl: 'postgresql://postgres:postgres@127.0.0.1:58432/postgres',
  apiUrl: 'http://127.0.0.1:58421',
  typedAddress: '127.0.0.1:58421',
  serviceKey: jwt({ role: 'service_role' }),
  publicKey: jwt({ role: 'anon' }),
  knownRefs: [],
  localStandIn: true,
};

describe('refusal (projeto hospedado)', () => {
  it.each<[string, Partial<TargetInput>]>([
    ['pelo Session pooler', {}],
    ['pela conexão direta', { dbUrl: `postgres://postgres:x@db.${REF}.supabase.co/postgres` }],
    ['com as chaves novas', { serviceKey: 'sb_secret_abc', publicKey: 'sb_publishable_abc' }],
  ])('aceita um projeto novo %s', (_, change) => {
    expect(refusal({ ...hosted, ...change })).toBeNull();
  });

  it.each<[string, Partial<TargetInput>, RegExp]>([
    ['o endereço digitado é outro', { typedAddress: `${OTHER}.supabase.co` }, /address given/],
    ['o endereço não foi digitado', { typedAddress: '' }, /address given/],
    [
      'o banco (pooler) é de outro projeto',
      { dbUrl: hosted.dbUrl.replace(REF, OTHER) },
      /not of the same project/,
    ],
    [
      'o banco (direto) é de outro projeto',
      { dbUrl: `postgresql://postgres:x@db.${OTHER}.supabase.co:5432/postgres` },
      /not of the same project/,
    ],
    [
      'o ref só aparece na senha',
      { dbUrl: `postgresql://postgres.${OTHER}:${REF}@aws-0-x.pooler.supabase.com/postgres` },
      /not of the same project/,
    ],
    [
      'um parâmetro troca o servidor',
      { dbUrl: `${hosted.dbUrl}?host=db.${OTHER}.supabase.co` },
      /connection string/,
    ],
    [
      'a string tem dois servidores',
      { dbUrl: `postgresql://postgres:x@db.${REF}.supabase.co,other.example/postgres` },
      /connection string/,
    ],
    ['é o transaction pooler', { dbUrl: hosted.dbUrl.replace('5432', '6543') }, /Session pooler/],
    [
      'a senha não foi preenchida',
      { dbUrl: hosted.dbUrl.replace(PASSWORD, '[YOUR-PASSWORD]') },
      /still has/,
    ],
    ['é a produção, conhecida neste computador', { knownRefs: [OTHER, REF] }, /already uses/],
    [
      'a chave secreta é de outro projeto',
      { serviceKey: jwt({ role: 'service_role', ref: OTHER }) },
      /another project/,
    ],
    ['a chave não diz de que projeto é', { publicKey: jwt({ role: 'anon' }) }, /another project/],
    ['as chaves estão trocadas', { serviceKey: hosted.publicKey }, /SERVICE_ROLE_KEY/],
    ['a chave pública é a secreta', { publicKey: 'sb_secret_abc' }, /ANON_KEY/],
    ['falta uma chave', { serviceKey: '' }, /SERVICE_ROLE_KEY/],
    [
      'o endereço não é do Supabase',
      { apiUrl: `https://${REF}.supabase.co.example` },
      /must be https/,
    ],
    ['o alvo é local sem o modo de teste', { ...standIn, localStandIn: false }, /must be https/],
  ])('recusa quando %s', (_, change, reason) => {
    const message = refusal({ ...hosted, ...change });
    expect(message).toMatch(reason);
    for (const secret of [REF, OTHER, PASSWORD]) expect(message).not.toContain(secret);
  });
});

describe('refusal (substituto local)', () => {
  it('aceita só o stack descartável do autoteste', () => {
    expect(refusal(standIn)).toBeNull();
  });

  it.each<[string, Partial<TargetInput>]>([
    ['um projeto hospedado', { ...hosted, localStandIn: true }],
    ['só o banco hospedado', { dbUrl: hosted.dbUrl }],
    ['só a API hospedada', { apiUrl: hosted.apiUrl, typedAddress: hosted.typedAddress }],
    ['o banco de desenvolvimento', { dbUrl: standIn.dbUrl.replace('58432', '54322') }],
    ['o banco de teste', { dbUrl: standIn.dbUrl.replace('58432', '54432') }],
  ])('o modo de teste nunca abre a porta para %s', (_, change) => {
    expect(refusal({ ...standIn, ...change })).toMatch(/stand-in/);
  });
});

describe('linkedRef', () => {
  it.each([
    [`{"ref":"${REF}","name":"x"}`, REF],
    [`{\n  "ref": "${REF}"\n}`, REF],
    [`${REF}\n`, REF],
    ['', null],
    ['{"name":"x"}', null],
  ])('lê o projeto ligado em %j', (content, ref) => {
    expect(linkedRef(content)).toBe(ref);
  });
});

describe('redact', () => {
  it('esconde tudo o que identifica o projeto, e as chaves', () => {
    const { dbUrl, apiUrl, serviceKey, publicKey } = hosted;
    const text = [
      dbUrl,
      apiUrl,
      serviceKey,
      publicKey,
      PASSWORD,
      'p/ss-w0rd',
      REF,
      `postgres.${REF}`,
    ]
      .concat('connection to "aws-0-sa-east-1.pooler.supabase.com" failed', 'restored@example.test')
      .join('\n');

    const safe = redact(text, hosted);

    for (const secret of [REF, PASSWORD, 'p/ss-w0rd', serviceKey, publicKey, 'pooler', '@']) {
      expect(safe).not.toContain(secret);
    }
    expect(safe).toContain('connection to "<hidden>" failed');
  });

  it('esconde também o que é de outro projeto ou conta', () => {
    const text = `https://${OTHER}.supabase.co sb_secret_zz ${jwt({ role: 'anon' })} a@b.com`;
    expect(redact(text, hosted)).toBe('https://<hidden> <hidden> <hidden> <hidden>');
  });

  it('deixa legível uma mensagem sem segredo', () => {
    expect(redact('role "postgres" must be owner of table messages', standIn)).toBe(
      'role "postgres" must be owner of table messages',
    );
  });
});

describe('envFileRefs', () => {
  const ref = 'abcdefghij0123456789';

  it('lê só o ref das linhas de NEXT_PUBLIC_SUPABASE_URL', () => {
    const content = [
      'SUPABASE_SERVICE_ROLE_KEY=sb_secret_hidden',
      `NEXT_PUBLIC_SUPABASE_URL=https://${ref}.supabase.co`,
      `export NEXT_PUBLIC_SUPABASE_URL="https://${'k'.repeat(20)}.supabase.co/"`,
      'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321',
      `# NEXT_PUBLIC_SUPABASE_URL=https://${'z'.repeat(20)}.supabase.co`,
    ].join('\n');
    expect(envFileRefs(content)).toEqual([ref, 'k'.repeat(20)]);
  });

  it('não devolve nada de uma linha que não seja essa', () => {
    expect(envFileRefs(`OTHER=https://${ref}.supabase.co\nDB=postgresql://u:p@h/postgres`)).toEqual(
      [],
    );
  });
});

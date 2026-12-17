/**
 * The report of the hosted rehearsal. It goes to a public issue, so it is safe by construction: a
 * label always comes from the lists below, and everything else must look like a number, a version or
 * the name of an object in Supabase's own schemas. An error message never gets here.
 */

// In the order they run, in the language of docs/suporte/backup-e-restauracao.md
const CHECKS = {
  version: 'Postgres do projeto novo na mesma versão maior, ou mais nova',
  empty: 'Projeto novo vazio antes da restauração (sem tabela, conta nem arquivo)',
  keys: 'Chaves do projeto novo aceitas pelo Auth e pelo Storage',
  dump: 'Dump e cópia das imagens do banco de origem (dados inventados)',
  restore: 'Banco restaurado, numa transação só',
  images: 'Imagens enviadas e conferidas byte a byte',
  schema: 'Tabelas, funções, permissões e políticas do app iguais',
  managed: 'Gatilhos e políticas do app em `auth`, `storage` e `realtime` iguais',
  data: 'Dados do app e das contas iguais',
  history: 'Histórico igual às migrations do repositório',
  login: 'Conta restaurada entra com a senha antiga e tem um perfil só',
  image: 'Imagem restaurada é servida, byte a byte',
  signup: 'Conta nova ganha perfil (gatilho em `auth.users`)',
  storage: 'Cada pessoa só envia, lista e apaga na própria pasta (políticas do Storage)',
  rls: 'Ninguém lê nem muda o personagem de outra pessoa (RLS)',
  'realtime-member': 'Quem é da mesa assina o canal privado e recebe o aviso',
  'realtime-stranger': 'Quem não é da mesa, ou não entrou na conta, é recusado no canal privado',
} as const;

const VERSIONS = {
  'postgres-source': 'Postgres de origem (local)',
  'postgres-target': 'Postgres do projeto novo',
  'auth-source': 'Auth de origem (local)',
  'auth-target': 'Auth do projeto novo',
  cli: 'CLI do Supabase',
  commit: 'Commit do repositório',
} as const;

const STAGES = {
  target: 'Conferir o projeto novo',
  source: 'Montar a origem e fazer o dump',
  restore: 'Restaurar o banco e as imagens',
  compare: 'Comparar',
  checks: 'Testar o funcionamento',
} as const;

export type CheckId = keyof typeof CHECKS;

const VERSION = /^v?\d+(\.\d+)*([.-][a-z0-9]+)*$|^[0-9a-f]{7,40}$/;
const OBJECT =
  /^(relation|column|trigger|policy|function|comment) ((auth|storage|realtime)\.[a-z0-9_.]+|other)$/;
const COUNT = /^\d+$/;

function lookUp<T extends object>(list: T, id: string): string {
  if (!Object.hasOwn(list, id)) throw new Error('a result has an unknown name');
  return String(list[id as keyof T]);
}
function checked(value: string, shape: RegExp): string {
  if (!shape.test(value)) throw new Error('a result has a value the report may not show');
  return value;
}

/**
 * `results` is what the scripts recorded, one per line and tab-separated:
 * `check <id> <pass|fail> [count]`, `version <id> <value>`, `time <stage> <seconds>`,
 * `object <kind name>` and `roles <count>`.
 */
export function renderReport(results: string, date: string, standIn: boolean) {
  const checks = new Map<CheckId, { passed: boolean; count?: string }>();
  const versions: string[] = [];
  const times: string[] = [];
  const objects: string[] = [];
  let platform = 0;

  for (const line of results.split('\n').filter(Boolean)) {
    const [kind, name, value = '', count] = line.split('\t');
    if (kind === 'check') {
      lookUp(CHECKS, name);
      const id = name as CheckId;
      checked(value, /^(pass|fail)$/);
      // Once failed, always failed
      const passed = value === 'pass' && checks.get(id)?.passed !== false;
      checks.set(id, { passed, ...(count && { count: checked(count, COUNT) }) });
    } else if (kind === 'version') {
      // An odd version must not cost the whole report
      versions.push(`- ${lookUp(VERSIONS, name)}: ${VERSION.test(value) ? value : 'desconhecida'}`);
    } else if (kind === 'time') {
      times.push(`- ${lookUp(STAGES, name)}: ${checked(value, COUNT)} s`);
    } else if (kind === 'object') objects.push(`- \`${checked(name, OBJECT)}\``);
    else if (kind === 'platform') platform += Number(checked(name, COUNT));
    else throw new Error('a result has an unknown kind');
  }

  const ids = Object.keys(CHECKS) as CheckId[];
  const passed = ids.every((id) => checks.get(id)?.passed);
  const rows = ids.map((id) => {
    const result = checks.get(id);
    const status = !result ? 'não rodou' : result.passed ? 'passou' : '**FALHOU**';
    return `| ${CHECKS[id]} | ${status} | ${result?.count ?? ''} |`;
  });

  const text = [
    `# Ensaio de restauração ${standIn ? 'num substituto local (não é o projeto hospedado)' : 'num projeto hospedado'}`,
    '',
    `**Resultado: ${passed ? 'passou' : 'FALHOU'}** em ${checked(date, /^\d{4}-\d{2}-\d{2}$/)}, só com dados inventados.`,
    '',
    '| Verificação | Resultado | Quantidade |',
    '| --- | --- | --- |',
    ...rows,
    '',
    '## Versões',
    '',
    ...versions,
    '',
    '## Tempo',
    '',
    ...times,
    '',
    '## Diferenças do Supabase (só informação)',
    '',
    `Papéis, extensões e objetos que já vêm com o projeto: ${platform} diferenças.`,
    `Objetos internos de \`auth\`, \`storage\` e \`realtime\` que mudam entre as versões: ${objects.length}.`,
    ...(objects.length ? ['', ...objects] : []),
    '',
  ].join('\n');
  return { text, passed };
}

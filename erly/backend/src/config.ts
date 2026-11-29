/** Configuração validada na inicialização. Nenhum valor inválido é "corrigido". */
function obrigatorio(nome: string): string {
  const valor = process.env[nome];
  if (!valor || valor.trim() === '') {
    throw new Error(`${nome} é obrigatório.`);
  }
  return valor;
}

function inteiro(nome: string, padrao: number, minimo: number, maximo: number): number {
  const bruto = process.env[nome];
  if (bruto === undefined || bruto.trim() === '') return padrao;
  const texto = bruto.trim();
  if (!/^\d+$/.test(texto)) throw new Error(`${nome} deve ser inteiro entre ${minimo} e ${maximo}.`);
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) {
    throw new Error(`${nome} deve ser inteiro entre ${minimo} e ${maximo}.`);
  }
  return valor;
}

export const config = {
  appEnv: process.env.APP_ENV ?? 'development',
  databaseUrl: obrigatorio('ERLY_DATABASE_URL'),
  coreUrl: (process.env.APLICOM_CORE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, ''),
  clientId: obrigatorio('APLICOM_CLIENT_ID'),
  clientSecret: obrigatorio('APLICOM_CLIENT_SECRET'),
  appCode: 'APLICOM_ERLY' as const,
  issuer: process.env.JWT_ISSUER ?? 'aplicom',
  audience: process.env.JWT_AUDIENCE ?? 'aplicom-core',
  port: inteiro('ERLY_PORT', 3012, 1, 65_535),
} as const;

export function producao(): boolean {
  return config.appEnv === 'production';
}

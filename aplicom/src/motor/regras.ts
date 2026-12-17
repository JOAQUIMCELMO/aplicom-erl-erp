/** Registro normativo das regras universais do ecossistema APLICOM. */
export type SeveridadeRegra = 'obrigatoria' | 'recomendada';

export interface RegraUniversal {
  id: string;
  decisao: string;
  titulo: string;
  descricao: string;
  severidade: SeveridadeRegra;
}

export const REGRAS_UNIVERSAIS: readonly RegraUniversal[] = [
  { id: 'UM-001', decisao: 'D1', titulo: 'Identidade autoritativa', descricao: 'O APLICOM autentica pessoas e máquinas; nenhum app emite credencial própria.', severidade: 'obrigatoria' },
  { id: 'UM-002', decisao: 'D2', titulo: 'Tenant do token', descricao: 'O tenant informado no corpo é comparado com o tenant do token; divergência é 403 TENANT_MISMATCH.', severidade: 'obrigatoria' },
  { id: 'UM-003', decisao: 'D3', titulo: 'Credencial por app e empresa', descricao: 'Toda credencial de serviço pertence a um aplicativo e a um tenant.', severidade: 'obrigatoria' },
  { id: 'UM-004', decisao: 'D4', titulo: 'Síncrono com outbox', descricao: 'A chamada responde de forma síncrona; efeito colateral vai para outbox.', severidade: 'obrigatoria' },
  { id: 'UM-005', decisao: 'D5', titulo: 'Revogação imediata', descricao: 'Logout e revogação de token são aplicados pelo Core antes da próxima execução.', severidade: 'obrigatoria' },
  { id: 'UM-006', decisao: 'D6', titulo: 'Regra específica no app', descricao: 'Regra de domínio fica no backend do aplicativo, nunca no motor ou no visual.', severidade: 'obrigatoria' },
  { id: 'UM-007', decisao: 'D7', titulo: 'Divergência nega', descricao: 'Se as camadas da política divergirem, a operação é negada e a divergência registrada.', severidade: 'obrigatoria' },
  { id: 'UM-008', decisao: 'D8', titulo: 'Promoção pela E R L', descricao: 'Somente Admin ERL promove capacidade e versão de conector no catálogo.', severidade: 'obrigatoria' },
  { id: 'UM-009', decisao: 'D9', titulo: 'Pessoas e máquinas', descricao: 'O mesmo Core serve login de pessoa e credencial de aplicativo.', severidade: 'obrigatoria' },
  { id: 'UM-010', decisao: 'D11', titulo: 'Repositórios irmãos', descricao: 'Base, Core, Vision, Fiscaly, Back e apps são repositórios separados; a base não importa apps.', severidade: 'obrigatoria' },
  { id: 'UM-011', decisao: 'D12', titulo: 'Fatia vertical', descricao: 'A Fase 1 exige aplicativo autenticado e conector demo determinístico.', severidade: 'obrigatoria' },
  { id: 'UM-012', decisao: 'D13', titulo: 'Login com MFA', descricao: 'Login local e SSO respeitam MFA do provedor antes de emitir escopo completo.', severidade: 'obrigatoria' },
  { id: 'UM-013', decisao: 'D14', titulo: 'Catálogo no PostgreSQL', descricao: 'Catálogo de capacidades e conectores fica no mesmo banco transacional do Core.', severidade: 'obrigatoria' },
  { id: 'UM-014', decisao: 'D15', titulo: 'Visual sem negócio', descricao: 'A camada visual publica somente design e layout.', severidade: 'obrigatoria' },
  { id: 'UM-015', decisao: 'D16', titulo: 'Demo determinística', descricao: 'O conector de demonstração responde por echo, sem integração externa simulada.', severidade: 'obrigatoria' },
  { id: 'UM-016', decisao: 'A01', titulo: 'Argon2id', descricao: 'Senha é cifrada com Argon2id, sem fallback para SHA-256.', severidade: 'obrigatoria' },
  { id: 'UM-017', decisao: 'A02', titulo: 'Rate limit persistido', descricao: 'Limites de tentativa ficam em PostgreSQL e são fail-closed.', severidade: 'obrigatoria' },
  { id: 'UM-018', decisao: 'A03', titulo: 'Idempotência SHA-256', descricao: 'Chave de idempotência é avaliada por hash SHA-256 de serialização estável.', severidade: 'obrigatoria' },
  { id: 'UM-019', decisao: 'A04', titulo: 'Ajv após PDP', descricao: 'Parâmetros são validados com Ajv somente depois da decisão de política.', severidade: 'obrigatoria' },
  { id: 'UM-020', decisao: 'A05', titulo: 'Cifra por tenant', descricao: 'Segredos usam HKDF-SHA256 com AAD por tenant, formato v2 com leitura de v1.', severidade: 'obrigatoria' },
  { id: 'UM-021', decisao: 'A06', titulo: 'Limite de tempo', descricao: 'timeout_ms aceito entre 1 e 15000 milissegundos.', severidade: 'obrigatoria' },
  { id: 'UM-022', decisao: 'A07', titulo: 'Limpeza horária', descricao: 'Registros expirados são removidos por worker horário.', severidade: 'recomendada' },
  { id: 'UM-023', decisao: 'A08', titulo: 'Ambiente estrito', descricao: 'Variáveis de ambiente são lidas com conversão estrita e falham se inválidas.', severidade: 'obrigatoria' },
  { id: 'UM-024', decisao: 'LGPD', titulo: 'Auditoria por cinco anos', descricao: 'Eventos de auditoria são retidos por cinco anos, sem segredo no texto.', severidade: 'obrigatoria' },
] as const;

export function obterRegraUniversal(id: string): RegraUniversal | undefined {
  return REGRAS_UNIVERSAIS.find((regra) => regra.id === id);
}

export function regrasObrigatorias(): readonly RegraUniversal[] {
  return REGRAS_UNIVERSAIS.filter((regra) => regra.severidade === 'obrigatoria');
}

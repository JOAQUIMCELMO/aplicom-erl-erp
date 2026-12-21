---
name: Fatia vertical de SaaS APLICOM
description: Planejar, implementar e fechar uma fatia vertical em um dos 12 aplicativos APLICOM (11 implementados e APLICOM CLINIC registrado), respeitando fronteiras entre pacotes, RLS por tenant, padrão de dados, nomenclatura e critérios de fechamento. Use ao criar, alterar ou revisar um app do ecossistema. A AIDIA é a 6ª Base, de governança de IA.
---

Uma fatia por vez, um app por vez. O escopo não informado **não existe**.

## 1. Gate de entrada

Antes de tocar em arquivo, confirme:

- **App alvo** identificado pelo nome oficial e pelo diretório (`references/catalogo.md`).
- **Autorização específica**: projeto, ambiente, arquivos, operação e critério de validação.
- **Auditoria prévia** feita (política `ALWAYS`): o que existe, o que funciona, o que não pode quebrar.
- **Análise de impacto**: problema resolvido, dependências, dados afetados, risco, plano de reversão.

Autorização para auditar não autoriza implementar. Autorização para implementar não autoriza publicar.

## 2. Fronteiras que não se negociam

- `aplicom/` (`@aplicom/base`) é a base única. **A base nunca importa aplicativo.**
- **Aplicativo nunca importa outro aplicativo.** Integração é capacidade via Core, nunca `import`.
- 6 Base não são aplicações filhas: `aplicom/` (instruções e padrões), `aplicom-core/` (funções), `aplicom-back/` (dados e RLS), `aplicom-vision/` (design), `aplicom-fiscaly/` (norma fiscal) e `aplicom-aidia/` (governança de IA).
- Nenhuma regra de domínio no Core nem na camada visual.
- Nenhuma credencial de provedor no frontend. Sessão usa `sessionStorage`, apenas o token.
- Segredo e criptografia vivem só no `secret-provider.ts` do Core. **Nunca Vault**, nunca `.env` versionado.
- Quando o pedido for "código integral", mostre o arquivo inteiro — não um trecho.

## 3. Padrão de dados

O modelo canônico está em `aplicom-back/padrao/modelo.tabela.v1.sql`. Copie o padrão, não o arquivo:

```sql
CREATE TABLE <t> (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <t> FORCE  ROW LEVEL SECURITY;       -- submete também o dono da tabela

CREATE POLICY p_tenant ON <t>
  USING      (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON <t> TO <app>_app;
```

- O contexto é `app.current_tenant` com `missing_ok = true`. **Sem contexto, a política retorna zero linhas** — fail-closed por desenho. Não invente outro nome de setting.
- `GRANT` sempre com lista explícita de verbos. Nunca `ALL PRIVILEGES`.
- Role de aplicativo **sem `BYPASSRLS`**. `aplicom_operator` tem `BYPASSRLS` só para seeds, migrações, catálogo global e verificação de credencial.
- Valores financeiros em **centavos inteiros**. Nunca `NUMERIC`/float para dinheiro.
- Custo ausente permanece `null` e aparece como "não informado pelo Core". **Nunca `0`, nunca estimativa local.**
- Nada de `SELECT *` que atravesse tenant. Nada de ledger paralelo nem tabela duplicando catálogo de modelos.


## 4. Nomenclatura

| Item | Padrão |
|---|---|
| Contrato HTTP | `/api/v1/<app>` |
| Banco | `aplicom_<app>` |
| Role de runtime | `<app>_app` |
| Migrações | `<app>_schema_migrations` |
| Credencial de máquina | `<app>.empresa-a` / `segredo-teste` |
| Pacotes | `@aplicom/<app>-backend`, `@aplicom/<app>-frontend` |

Aliases legados estão em `references/catalogo.md`. O nome canônico sempre vence o alias.

## 5. Sequência de execução

1. Auditar o app alvo e registrar o estado inicial.
2. Implementar a fatia no **backend** (migração → repositório → rota → regra).
3. Migrar e rodar os testes do backend.
4. Implementar a fatia no **frontend** consumindo `theme.css`/`shell.css` do Vision — não crie CSS local.
5. `validar` (17 regras `APLICOM_V1`), `typecheck`, `build`, `test`.
6. Atualizar documentação da fatia (`README.md`, `SPEC.md`) e o `PROTOCOLO_OPERACIONAL.md` se o estado mudou.
7. Registrar evidência e encerrar.

Para rodar a cadeia completa depois da mudança, use a skill `aplicom-cadeia-validacao`.

## 6. Critérios de fechamento

1. Escopo aprovado atendido.
2. Critérios de aceite avaliados.
3. Testes aplicáveis com evidência observada.
4. Riscos e limitações declarados.
5. Documentação atualizada.
6. Resultado registrado.
7. Nenhuma dúvida aberta dentro do escopo.

## 7. Armadilhas recorrentes

- Marcar capacidade `a_homologar` como implementada. Capacidade não homologada responde `403 CAPABILITY_NOT_PUBLISHED` **antes** de validar corpo, sem `executions` e sem mudança de estado.
- Criar integração fictícia (pagamento, frete, rastreio, IA) só para o teste passar.
- Esquecer `FORCE` na RLS: `ENABLE` sozinho não protege o dono da tabela.
- Copiar arquivo de outro app. AIDIA e ERLy foram escritos do zero; o padrão é esse.
- Aplicar migração de `email_outbox` pulando algum dos 12 bancos de aplicação (incluindo entregas e Clinic) ou o banco da Base AIDIA (`aplicom_aidia`). APLICOM CLINIC tem banco `aplicom_clinic` com role `clinic_app` sem `BYPASSRLS` e RLS `ENABLE`/`FORCE` por tenant.
- Deixar `TODO/FIXME/XXX/HACK`, `catch` vazio, cache `.vite` ou log temporário.

## 8. Evidência

Classifique cada afirmação como `VERIFICADO`, `DECLARADO`, `INFERIDO` ou `DESCONHECIDO`.
Nunca apresente inferência como fato. Nunca afirme execução sem ter executado.

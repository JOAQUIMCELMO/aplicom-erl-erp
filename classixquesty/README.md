# APLICOM CLASSIXQUESTY

- **Nome oficial:** APLICOM CLASSIXQUESTY
- **Família:** Serviços CLASSIX
- **Finalidade:** Pesquisas e formulários
- **Código de aplicativo:** `APLICOM_CLASSIXQUESTY`
- **Repositório:** `classixquesty/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo**. Não confundir com `aplicom-vision/`, que contém somente
design e layout. Formulários, perguntas, respostas, anonimato, prazos e relatórios
ficam em `backend/`; convites e notificações passam pelo APLICOM Core. Nenhum
fornecedor é acessado diretamente e nenhuma credencial existe no frontend.

## Fail-closed por homologação

`survey.create` e `notification.push` estão **a homologar** (D17). O backend usa
`capacidadeExecutavel()` da base e recusa `publish-external` e `remind` com
`403 CAPABILITY_NOT_PUBLISHED` **sem chamar o Core, sem gravar `executions` e sem
produzir efeito externo**. Não existe serviço externo de pesquisa, webhook ou
credencial de provedor. A única capacidade executada de fato é `email.send`, usada
para convites de participação (demo determinística do Core, não é envio real).

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Domínio, banco próprio, RLS, JWKS do Core e bloqueio das capacidades a homologar |
| `frontend/` | Telas com APLICOM Vision, login/MFA pelo Core e aviso de homologação |

## Regras de domínio implementadas

- Formulários são versionados a cada publicação, com snapshot das perguntas.
- Perguntas só podem ser alteradas enquanto o formulário está em rascunho.
- Convites usam `email.send` com idempotência por formulário e e-mail, registrando
  `execution_id`, `trace_id` e versão do conector devolvidos pelo Core.
- Uma submissão por participante: duplicata devolve `409 IDEMPOTENCY_CONFLICT`.
- Consentimento obrigatório e prazo são validados antes de gravar qualquer resposta.
- Pesquisa anônima armazena apenas hash do participante; nem o e-mail, nem o IP,
  nem o identificador aparecem em listagens ou relatórios.
- Relatório agrega por pergunta e aplica mínimo amostral de 5 para evitar
  reidentificação.
- Anonimização e exclusão seguem a política registrada pelo tenant (LGPD).

## Backend

Variáveis em `backend/.env.example`. Banco `aplicom_classixquesty`, role
`classixquesty_app` sem `BYPASSRLS` e tabela `classixquesty_schema_migrations`.

```bash
cd backend
npm install
npm run db:bootstrap   # uma vez, com CLASSIXQUESTY_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

## Frontend

Variáveis públicas em `frontend/.env.example`: `VITE_APLICOM_CORE_URL` e
`VITE_CLASSIXQUESTY_API_URL`. Nenhuma chave de cliente ou credencial de provedor
aparece no navegador.

```bash
cd frontend
npm install
npm run typecheck
npm run validar    # padrão APLICOM_V1 do APLICOM Vision
npm run build
npm test
```

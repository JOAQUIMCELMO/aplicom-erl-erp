# APLICOM ERLy

- **Nome oficial:** APLICOM ERLy
- **Família:** Inteligência artificial
- **Finalidade:** agente do ecossistema e manual de uso vivo
- **Código de aplicativo:** `APLICOM_ERLY`
- **Repositório:** `erly/`

Especificação completa: [`SPEC.md`](./SPEC.md).

O ERLy conversa com a pessoa, conhece o sistema inteiro e é o manual de uso do
ecossistema. Ele é um aplicativo externo ao APLICOM Core, com backend e banco
próprios. A capitalização do nome oficial (`ERLy`) é mantida exatamente como
informada; o código interno normalizado é `APLICOM_ERLY`.

## Como responde

**Consulta determinística (padrão recomendado e único modo ativo).** A base de
conhecimento é local e curada: mesma pergunta, mesma resposta, sempre com fonte
documental declarada. Se não há fundamento, o agente diz que não encontrou e
não inventa.

`ai.completion`, `embedding.create` e `moderation.check` continuam **a
homologar**. Suas rotas devolvem `403 CAPABILITY_NOT_PUBLISHED` em `onRequest`,
antes de corpo, autenticação, Core, execução ou mudança de estado. Nenhum
modelo é publicado e nenhuma credencial existe no navegador. O único efeito
externo é o relatório de avaliação via `email.send`, como demo determinística
do Core, com `execution_id` e `trace_id` registrados.

O pedido de homologação de `moderation.check` está em
[`DOSSIE_HOMOLOGACAO_ERL_MODERATION.md`](./DOSSIE_HOMOLOGACAO_ERL_MODERATION.md);
o procedimento da Admin ERL está em
[`../aplicom-aidia/HOMOLOGACAO_RUNBOOK.md`](../aplicom-aidia/HOMOLOGACAO_RUNBOOK.md).

O ERLy é o agente principal das 12 aplicações filhas (classixmail, classixpay, classixpresto, classixquesty, oficina, rcafacil, webnetshop, entregas, ERLy, IAVENDAI, CONVENS e Clinic). Em cada app, o espelho
conversacional é perfil/escopo configurado: o app consome somente a fatia
conversacional do ERLy, sem copiar, clonar, renomear ou importar código.
A AIDIA é a 6ª Base, de governança de IA; o Core
continua sendo o executor, guardião de segredos e fonte de custo.

O plano e a cota da AIDIA são tratados como metadado, observáveis em
`GET /api/v1/erly/metadado/plano-cota` com valores `null` e fonte declarada;
nenhum arquivo, módulo, rota ou dado da AIDIA é copiado, clonado, renomeado ou
lido diretamente.

Depois da revisão ERLy-1, toda entrada de texto é moderada antes de gravação,
toda saída é moderada antes de exibição, conversa encerrada não aceita mensagem
e resposta bloqueada não apresenta fonte. O contexto selecionado pelo tenant
entra na resposta com origem declarada. A idempotência de relatórios é atômica e
a chave segue formato fixo. A LGPD cobre conversas, mensagens, avaliações,
preferências e notificações, com exportação de dados. No navegador, erro de
login/MFA é visível, `401` retorna ao login e o card da resposta mostra o
`mensagem_id`.

## Estrutura

- `backend/` — API `/api/v1/erly`: conversas, manual, prompts, contexto,
  avaliação, moderação local, preferências, privacidade e relatórios. Banco
  `aplicom_erly`, role `erly_app` sem `BYPASSRLS`, RLS `ENABLE`/`FORCE`.
- `frontend/` — interface `APLICOM_V1`, com login/MFA pelo Core, conversa,
  manual, editor de prompts, contexto, avaliação e painel de homologação. Todo
  CSS vem do `@aplicom/vision`.

## Verificação local

```bash
cd backend
npm install && npm run build && npm test
node ../../aplicom-back/bin/validar.js drizzle

cd ../frontend
npm install && npm run typecheck && npm run build && npm run validar && npm test
```

Os testes usam o APLICOM Core e o banco de teste reais, em portas isoladas.
Nunca apontar as suítes para produção. A validação encadeada completa está
registrada no `README.md` da raiz.

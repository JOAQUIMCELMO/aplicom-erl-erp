# ERLy — frontend APLICOM_V1

Interface do agente do ecossistema: conversa com o manual oficial, editor de
prompts versionados, seleção de contexto do tenant, avaliação, privacidade e
painel de homologação. Toda aparência vem de `@aplicom/vision`; não há CSS
local, estilo inline, segredo, chamada externa ou integração com provedor.

## Execução

```bash
npm install
npm run typecheck
npm run build
npm run validar
npm test
```

A suíte usa o APLICOM Core e o backend do ERLy reais, em bancos isolados. As
credenciais determinísticas existem somente no processo de teste.

## Fronteira

- Login e MFA acontecem no Core; o navegador guarda apenas o token da pessoa.
  Erros de credencial e de código são exibidos na tela; um `401` encerra a
  sessão local e retorna ao login.
- As respostas vêm de consulta determinística à documentação oficial local,
  com fonte declarada e `mensagem_id` no card. Sem fundamento, o agente não
  inventa. O documento selecionado pelo tenant entra na resposta com origem;
  se a saída for bloqueada, nenhuma fonte é apresentada.
- A tela de contexto permite exportar os dados da pessoa; a tela de
  homologação mostra o metadado de plano e cota da AIDIA sem valores inventados.
- `ai.completion`, `embedding.create` e `moderation.check` são exibidos como a
  homologar; o botão de teste confirma o bloqueio `403` antes de corpo, Core,
  execução e estado.
- `email.send` é o único caminho de efeito externo, como demo determinística do
  Core, com `executionId` e rastro registrados.

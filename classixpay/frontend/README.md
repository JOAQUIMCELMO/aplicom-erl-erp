# Frontend do APLICOM CLASSIXPAY

Interface web do APLICOM CLASSIXPAY. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor,
não guarda segredo de cliente e **não coleta nem mostra dado de cartão**.

## Fronteira e homologação

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Cobranças, assinaturas, reembolsos, extratos, conciliação e disputas | `classixpay/backend/` |
| Autorização/captura, estorno e webhook de pagamento | APLICOM Core — **A HOMOLOGAR** |
| Execução de avisos por e-mail | APLICOM Core — `email.send`, demo determinística (echo) |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

**Aviso obrigatório e permanente em todas as telas:** `payment.charge`,
`payment.refund` e `payment.webhook_ingest` estão **A HOMOLOGAR**. Registrar uma
cobrança ou um reembolso não confirma pagamento nem executa estorno. A única
capacidade executada de verdade é `email.send`, uma demo determinística do Core
que devolve `execution_id` e `trace_id` — não é envio real de e-mail (D17).

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`APLICOM_CLASSIXPAY` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.classixpay.token`.

## Padrão pré-definido

`aplicom-vision.config.json` declara o uso observado:

```json
{ "padrao": "APLICOM_V1" }
```

O APLICOM Vision publica 17 regras específicas por detalhe (cor, contraste,
tipografia, espaçamento, componente, layout, acessibilidade e fronteira) e o
comando `npm run validar` informa se o frontend está **DENTRO DO PADRÃO**.
Somente `theme.css`, `color-studio.css` e `shell.css` do Vision são importados
por `src/main.ts`.

## COLOR STUDIO

O seletor do cabeçalho escolhe um dos 50 ambientes publicados e o modo claro ou
escuro. A escolha é salva pelo backend na preferência do usuário (ou do
aplicativo, para tokens de máquina) e reaplicada no próximo acesso. O frontend
apenas coloca `data-apc-ambiente` e `data-apc-modo` na casca do shell; as cores
vêm dos CSS publicados do Vision. Escolher **Padrão oficial** restaura o
`APLICOM_V1` original de `theme.css`, sem atributos de ambiente. O aviso de
homologação permanece visível em todas as telas.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixpay\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:55443'
$env:VITE_CLASSIXPAY_API_URL = 'http://127.0.0.1:55444'

npm run validar
npm run typecheck
npm run build
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: cobranças, assinaturas, reembolsos e disputas, com aviso de homologação;
2. Cobranças: listar, criar, tentar autorizar (bloqueio seguro) e enviar aviso por e-mail;
3. Assinaturas: listar, criar, pausar, cancelar e renovar com registro de eventos;
4. Reembolsos: listar, criar com validação local do valor e tentar autorizar (bloqueio);
5. Conciliação: cadastrar extratos, executar conciliação e listar revisões por divergência;
6. Disputas: listar e registrar contestação com responsável e prazo;
7. COLOR STUDIO: escolher ambiente e modo no cabeçalho e restaurar o padrão.

## Testes

- Unitários: HTTP, autenticação pelo Core, cliente da API, formatação, escape,
  renderização, aplicação no navegador (happy-dom), COLOR STUDIO, fronteira
  arquitetural (zero segredos e zero campos de cartão) e validação do padrão
  sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55443` e o
  backend do CLASSIXPAY na `55444`, faz login com MFA e executa a fatia vertical
  completa por HTTP. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz
  parte da suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_classixpay` e
exporte as variáveis do cluster de teste em `tests/setup.ts`. Os bancos usados
são os de teste do cluster isolado na porta `55432`: as rotinas de limpeza
truncam tabelas, **nunca** aponte a suíte para produção.

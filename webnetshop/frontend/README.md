# Frontend da WEBNETSHOP

Interface web da WEBNETSHOP. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não consulta transportadora,
gateway ou provedor de pagamento, não guarda segredo de máquina e **não coleta
credencial de cartão, chave de API, webhook ou token de fornecedor**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Catálogo, variantes, preços, carrinho, checkout, pedidos, devoluções e relatórios | `webnetshop/backend/` |
| `email.send` — confirmação do pedido (demo determinística do Core) | **Executado de verdade**, com `executionId` e `traceId` no pedido |
| `payment.charge` — cobrança do pedido | APLICOM Core — **A HOMOLOGAR** |
| `payment.refund` — estorno | APLICOM Core — **A HOMOLOGAR** |
| `shipping.quote` — cotação com transportadora | APLICOM Core — **A HOMOLOGAR** |
| Identidade pública e token da pessoa | Core (token) e Vision (padrão visual) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| CLASSIXPAY, APLICOM ENTREGAS, CLASSIXMAIL e CONVENS | Apenas metadado/capacidade via Core — nenhum import de código |
| Este pacote | Somente telas, eventos, formatação local de centavos e apresentação do que a API devolve |

**Aviso obrigatório e permanente em login, MFA, shell e todas as telas:**
`payment.charge`, `payment.refund` e `shipping.quote` estão **A HOMOLOGAR**.
**Nenhuma cobrança é realizada, nenhum estorno é emitido e nenhuma cotação externa
é consultada.** Somente `email.send` (demo determinística do Core, não envio real de
e-mail) é executado na confirmação do pedido. A interface tenta as três capacidades
em homologação apenas para mostrar o bloqueio seguro `403 CAPABILITY_NOT_PUBLISHED`
devolvido pelo backend; nenhum efeito externo acontece e nenhum detalhe técnico de
fornecedor é exibido. Pedidos permanecem `pending_payment`.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`WEBNETSHOP` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.webnetshop.token`. O identificador público do backend é
`/api/v1/webnetshop`. Nenhum campo de pagamento externo é coletado: a fronteira
`src/ui/checkout.ts` recusa explicitamente nomes como `cardNumber`, `cardToken` e
`clientSecret` antes de qualquer requisição.

## Padrão pré-definido

`aplicom-vision.config.json` declara o uso observado:

```json
{ "padrao": "APLICOM_V1" }
```

O APLICOM Vision publica 17 regras específicas por detalhe e o comando
`npm run validar` informa se o frontend está **DENTRO DO PADRÃO** (0 violações e
0 não verificáveis). Somente `theme.css`, `color-studio.css` e `shell.css` do
Vision são importados por `src/main.ts`.

## COLOR STUDIO

O seletor do cabeçalho escolhe um dos 50 ambientes publicados e o modo claro ou
escuro. A escolha é salva pelo backend na preferência do usuário e reaplicada no
próximo acesso; o escopo de aplicativo permanece apenas para compatibilidade com
tokens de máquina, não aceitos no login deste aplicativo. O frontend apenas coloca
`data-apc-ambiente` e `data-apc-modo` na casca do shell; as cores vêm dos CSS
publicados do Vision. Escolher **Padrão oficial** restaura o `APLICOM_V1`
original de `theme.css`, sem atributos de ambiente.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\webnetshop\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_WEBNETSHOP_API_URL = 'http://127.0.0.1:3009'

npm run validar
npm run typecheck
npm run build
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contadores de categorias, produtos, variantes e pedidos devolvidos
   pela API, com aviso de homologação;
2. Catálogo: categorias, rascunhos publicados de forma controlada, variantes com
   estoque, preços com vigência e opções de entrega cadastradas pelo próprio tenant;
3. Carrinho e checkout: carrinho por sessão, itens com preço recalculado no backend,
   chave de idempotência, pedido `pending_payment` e botões que exibem o bloqueio
   seguro de cobrança e cotação externa;
4. Pedidos e devoluções: detalhe do pedido com `executionId`/`traceId` do
   `email.send`, cancelamento com estoque compensatório, devolução aprovada e
   relatório de vendas; botão de estorno bloqueado;
5. Homologação: situação das capacidades, sem credenciais.

Nenhuma regra de catálogo, preço, estoque ou pagamento está no navegador: o frontend
apresenta formulários, formata centavos, confere a forma local dos campos e mostra
o que o backend devolveu.

## Testes

- Unitários (8 arquivos): autenticação pelo Core e sessão, cliente HTTP, cliente
  tipado, formatação, validação local de checkout/devolução, renderização,
  mensagens seguras e fronteira arquitetural (zero segredos, zero campos de
  credencial, zero CSS local e imports permitidos apenas do Vision/do próprio
  pacote).
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55467`
  e o backend da WEBNETSHOP na `55468`, faz login com MFA real e executa a fatia
  vertical completa por HTTP: publicação controlada, carrinho, checkout
  idempotente com `email.send`, bloqueios `403` sem `executions`, cancelamento,
  devolução aprovada, relatório e revogação após logout. Como `vite.config.ts`
  inclui `tests/**/*.test.ts`, o E2E faz parte da suíte padrão; para rodar somente
  os unitários use `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_webnetshop` e
configure o cluster de teste em `tests/setup.ts`. As rotinas de limpeza truncam
tabelas do cluster isolado na porta `55432`: **nunca** aponte a suíte para
produção. As credenciais determinísticas usadas no E2E existem somente no
processo de teste — nunca no navegador.

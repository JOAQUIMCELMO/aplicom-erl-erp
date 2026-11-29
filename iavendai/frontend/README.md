# Frontend do APLICOM IAVENDAI

Interface web do APLICOM IAVENDAI. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não consulta serviço
externo de extrato, fiscal ou bancário, não guarda segredo de máquina e **não
coleta nenhuma credencial de fornecedor, token bancário, chave de API ou dado
de cartão**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Contas, lançamentos, inventário, conciliação, fechamento e relatórios | `iavendai/backend/` |
| `email.send` — aviso de fechamento do período (demo determinística do Core) | **Executado de verdade**, com `executionId` e `traceId` registrados |
| `fiscal.document_process` — emissão documental | APLICOM Core — **A HOMOLOGAR** |
| `payment.charge` — cobrança de recebimentos | APLICOM Core — **A HOMOLOGAR** |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token da pessoa) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| CLASSIXPRESTO, OFICINA e CLASSIXPAY | Apenas metadado/capacidade via Core — nenhum import de código |
| Este pacote | Somente telas, eventos, formatação local de valores e apresentação do que a API devolve |

**Aviso obrigatório e permanente em login, MFA, shell e todas as telas:**
`fiscal.document_process` e `payment.charge` estão **A HOMOLOGAR**. **Nenhum
documento fiscal é emitido e nenhuma cobrança é realizada.** Somente `email.send`
(demo determinística do Core, não envio real de e-mail) é executado. A interface
tenta as duas capacidades em homologação apenas para mostrar o bloqueio seguro
`403 CAPABILITY_NOT_PUBLISHED` devolvido pelo backend; nenhum efeito externo
acontece e nenhum detalhe de fornecedor é exibido.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`APLICOM_IAVENDAI` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.iavendai.token`. O identificador público do backend é
`/api/v1/iavendai`.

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
cd 'D:\Aplicom\APLICOM ERL\iavendai\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_IAVENDAI_API_URL = 'http://127.0.0.1:3008'

npm run validar
npm run typecheck
npm run build
npm exec -- vitest run tests/unit
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contadores de contas, lançamentos, itens de estoque e períodos,
   com aviso de homologação;
2. Plano de contas e lançamentos: hierarquia, reclassificação com histórico,
   lançamento balanceado (débito = crédito), estorno por lançamento compensatório
   e erro seguro para lançamento desbalanceado;
3. Inventário e movimentações: itens, locais, saldo por item/local, entradas,
   saídas e transferências, com mensagem segura de saldo insuficiente;
4. Fechamento e conciliação: períodos com data de corte, bloqueio de lançamento
   retroativo, linhas de extrato registradas no backend, divergências com revisão
   humana, relatórios (balanço, DRE e fluxo de caixa) e `executionId`/`traceId`
   do aviso de fechamento;
5. Homologação: situação das capacidades, sem credenciais.

Nenhuma regra universal de contabilidade está no navegador: o frontend apenas
apresenta formulários, formata centavos, confere a igualdade débito/crédito e
mostra o que o backend devolveu.

## Testes

- Unitários (8 arquivos): formatação e máscara de valores, formulário de
  lançamento balanceado, renderização, sessão/token, cliente HTTP, mensagens
  seguras, ausência de credenciais no DOM e fronteira arquitetural (zero segredos,
  zero campos de credencial, zero CSS local e imports permitidos apenas do
  Vision/do próprio pacote).
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55463`
  e o backend do IAVENDAI na `55464`, faz login com MFA real e executa a fatia
  vertical completa por HTTP: organização e contas, reclassificação com
  histórico, lançamento balanceado e estorno, inventário sem saldo negativo,
  extrato com conciliação divergente revisada, fechamento com `email.send`
  (`executionId`/`traceId`), relatórios, bloqueios `403` sem efeito e revogação
  após logout. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz parte
  da suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_iavendai` e
configure o cluster de teste em `tests/setup.ts`. As rotinas de limpeza truncam
tabelas do cluster isolado na porta `55432`: **nunca** aponte a suíte para
produção. As credenciais determinísticas usadas no E2E existem somente no
processo de teste — nunca no navegador.

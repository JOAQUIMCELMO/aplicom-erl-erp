# Frontend da APLICOM ENTREGAS

Interface web da APLICOM ENTREGAS. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não consulta transportadora,
gateway ou provedor externo, não guarda segredo de máquina e **não coleta credencial
de cartão, chave de API, webhook ou token de rastreio**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Cobertura por CEP, opções locais, frota, rotas, entregas, checkpoints, comprovantes e relatórios | `entregas/backend/` |
| `email.send` — saída da rota e conclusão da entrega (demo determinística do Core) | **Executado de verdade**, com `executionId` e `traceId` na entrega |
| `shipping.quote` — cotação com transportadora | APLICOM Core — **A HOMOLOGAR** |
| `tracking.query` — rastreio externo | APLICOM Core — **A HOMOLOGAR** |
| Identidade pública e token da pessoa | Core (token) e Vision (padrão visual) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| WEBNETSHOP e CLASSIXMAIL | Apenas metadado/capacidade via Core — nenhum import de código |
| Este pacote | Somente telas, eventos, formatação local e apresentação do que a API devolve |

**Aviso obrigatório e permanente em login, MFA, shell e todas as telas:**
`shipping.quote` e `tracking.query` estão **A HOMOLOGAR**. **Nenhuma cotação com
transportadora é consultada e nenhum rastreio externo é efetuado.** Somente
`email.send` (demo determinística do Core, não envio real de e-mail) é executado
na saída da rota e na conclusão da entrega. A interface tenta as duas capacidades
em homologação apenas para mostrar o bloqueio seguro `403 CAPABILITY_NOT_PUBLISHED`
devolvido pelo backend; nenhum efeito externo acontece, nenhuma `execution` é
registrada e nenhum detalhe técnico de fornecedor é exibido. Nenhuma entrega é
marcada como paga e nenhum pedido de outro aplicativo é interpretado: a
referência externa permanece texto opaco.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`APLICOM_ENTREGAS` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.entregas.token`. O identificador público do backend é
`/api/v1/entregas`. Nenhum campo de fornecedor é coletado: a fronteira
`src/ui/validacao.ts` recusa explicitamente nomes como `apiKey`, `carrierToken`,
`trackingToken`, `providerUrl` e `webhookUrl` antes de qualquer requisição.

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
cd 'D:\Aplicom\APLICOM ERL\entregas\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_ENTREGAS_API_URL = 'http://127.0.0.1:3010'

npm run validar
npm run typecheck
npm run build
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contadores de zonas, opções locais, veículos, entregadores, rotas
   e entregas devolvidos pela API, relatório por período e aviso de homologação;
2. Cobertura e frota: zonas por prefixo de CEP, opções de entrega locais, veículos
   com conversão local de placa legada para Mercosul e entregadores;
3. Rotas: reserva de veículo e entregador por janela, paradas ordenadas, saída com
   aviso via `email.send` e cancelamento que libera as entregas;
4. Entregas: pedido idempotente com referência opaca, atribuição sem sobreposição,
   checkpoints append-only, comprovante com metadado no backend, conclusão com
   aviso via `email.send` e botões que exibem os bloqueios de cotação e rastreio
   externo;
5. Homologação: situação das capacidades, sem credenciais.

Nenhuma regra de logística, posição de parada, reserva de frota ou notificação está
no navegador: o frontend apresenta formulários, formata valores, confere a forma
local dos campos e mostra o que o backend devolveu.

## Testes

- Unitários (8 arquivos, 46 testes): autenticação pelo Core e sessão, cliente
  HTTP, cliente tipado, formatação, validação local, renderização, mensagens
  seguras e fronteira arquitetural (zero segredos, zero campos de credencial,
  zero CSS local e imports permitidos apenas do Vision/do próprio pacote).
- Integração (1 teste): `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta
  `55471` e o backend da APLICOM ENTREGAS na `55472`, faz login com MFA real e
  executa a fatia vertical completa por HTTP: cobertura local, frota, rota,
  entrega idempotente, atribuição, saída e conclusão com `email.send`, bloqueios
  `403` sem `executions`, replay sem efeito extra, relatório e revogação após
  logout. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz parte da
  suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_entregas` e
configure o cluster de teste em `tests/setup.ts`. As rotinas de limpeza truncam
tabelas do cluster isolado na porta `55432`: **nunca** aponte a suíte para
produção. As credenciais determinísticas usadas no E2E existem somente no
processo de teste — nunca no navegador.

# Frontend do APLICOM CONVENS

Interface web do APLICOM CONVENS. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor,
não guarda segredo de cliente e **não coleta nenhuma credencial de provedor**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Contatos, conversas, atendimento, catálogo e pedidos | `convens/backend/` |
| `email.send` — demo determinística do Core | **Executado de verdade**, com `execution_id` e `trace_id` |
| `whatsapp.send` — envio de mensagem externa | APLICOM Core — **A HOMOLOGAR** |
| `payment.charge` — cobrança | APLICOM Core — **A HOMOLOGAR** |
| Integração "tipo Bolten" | **A HOMOLOGAR** — sem documento oficial/autorização ERL |
| RCAFácil | Metadado declarativo (`oportunidadeRef`) na base, sem chamada ao outro app |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token da pessoa) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

**Aviso obrigatório e permanente em todas as telas:** `whatsapp.send`,
`payment.charge` e a integração "tipo Bolten" estão **A HOMOLOGAR**. Registrar
uma mensagem recebida ou um pedido **não** significa que mensagem externa foi
entregue nem que pagamento foi confirmado. A única capacidade executada de
verdade é `email.send`, uma demo determinística do Core que devolve
`execution_id` e `trace_id` — não é envio real de e-mail.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`APLICOM_CONVENS` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.convens.token`.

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
`whatsapp.send` e `payment.charge` A HOMOLOGAR permanece visível em todas as
telas.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\convens\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CONVENS_API_URL = 'http://127.0.0.1:3004'

npm run validar
npm run typecheck
npm run build
npm exec -- vitest run tests/unit
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contatos, conversas abertas, pedidos e itens de catálogo, com aviso de homologação;
2. Contatos: listar, criar com consentimento explícito, anonimizar (LGPD) e vincular oportunidade do RCAFácil como metadado;
3. Conversas: listar, abrir, atribuir, encerrar, eventos, tags, mensagem recebida, bloqueio do WhatsApp e aviso por e-mail;
4. Catálogo conversacional: listar, criar e alternar disponibilidade;
5. Pedidos via conversa: listar, criar com validação local de quantidade e bloqueio da cobrança;
6. Integrações: dependências declaradas e estado de homologação de cada capacidade;
7. COLOR STUDIO: escolher ambiente e modo no cabeçalho e restaurar o padrão.

## Testes

- Unitários: HTTP, autenticação pelo Core, cliente da API, formatação, escape,
  renderização, aplicação no navegador (happy-dom), COLOR STUDIO, fronteira
  arquitetural (zero segredos e zero campos de credencial de provedor) e
  validação do padrão sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55447` e o
  backend do CONVENS na `55448`, faz login com MFA e executa a fatia vertical
  completa por HTTP. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz
  parte da suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_convens` e
exporte as variáveis do cluster de teste em `tests/setup.ts`. Os bancos usados
são os de teste do cluster isolado na porta `55432`: as rotinas de limpeza
truncam tabelas, **nunca** aponte a suíte para produção.

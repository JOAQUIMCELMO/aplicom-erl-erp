# Frontend do APLICOM CLASSIXQUESTY

Interface web do APLICOM CLASSIXQUESTY. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor,
não guarda segredo de cliente e **não coleta nenhuma credencial de provedor**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Formulários, perguntas, respostas, anonimato, prazos e relatórios | `classixquesty/backend/` |
| `email.send` - convites (demo determinística do Core) | **Executado de verdade**, com `execution_id` e `trace_id` |
| `survey.create` - publicação externa de pesquisa | APLICOM Core - **A HOMOLOGAR** |
| `notification.push` - lembrete de prazo | APLICOM Core - **A HOMOLOGAR** |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token da pessoa) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

**Aviso obrigatório e permanente em todas as telas:** `survey.create` e
`notification.push` estão **A HOMOLOGAR**. Nenhuma publicação externa de
pesquisa é feita e nenhum lembrete push é realizado. A única capacidade
executada de verdade é `email.send`, uma demo determinística do Core usada
para convites, que devolve `execution_id` e `trace_id` - não é envio real de
e-mail.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código
público `APLICOM_CLASSIXQUESTY` para `/api/v1/auth/login`,
`/api/v1/auth/mfa/verify` e `/api/v1/auth/logout` do Core. A sessão guarda
apenas o token da pessoa em `aplicom.classixquesty.token`.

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
`APLICOM_V1` original de `theme.css`, sem atributos de ambiente.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixquesty\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXQUESTY_API_URL = 'http://127.0.0.1:3005'

npm run validar
npm run typecheck
npm run build
npm exec -- vitest run tests/unit
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: formulários, respostas e convites por e-mail, com aviso de homologação;
2. Formulários: listar, criar com anonimato/consentimento/prazo, gerenciar perguntas,
   publicar internamente, encerrar, convidar por e-mail e mostrar os bloqueios seguros;
3. Respostas: listar sem expor identidade em pesquisas anônimas, anonimizar e excluir (LGPD);
4. Relatórios: agregado por pergunta, mínimo amostral e nenhum dado de participante;
5. Homologação: `email.send` executável (demo determinística), `survey.create` e
   `notification.push` a homologar, sem credenciais.

## Testes

- Unitários: HTTP, autenticação pelo Core, cliente da API, formatação, escape,
  renderização, aplicação no navegador (happy-dom), fronteira arquitetural
  (zero segredos e zero campos de credencial de provedor) e validação do padrão
  sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55451` e o
  backend do CLASSIXQUESTY na `55452`, faz login com MFA e executa a fatia vertical
  completa por HTTP. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz
  parte da suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_classixquesty` e
exporte as variáveis do cluster de teste em `tests/setup.ts`. Os bancos usados
são os de teste do cluster isolado na porta `55432`: as rotinas de limpeza
truncam tabelas, **nunca** aponte a suíte para produção.

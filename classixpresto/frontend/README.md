# Frontend do APLICOM CLASSIXPRESTO

Interface web do APLICOM CLASSIXPRESTO. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor,
não guarda segredo de cliente e **não coleta nenhuma credencial fiscal, bancária
ou de cartão**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Políticas, despesas, adiantamentos, fechamentos e lotes contábeis | `classixpresto/backend/` |
| `email.send` - aviso de aprovação e rejeição (demo determinística do Core) | **Executado de verdade**, com `execution_id` e `trace_id` registrados |
| `fiscal.document_process` - processamento de comprovante | APLICOM Core - **A HOMOLOGAR** |
| `payment.refund` - reembolso de despesa aprovada | APLICOM Core - **A HOMOLOGAR** |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token da pessoa) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

**Aviso obrigatório e permanente em todas as telas:** `fiscal.document_process` e
`payment.refund` estão **A HOMOLOGAR**. **Nenhum documento foi validado e nenhum
reembolso foi realizado.** Somente aprovações e rejeições com notificação por
`email.send` (demo determinística do Core, não envio real de e-mail) são
executadas de verdade. A interface tenta as duas capacidades em homologação
apenas para mostrar o bloqueio seguro devolvido pelo backend; nenhum efeito
externo acontece e nenhum detalhe de fornecedor é exibido.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código
público `APLICOM_CLASSIXPRESTO` para `/api/v1/auth/login`,
`/api/v1/auth/mfa/verify` e `/api/v1/auth/logout` do Core. A sessão guarda
apenas o token da pessoa em `aplicom.classixpresto.token`.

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
cd 'D:\Aplicom\APLICOM ERL\classixpresto\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXPRESTO_API_URL = 'http://127.0.0.1:3006'

npm run validar
npm run typecheck
npm run build
npm exec -- vitest run tests/unit
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contadores devolvidos pela API, com aviso de homologação;
2. Políticas e despesas: alçada, registro, submissão, aprovação e rejeição com
   notificação, auditoria de eventos e bloqueios de documento/reembolso;
3. Adiantamentos e fechamento: saldo por colaborador, baixa na prestação de
   contas, encerramento e reabertura justificada;
4. Exportação contábil: lote agregado somente com despesas aprovadas do período
   e do tenant atual;
5. Homologação: situação das três capacidades, sem credenciais.

## Testes

- Unitários: HTTP, autenticação pelo Core, cliente da API, formatação, escape,
  renderização, aplicação no navegador (happy-dom), fronteira arquitetural
  (zero segredos e zero campos de credencial de provedor) e validação do padrão
  sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55455` e o
  backend do CLASSIXPRESTO na `55456`, faz login com MFA e executa a fatia vertical
  completa por HTTP. Como `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz
  parte da suíte padrão; para rodar somente os unitários use
  `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_classixpresto` e
exporte as variáveis do cluster de teste em `tests/setup.ts`. Os bancos usados
são os de teste do cluster isolado na porta `55432`: as rotinas de limpeza
truncam tabelas, **nunca** aponte a suíte para produção.

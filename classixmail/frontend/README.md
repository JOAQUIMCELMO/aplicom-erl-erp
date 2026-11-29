# Frontend do APLICOM CLASSIXMAIL

Interface web do APLICOM CLASSIXMAIL. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor
e não guarda segredo de cliente.

## Fronteira

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Caixas, domínios, templates, campanhas e preferências | `classixmail/backend/` |
| Envio efetivo e segredo do provedor | APLICOM Core |
| Tokens e padrão visual pré-definido | APLICOM Vision (tokens/classes) e Core (token) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

O navegador envia somente e-mail, senha, `tenant_id` e o código público
`APLICOM_CLASSIXMAIL` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. Nenhum segredo de cliente, chave de API ou
endereço de provedor aparece aqui. A sessão guarda apenas o token da pessoa em
`aplicom.classixmail.token`.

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
cd 'D:\Aplicom\APLICOM ERL\classixmail\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:55439'
$env:VITE_CLASSIXMAIL_API_URL = 'http://127.0.0.1:55440'

npm run validar
npm run typecheck
npm run build
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: caixas, domínios verificados, templates aprovados e campanhas enviadas;
2. Caixas: listar e criar;
3. Domínios: listar, cadastrar e verificar com responsável e evidência internos;
4. Templates: listar, criar e aprovar;
5. Campanhas: listar, criar com caixa, domínio, template aprovado e destinatários,
   agendar, enviar e consultar envios;
6. Destinatários: listar por campanha e marcar opt-out;
7. COLOR STUDIO: escolher ambiente e modo no cabeçalho e restaurar o padrão.

O envio é feito pelo backend do CLASSIXMAIL por meio da capacidade `email.send`
do Core e devolve `execution_id` e `trace_id`. É uma demo determinística (echo),
não é envio real de e-mail (D17).

## Testes

- Unitários: HTTP, autenticação pelo Core, cliente da API, formatação, escape,
  renderização, aplicação no navegador (happy-dom), COLOR STUDIO, fronteira
  arquitetural e validação do padrão sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55439` e o
  backend do CLASSIXMAIL na `55440`, faz login com MFA e executa a fatia vertical
  completa por HTTP.

A suíte padrão (`npm test`) executa os arquivos unitários e o E2E com Core e
backend reais. Antes de rodá-la, aplique as migrações do
banco `aplicom_classixmail` e exporte as variáveis do cluster de teste em
`tests/setup.ts`, que já aponta Core para 55439 e backend para 55440.

Os bancos usados são os de teste do cluster isolado na porta `55432`. As rotinas
de limpeza truncam tabelas: **nunca** aponte a suíte para produção.

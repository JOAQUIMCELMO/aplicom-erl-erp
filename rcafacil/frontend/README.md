# Frontend do APLICOM RCAFácil

Interface web do APLICOM RCAFácil. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não chama fornecedor
e não guarda segredo de cliente.

## Fronteira

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Regras de negócio, RLS e integração com o Core | `rcafacil/backend/` |
| Tokens e padrão visual pré-definido | APLICOM Vision (tokens/classes) e Core (token) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos e apresentação do que a API devolve |

O navegador envia somente e-mail, senha, `tenant_id` e o código público
`APLICOM_RCAFACIL` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. Nenhum `client_secret`, chave de API ou endereço
de provedor aparece aqui — nem em comentário executável, nem no `.env.example`.

## Padrão pré-definido

`aplicom-vision.config.json` declara o uso observado:

```json
{ "padrao": "APLICOM_V1" }
```

O APLICOM Vision publica 17 regras específicas por detalhe (cor, contraste,
tipografia, espaçamento, componente, layout, acessibilidade e fronteira) e o
comando `npm run validar` informa se o frontend está **DENTRO DO PADRÃO**.
O verificador lê `theme.css`, `color-studio.css` e `shell.css` a partir dos imports de `main.ts` e
resolve expressões como `${visual.card}`, `${layout.sections}`,
`${shellRegions.main}` e `${densities.confortavel}` em `render.ts`. Cores em
hex, RGB ou RGBA são comparadas por identidade, ignorando notação e alfa.
Violações obrigatórias encerram com código 1; recomendações apenas informam;
regras sem observação continuam listadas como não verificáveis, nunca presumidas
aprovadas.

## COLOR STUDIO

O seletor do cabeçalho escolhe um dos 50 ambientes publicados e o modo claro ou
escuro. A escolha é salva pelo backend na preferência do usuário (ou do
aplicativo, para tokens de máquina) e reaplicada no próximo acesso. O frontend
apenas coloca `data-apc-ambiente` e `data-apc-modo` na casca do shell; as cores
vêm dos CSS publicados do Vision. Escolher **Padrão oficial** restaura o
`APLICOM_V1` original de `theme.css`, sem atributos de ambiente.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\rcafacil\frontend'
npm install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:55433'
$env:VITE_RCAFACIL_API_URL = 'http://127.0.0.1:55434'

npm run validar
npm run typecheck
npm run build
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil:

```powershell
$npm = 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js'
node $npm install
node $npm run validar
```

## Telas

- Login pelo Core, com etapa de MFA quando habilitada;
- Visão geral com previsão ponderada e metas;
- Contatos com cadastro;
- Oportunidades com cadastro, detalhe, movimentação de etapa, atividades e
  propostas (criar, submeter, aprovar, rejeitar e enviar pelo Core);
- Metas e comissões;
- Seletor de ambiente visual do COLOR STUDIO, com restauração do padrão oficial.

O envio de proposta usa `email.send` do Core e devolve `execution_id` e
`trace_id`. É uma demo determinística (echo) — não é envio real de e-mail (D17).

## Testes

- Unitários: formatação, escape de HTML, renderização, cliente HTTP, cliente do
  Core, cliente do RCAFácil, aplicação no navegador (happy-dom), fronteira
  arquitetural (sem segredo, sem CSS local, APLICOM Vision sem negócio) e execução
  do validador do padrão sobre este diretório.
- E2E: sobe o Core real na porta `55435` e o backend do RCAFácil na `55436`, faz
  login com MFA e executa a fatia vertical completa por HTTP.

Os bancos usados são os de teste do cluster isolado na porta `55432`. As rotinas
de limpeza truncam tabelas: **nunca** aponte a suíte para produção.

Resultado obtido: **30/30 testes aprovados**, `typecheck` e `build` aprovados e
validação do padrão `APLICOM_V1` com **0 violações e 0 não verificáveis**. O
validador resolve os CSS importados por `main.ts` e as classes interpoladas em
`render.ts`; por isso cor e classes deixaram de ficar em aberto.

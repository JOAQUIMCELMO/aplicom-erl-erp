# AGENTS — @aplicom/vision (aplicom-vision)

## 1. Papel do pacote
Orquestrador de design e layout: tokens, classes, regras, padrão `APLICOM_V1`, CSS e validador.
Biblioteca/CLI; não contém regra de negócio, dado ou integração.

## 2. Fronteira
- Entra: tokens/visual/regras/padrão/validação, kit de composição, grid/shell, CSS (`design/*.css`, `layout/shell.css`), geradores e CLI `aplicom-vision-validar`, laboratório/auditoria.
- Não entra: lógica de domínio, chamadas de API, persistência, segredo, componente de app específico.

## 3. Comandos
Diretório: `D:\Aplicom\Aplicom ERL\aplicom-vision`
- `npm run build` — `tsc` + gera `theme.css` + gera `color-studio.css`.
- `npm test` — `vitest run`.
- `npm run validar` — `node bin/validar.js` (valida evidência do app conforme args).
- `npm run lab` — gera laboratório (`tools/gerar-lab.js`).
- `npm run auditar` — auditoria visual com baseline (`playwright`, canal chrome).
- `npm run auditar:ci` — auditoria sem baseline.

## 4. Armadilhas conhecidas
- `build` regenera CSS publicado; não editar blocos gerados manualmente sem rerodar geradores.
- `auditar`/`auditar:ci` dependem de Playwright/navegador (DESCONHECIDO se ambiente atual tem browser instalado).
- O validador lê evidência real (CSS importado, classes usadas); falso positivo/negativo geralmente vem da declaração de evidência do app consumidor.

## 5. Estado atual
- VERIFICADO (2026-12-15, nesta sessão): `npm test` => 8 arquivos, 59 testes, 59 passaram.
- VERIFICADO: `npm run build` e `npm run validar` passaram na validação consolidada anterior desta sessão.
- DECLARADO: versão do pacote `1.2.0`; padrão publicado `APLICOM_V1`; catálogo COLOR STUDIO v1.1.

Revisado em: 2026-12-15
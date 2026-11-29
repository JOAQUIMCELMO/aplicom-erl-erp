# Frontend do APLICOM OFICINA

Interface web do APLICOM OFICINA. **Toda aparência e layout vêm do APLICOM Vision.**
Este diretório não contém CSS próprio, não conhece tenant, não consulta serviço
externo de placa/frota/fornecedor, não guarda segredo de cliente e **não coleta
nenhuma credencial de placa, frota, fornecedor, fiscal, bancária ou de cartão**.

## Fronteira e homologação (D17)

| Item | Onde fica |
|---|---|
| Autenticação de pessoas, MFA e revogação | APLICOM Core |
| Placa canônica, histórico, OS, orçamento, agenda, estoque e inspeções | `oficina/backend/` |
| `email.send` — aviso de OS pronta (demo determinística do Core) | **Executado de verdade**, com `execution_id` e `trace_id` registrados |
| `vehicle.data_query` — consulta de placa/frota/fornecedor | APLICOM Core — **A HOMOLOGAR** |
| `fiscal.document_process` — documento fiscal | APLICOM Core — **A HOMOLOGAR** |
| Tokens e padrão visual pré-definido | APLICOM Vision (classes/CSS) e Core (token da pessoa) |
| Aparência, grid, shell e regras de conformidade | APLICOM Vision |
| Este pacote | Somente telas, eventos, formatação local da placa e apresentação do que a API devolve |

**Aviso obrigatório e permanente em login, MFA, shell e todas as telas:**
`vehicle.data_query` e `fiscal.document_process` estão **A HOMOLOGAR**. **Nenhum
dado de placa, frota ou fornecedor foi consultado e nenhum documento fiscal foi
processado.** Somente `email.send` (demo determinística do Core, não envio real
de e-mail) é executado. A interface tenta as duas capacidades em homologação
apenas para mostrar o bloqueio seguro `403 CAPABILITY_NOT_PUBLISHED` devolvido
pelo backend; nenhum efeito externo acontece e nenhum detalhe de fornecedor é
exibido. Fotos são apenas referências externas: não há upload, credencial ou
binário no navegador.

A normalização e a conversão locais da placa são funções puras de apresentação
(`ABC1234` → `ABC1C34`); quem valida, grava e resolve a vigência é o backend.

O navegador envia somente e-mail, senha da conta, `tenant_id` e o código público
`APLICOM_OFICINA` para `/api/v1/auth/login`, `/api/v1/auth/mfa/verify` e
`/api/v1/auth/logout` do Core. A sessão guarda apenas o token da pessoa em
`aplicom.oficina.token`.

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
escuro. A escolha é salva pelo backend na preferência do usuário de pessoa e
reaplicada no próximo acesso. O frontend apenas coloca `data-apc-ambiente` e
`data-apc-modo` na casca do shell; as cores vêm dos CSS publicados do Vision.
Escolher **Padrão oficial** restaura o `APLICOM_V1` original de `theme.css`, sem
atributos de ambiente.

## Executar

```powershell
cd 'D:\Aplicom\APLICOM ERL\oficina\frontend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install

# Somente URLs públicas; o projeto não carrega .env automaticamente
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_OFICINA_API_URL = 'http://127.0.0.1:3007'

npm run validar
npm run typecheck
npm run build
npm exec -- vitest run tests/unit
npm test
npm run dev
```

Nesta máquina o `npm` global está corrompido. Use o npm portátil indicado acima.

## Telas

1. Visão geral: contadores de veículos, OS abertas, agendamentos e peças em saldo
   baixo, com aviso de homologação;
2. Veículos e placas: cadastro, busca por placa antiga ou nova, histórico de
   vigência, conversão legada→Mercosul e conflito `PLATE_CONFLICT`;
3. Ordens de serviço: itens, orçamento aprovado, baixa de estoque, inspeções,
   conclusão com `execution_id`/`trace_id`, fechamento e eventos, com metadado
   contábil declarado para IAVENDAI via metadado/Core;
4. Agenda e boxes: criação e reserva sem sobreposição de horário;
5. Homologação: situação das capacidades, sem credenciais.

## Testes

- Unitários (38): placas, formulários, renderização, sessão/token, cliente HTTP,
  mensagens seguras, fronteira arquitetural (zero segredos, zero campos de
  credencial e zero CSS local) e validação do padrão sobre este diretório.
- Integração: `tests/e2e/fluxo-real.test.ts` sobe o Core real na porta `55459` e
  o backend da OFICINA na `55460`, faz login com MFA e executa a fatia vertical
  completa por HTTP: cadastro e conversão de placa, OS com peça e mão de obra,
  aprovação, estoque, agenda sem sobreposição, inspeção, conclusão com
  `execution_id`/`trace_id`, fechamento e bloqueios `403` sem efeito. Como
  `vite.config.ts` inclui `tests/**/*.test.ts`, o E2E faz parte da suíte padrão;
  para rodar somente os unitários use `npm exec -- vitest run tests/unit`.

Antes da suíte completa, aplique as migrações do banco `aplicom_oficina` e exporte
as variáveis do cluster de teste em `tests/setup.ts`. As rotinas de limpeza
truncam tabelas do cluster isolado na porta `55432`: **nunca** aponte a suíte
para produção.

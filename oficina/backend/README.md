# Backend APLICOM OFICINA

Fatia vertical de gestão de oficina: veículos com placa canônica, histórico de
vigência, ordens de serviço, orçamento aprovado, agenda por box, estoque de peças
e inspeções. Segue o padrão do backend do ERLPresto: TypeScript ESM NodeNext,
servidor HTTP nativo (`node:http`) sem framework externo, Drizzle sobre node-postgres, JWKS remoto do APLICOM Core, `zod` e erros
normalizados por `@aplicom/base`.

O prefixo HTTP é `/api/v1/oficina`; somente `/health` é público. Cada requisição
usa o tenant do JWT de pessoa. O banco é `aplicom_oficina`, com a role
`oficina_app` sem `BYPASSRLS` e RLS ENABLE/FORCE em todas as tabelas. A migração
`drizzle/0000_init.sql` é reexecutável e controlada por
`oficina_schema_migrations`.

## COLOR STUDIO

As rotas `/api/v1/oficina/visual-preferences` (GET, PUT e DELETE) leem e gravam
a preferência visual em `visual_preferences`. Nenhum estado entra no Vision ou
no Core: `tenant_id`, `app_id` e `subject_id` vêm sempre do token de pessoa.
A precedência é aplicativo > empresa > usuário > padrão oficial; escolher o
padrão remove os registros do sujeito. A migração
`drizzle/0001_preferencias_visuais.sql` aplica RLS ENABLE/FORCE e GRANT à role
`oficina_app`, no mesmo padrão fail-closed das demais tabelas.

## Placa: modelo real que circula no Mercosul

A placa Mercosul brasileira segue `LLLNLNN` (três letras, um número, uma letra,
dois números); a cinza legada é `LLLNNNN`. A conversão troca somente o segundo
número pela letra da tabela oficial `0→A, 1→B, …, 9→J` (`ABC1234` → `ABC1C34`).
A origem fica registrada com regra e data. Letras A–J na quinta posição indicam
placa convertida (com origem cinza derivada); K–Z são nativas, sem origem. Há
histórico com vigência, busca pela forma antiga ou nova, unicidade por tenant e
proibição de reaproveitamento. Nenhuma marca/modelo é inferido da placa e nenhum
serviço externo é consultado.

## Homologação (D17)

`vehicle.data_query` e `fiscal.document_process` estão **a homologar**. As rotas
`data-query` e `invoice` passam por `exigirHomologacao()` e devolvem sempre `403
CAPABILITY_NOT_PUBLISHED`, antes de validar parâmetros ou corpo, sem chamar o
Core, sem gravar `executions`, sem alterar status e sem efeito externo. A única
capacidade executada de verdade é `email.send` (demo determinística do Core),
usada para avisar que a OS está pronta, com chave idempotente
`oficina-os-<id>-ready` e `execution_id`/`trace_id` gravados na notificação.

Não há webhook, API fiscal, consulta de placa/frota/fornecedor, upload de imagem
nem credencial de provedor neste backend. Fotos de inspeção são apenas chaves
externas opacas. O vínculo contábil com IAVENDAI é somente metadado/capacidade
via Core, sem importar código de outro aplicativo.

## Comandos

```powershell
cd 'D:\Aplicom\APLICOM ERL\oficina\backend'
npm install
npm run db:bootstrap   # uma vez, com OFICINA_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test               # 12 testes E2E com Core real
```

Variáveis de ambiente: veja `.env.example`. Nesta máquina use o npm portátil;
as suítes usam somente o cluster isolado na porta `55432` e truncam tabelas:
**nunca** aponte para produção.

## Inventário de rotas

Rotas registradas no backend (prefixo do aplicativo omitido; `/health` é público).

| Método | Rota |
|---|---|
| DELETE | `/visual-preferences` |
| GET | `/bays` |
| GET | `/health` |
| GET | `/parts` |
| GET | `/service-orders/:id/events` |
| GET | `/service-orders/:id/notifications` |
| GET | `/service-orders/:id` |
| GET | `/service-orders` |
| GET | `/vehicles/:id/plates` |
| GET | `/vehicles/:id` |
| GET | `/vehicles` |
| GET | `/visual-preferences` |
| POST | `/bays` |
| POST | `/budgets/:id/approve` |
| POST | `/parts` |
| POST | `/service-orders/:id/appointments` |
| POST | `/service-orders/:id/budget` |
| POST | `/service-orders/:id/close` |
| POST | `/service-orders/:id/complete` |
| POST | `/service-orders/:id/inspections` |
| POST | `/service-orders/:id/invoice` |
| POST | `/service-orders/:id/items` |
| POST | `/service-orders/:id/start` |
| POST | `/service-orders` |
| POST | `/vehicles/:id/convert-plate` |
| POST | `/vehicles/:id/data-query` |
| POST | `/vehicles/:id/plates` |
| POST | `/vehicles` |
| PUT | `/visual-preferences` |

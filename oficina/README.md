# APLICOM OFICINA

- **Nome oficial:** APLICOM OFICINA
- **Família:** Gestão especializada
- **Finalidade:** Gestão de oficinas
- **Código de aplicativo:** `APLICOM_OFICINA`
- **Repositório:** `oficina/`
- **Pacotes:** `@aplicom/oficina-backend` e `@aplicom/oficina-frontend`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este aplicativo é externo ao APLICOM Core. Regras de oficina ficam em
`backend/`; a interface consome apenas `@aplicom/vision`; capacidades
universais passam pelo Core via `@aplicom/base`. Nenhum fornecedor é acessado
diretamente e nenhuma credencial existe no navegador.

## Domínio implementado

- Veículos com placa canônica, histórico de vigência e busca por qualquer placa
  antiga ou nova.
- Ordens de serviço com diagnóstico, itens de peça/mão de obra, orçamento com
  aprovação registrada, execução, conclusão e fechamento.
- Agenda por box e equipe sem sobreposição de horário.
- Estoque de peças com baixa atômica e bloqueio de OS sem saldo.
- Inspeções de entrada/saída com checklist e referências de foto fora do
  navegador — nenhum upload, credencial ou binário é inventado.
- Aviso de OS pronta exclusivamente por `email.send` (demo determinística do
  Core), com `execution_id` e `trace_id` registrados.

## Placa: modelo real que circula no bloco

O padrão Mercosul brasileiro é `LLLNLNN`: três letras, um número, uma letra e
dois números. A placa cinza legada é `LLLNNNN`. Na conversão, somente o segundo
número é trocado pela letra da tabela oficial `0→A, 1→B, …, 9→J`:
`ABC1234` → `ABC1C34`. A placa anterior permanece cadastrada e a busca aceita
as duas formas. As letras A–J na quinta posição ocorrem em placas convertidas e
têm origem cinza derivada e registrada; K–Z são combinações nativas, sem
origem. A placa nunca é usada para inferir marca ou modelo.

`vehicle.data_query` e `fiscal.document_process` continuam **a homologar**: as
rotas correspondentes devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar
corpo, sem chamar o Core, sem gravar `executions` e sem alterar status. Nenhuma
consulta externa de placa, frota ou fornecedor sai do aplicativo.

## Execução

Cluster PostgreSQL isolado na porta `55432`. Banco `aplicom_oficina`, role
`oficina_app` sem `BYPASSRLS`. Portas de teste: Core `55457`/`55459`, backend
`55460`; o backend de testes E2E usa a porta `3007`.

```powershell
# backend
cd oficina\backend
npm install
npm run db:bootstrap
npm run db:migrate
npm run build
npm test

# frontend
cd oficina\frontend
npm install
npm run validar
npm run typecheck
npm run build
npm test
```

As suítes truncam tabelas e usam apenas o cluster isolado. **Nunca** aponte
para produção. Detalhes completos em [`../GUIA_EXECUCAO.md`](../GUIA_EXECUCAO.md).

# APLICOM RCAFácil

- **Nome oficial:** APLICOM RCAFácil
- **Família:** Gestão comercial
- **Finalidade:** CRM e força de vendas
- **Código de aplicativo:** `APLICOM_RCAFACIL`
- **Repositório:** `rcafacil/`

Especificação completa: [`SPEC.md`](./SPEC.md).
Backend implementado: [`backend/README.md`](./backend/README.md).
Frontend implementado: [`frontend/README.md`](./frontend/README.md).

O APLICOM Core usa este aplicativo como identificador de credencial nos testes
da Fase 1. As regras de negócio ficam em `backend/` e não no Core.

O backend já implementa contatos, funil, atividades, propostas com aprovação
interna, metas, comissões e previsão, com RLS por tenant. O envio de e-mail é
sempre solicitado ao Core via `email.send`; nenhum fornecedor é acessado
diretamente e nenhuma credencial existe no frontend.

O frontend usa somente o APLICOM Vision para aparência e layout e valida o padrão
pré-definido `APLICOM_V1` com `npm run validar`. O login é feito pelo Core,
inclusive MFA; nenhuma chave de API, segredo de cliente ou endereço de provedor
existe no navegador.

Aliases preservados somente para migração: `APLICOM_RCA`, `rca/`, banco
`aplicom_rca`, role `rca_app`, tabela `rca_schema_migrations` e credencial
`rca.empresa-a`. O catálogo, pacotes, rotas, variáveis e documentação usam os
nomes canônicos `APLICOM RCAFácil`, `APLICOM_RCAFACIL` e `rcafacil/`.

O conector de e-mail do Core é uma demo determinística (echo). Nenhuma
integração real de e-mail está implementada ou apresentada como disponível.

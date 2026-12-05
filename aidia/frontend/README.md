# APLICOM AIDIA — frontend da fatia AIDIA-1

Padrão obrigatório: `APLICOM_V1`. Todo design e layout vêm de `@aplicom/vision`; este pacote não define CSS local, não usa `style=` e não introduz classes fora do conjunto publicado `cm-*`.

## Fronteira

- Login e MFA são feitos no APLICOM Core. O token fica em `sessionStorage`; nenhuma credencial de provedor ou de máquina vive no navegador.
- O cliente HTTP consome somente `/api/v1/aidia`.
- Telas: catálogo de planos, painel de consumo, FinOps, Evals, Limites, Homologação e Protocolos.
- A aba Protocolos exibe os cinco códigos de controle (`OBDC` → `EEEE`) com `OBDC` destacado como regra primária e o modo `STANDBY_FIRST`; a listagem vem de `GET /api/v1/aidia/protocolos`.
- Capacidades a homologar aparecem como bloqueadas. Nenhum modelo é apresentado como disponível sem homologação ERL.
- Custos são exibidos exatamente como devolvidos pelo Core; quando ausentes, a tela mostra “não informado pelo Core”.
- Nenhuma chamada externa, nenhum catálogo de terceiros e nenhuma chave de IA.

## Configuração pública

`window.__APLICOM_AIDIA__` pode declarar `coreUrl` e `aidiaUrl`. São apenas endereços; não há segredos nessa configuração.

## Verificação

```powershell
npm run build
npm test
npm run validar
```

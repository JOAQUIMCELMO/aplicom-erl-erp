# APLICOM Fiscaly

Base de **norma fiscal** (6 Base). Não é aplicação filha: não tem tenant, banco, HTTP,
credencial, transmissão à SEFAZ nem interface.

| Item | Valor |
|---|---|
| Pacote | `@aplicom/fiscaly` |
| Papel | catálogos versionados, domínios fechados, aritmética fiscal e validação determinística |
| Consome | `@aplicom/base` (opcional) |
| Destina-se a | aplicativos fiscais (NF-e, NFC-e, CT-e, relatórios fiscais) |

## Fronteira

Entra: nome de campo, tipo, rótulo, domínio fechado, versão de estrutura,
regra de formato/faixa, aritmética decimal.

Não entra: alíquota vigente de tenant, CST/cClassTrib sem fonte oficial,
certificado, senha, CSC, URL de SEFAZ, layout de tela, persistência.

## Estrutura

```
catalogo/
  versoes.json        versão da estrutura e o que está fora da entrega
  grupos.json         14 grupos da reforma, com campos e tipos
  dominios.json       9 domínios fechados observados no app
  normalizacoes.json  nomes canônicos x nomes legados
src/
  decimal.js          centavos em BigInt, half-up explícito, sem float
  carregar.js         leitura e acesso ao catálogo (fail-closed)
  validar.js          formato, faixa, domínio e integridade do catálogo
bin/
  validar.js          `npm run validar`
tests/                `npm test` (node --test, sem dependências)
```

## Uso

```json
"dependencies": { "@aplicom/fiscaly": "file:../../aplicom-fiscaly" }
```

```js
import {
  obterGrupo,
  validarGrupo,
  rotuloDoCodigo,
  aplicarPercentual,
  somarValores
} from '@aplicom/fiscaly';

const { ok, erros } = validarGrupo('ibsUf', {
  cst: '01',
  valorBaseCalculo: '1000.00',
  aliquota: '0.1000',
  valor: '1.00'
}, { exigirTodos: false });

rotuloDoCodigo('tipoEnte', '3');            // "Distrito Federal"
aplicarPercentual('1000.00', '18');         // "180.00"
somarValores(['0.10', '0.20']);             // "0.30"
obterGrupo('ibsZfm').campos.length;         // 2
```

`number` é recusado em valor monetário e percentual: a API só aceita string
decimal. Isso é intencional — impede erro de ponto flutuante em valor fiscal.

## Status do catálogo

`catalogo/versoes.json` declara `homologado: false`. Esta versão entrega
**estrutura**, não tabela oficial:

- incluído: grupos, campos, tipos, rótulos, domínios fechados, normalizações;
- ausente: CST, `cClassTrib`, CFOP, NCM, alíquotas vigentes e regras de transição;
- cada valor ausente exige NT/schema com fonte e versão antes de entrar.

Campo `cst` e `codigoClassificacaoTributaria` são `codigo` sem domínio: o
validador confere formato, não pertinência, porque a tabela oficial ainda não
foi embarcada. Quando entrar, ganha domínio e passa a falhar fechado.

## Comandos

```powershell
# a partir da raiz do ecossistema
cd aplicom-fiscaly
node --test
node bin/validar.js
```

Sem `npm install`: o pacote não tem dependências.

## Versionamento

- `versao` do catálogo e `version` do pacote são publicados juntos.
- Adicionar grupo/campo/valor de domínio: minor.
- Renomear ou remover: major, com entrada em `normalizacoes.json` quando vier
  de nome legado.
- Mudança em valor normativo exige nova entrada em `versoes.json` com fonte,
  data e vigência — nunca edição silenciosa.

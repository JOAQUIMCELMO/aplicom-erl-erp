# SPEC — APLICOM Fiscaly

Contrato normativo do componente fiscal da Base. Vale para todo consumidor; nenhuma
regra aqui depende de aplicativo, tenant ou fornecedor.

## 1. Propósito

Fornecer a camada fiscal comum do ecossistema: vocabulário de campos, domínios
fechados, versões de estrutura, aritmética decimal e validação determinística.
O Fiscaly descreve **o que** um campo fiscal é; não decide **quanto** uma empresa
deve pagar.

## 2. Não objetivos

- Emitir, assinar ou transmitir documento fiscal.
- Guardar certificado, senha, CSC, token ou URL de SEFAZ.
- Persistir dado de tenant ou manter estado.
- Definir alíquota, CST, `cClassTrib`, CFOP ou NCM sem fonte oficial.
- Desenhar tela ou definir fluxo de usuário.
- Chamar rede, banco ou serviço externo.

Se uma necessidade exigir qualquer item acima, ela pertence a outro ponto:
execução e segredo no `aplicom-core`, dado no `aplicom-back`, tela no
`aplicom-vision`, configuração do tenant no backend do aplicativo.

## 3. Invariantes

1. **Sem tenant.** Nenhum campo, função ou arquivo recebe `tenant_id`.
2. **Sem segredo.** Nenhuma credencial, nem em teste, nem em exemplo.
3. **Sem rede.** O pacote não importa `http`, `fetch`, driver ou SDK.
4. **Sem float.** Valor monetário e percentual trafegam como string decimal e
   são calculados em BigInt. `number` é erro `VALOR_NAO_TEXTO`.
5. **Fail-closed.** Grupo, campo, domínio ou código desconhecido gera
   `ErroFiscal`; nada é ignorado ou assume default.
6. **Fonte obrigatória para valor normativo.** Nenhum código oficial entra sem
   NT/schema, versão e vigência em `catalogo/versoes.json`.
7. **Direção única.** Aplicativo → Fiscaly → Base. Fiscaly nunca importa
   aplicativo; Base nunca importa Fiscaly.
8. **Estrutura separada de valor.** `homologado: false` marca catálogo
   estrutural. Consumidor não pode tratar estrutura como tabela oficial.
9. **Normalização explícita.** Nome legado só é aceito via
   `catalogo/normalizacoes.json`, com `de`, `para` e motivo.
10. **Determinismo.** Mesma entrada produz mesma saída; sem relógio, aleatório,
    cache externo ou ordem implícita.

## 4. Modelo de dados

### 4.1. Grupo

```json
{
  "id": "ibsUf",
  "rotulo": "IBS — UF",
  "nivel": "item",
  "campos": []
}
```

- `id`: camelCase, único, estável.
- `nivel`: `item` (por linha do documento) ou `cabecalho` (por documento).
- `rotulo`: texto em português, sem abreviação obscura.

### 4.2. Campo

```json
{
  "nome": "aliquota",
  "coluna": "aliquota",
  "rotulo": "Alíquota",
  "tipo": "percentual",
  "dominio": "opcional"
}
```

Tipos:

| Tipo | Entrada | Validação | Normalização |
|---|---|---|---|
| `codigo` | string | não vazia; pertence ao domínio quando declarado | `trim` |
| `texto` | string | tipo string | — |
| `inteiro` | string de dígitos ou inteiro seguro ≥ 0 | sem sinal, sem fração | `number` |
| `quantidade` | string decimal | até 4 casas, não negativa | string canônica |
| `percentual` | string decimal | 0–100, até 4 casas | BigInt em 1/10000 |
| `valor` | string decimal | até 2 casas | BigInt em centavos |

### 4.3. Domínio

```json
{
  "id": "tipoEnte",
  "rotulo": "Compra governamental — tipo de ente",
  "valores": [{ "codigo": "1", "rotulo": "União" }]
}
```

Domínio fechado não aceita código fora da lista. Domínio não pode ser vazio.
Rótulo é dado de apresentação; o contrato é o `codigo`.

## 5. Aritmética fiscal

- `centavosDe("1234.56")` → `123456n`.
- `formatarCentavos(123456n)` → `"1234.56"`.
- `somarValores(["0.10","0.20"])` → `"0.30"`.
- `aplicarPercentual("100.00","18")` → `"18.00"`.
- Arredondamento: `half-up`, metade para longe do zero, aplicado uma vez ao
  final do cálculo.
- Percentual aceita até 4 casas; acima de 100 é `PERCENTUAL_FORA_DA_FAIXA` e
  fora do formato é `VALOR_INVALIDO`.
- Quantidade aceita até 4 casas e não é dinheiro: não é convertida em centavos.

## 6. Validação

`validarGrupo(grupoId, dados, { exigirTodos })` devolve `{ ok, erros }` com
`campo`, `codigo` e `mensagem`. Nunca lança para dado inválido; lança apenas
para programação inválida (ex.: catálogo corrompido).

`validarCatalogo()` verifica integridade estrutural: versões coerentes, ids
únicos, tipos válidos, domínios existentes, normalizações apontando para campo
real. Ele **não** valida valor fiscal.

## 7. Versão e compatibilidade

- `version` do pacote e `versao` do catálogo são publicados juntos.
- Minor: novo grupo, novo campo, novo valor de domínio.
- Major: renomear, remover, mudar tipo ou significado de campo.
- Toda mudança normativa registra fonte, data e vigência; não existe edição
  silenciosa de tabela.

## 8. Fatias

| Fatia | Entrega | Estado |
|---|---|---|
| FISCALY-1 | estrutura dos grupos da reforma, domínios observados, decimal, validador | entregue, estrutural |
| FISCALY-2 | CST e `cClassTrib` com NT/schema e vigência | bloqueada por fonte |
| FISCALY-3 | CFOP e NCM com tabela oficial versionada | bloqueada por fonte |
| FISCALY-4 | regras de transição por ano e cenário | depende de FISCALY-2/3 |
| FISCALY-5 | integração com backend fiscal e Core (sem mover segredo) | depende do aplicativo |

Bloqueio por fonte não é bloqueio técnico: é regra de integridade. Valor fiscal
sem NT/schema verificável não entra, mesmo que “pareça correto”.

## 9. Análise de impacto da adoção (14/12/2026)

| Ponto | Efeito | Ajuste |
|---|---|---|
| Registro da Base (na adoção: 4 → 5; hoje 6 Base) | `COMPONENTES_BASE` passou de 4 para 5 | `aplicom/src/motor/base.ts`: tipo `norma_fiscal` + entrada `APLICOM_FISCALY` |
| Teste da base | lista fixa de nomes quebraria | `aplicom/tests/motor.test.ts` atualizado |
| Documentação da base | tabela e texto citavam 3 componentes da Base | `aplicom/README.md` e `aplicom/SPEC.md` |
| Documentação raiz | tabela, seção e ordem de pacotes | `README.md`, `PROTOCOLO_OPERACIONAL.md` (D21), `GUIA_EXECUCAO.md` |
| Skills do ecossistema | catálogo e escopo de commit | `aplicom-fatia-saas` (SKILL e `references/catalogo.md`), `aplicom-publicacao`, `aplicom-cadeia-validacao` |
| ERLy | manual vivo e lista de fontes não conheciam o Fiscaly | `erly/backend/src/core/conhecimento.ts` e `erly/frontend/src/ui/render.ts` |
| CI | nenhum gate para o pacote | `.github/workflows/fiscaly.yml` (`node --test` + validador) |
| Aplicativos | nenhum consome Fiscaly ainda | nenhuma dependência, lockfile ou import alterado |
| Banco, portas, RLS | pacote não tem banco nem runtime | nenhum efeito |
| Vision | Fiscaly não publica CSS nem componente | nenhum efeito no validador visual |

Evidência de não regressão: `@aplicom/base` 26/26 e `tsc --noEmit` limpo;
ERLy backend 7/7 e frontend 12/12 nos testes afetados; Fiscaly 28/28 e catálogo
válido; validador do Back sem alteração.

Reversão: remover `aplicom-fiscaly/` e `.github/workflows/fiscaly.yml`, reverter
as entradas de registro nos arquivos acima. Nenhum dado, migração ou contrato
público é afetado.

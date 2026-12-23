# Decisão Executiva: Gap Item 3 - Gestão de Chaves de Criptografia

## Contexto
Item 3 da IVAD - Gestão de chaves de criptografia para dados sensíveis do ERP iavendai.

## Decisão
Definir provedor de criptografia para dados sensíveis (dados de empresas, faturamento, informações cadastrais).

## Opções Analisadas

### Opção A: secret-provider do Core (RECOMENDADO)
- **Vantagens**: Zero custo operacional, já integrado à arquitetura existente, conformidade com AGENTS.md:26
- **Desvantagens**: Chaves ficam no ambiente Core, não "externo"
- **Decisão**: **ADOTAR** - Aproveitar provedor já existente do ecossistema Aplicom

### Opção B: AWS KMS
- **Vantagens**: Alta disponibilidade, auditoria nativa, compliance LGPD
- **Desvantagens**: Custo por operação, dependência de provedor externo
- **Decisão**: **NÃO ADOTAR** (a menos que empresa já use AWS)

### Opção C: Azure Key Vault
- **Vantagens**: Similar a AWS KMS
- **Desvantagens**: Custo, dependência de ecossistema Microsoft
- **Decisão**: **NÃO ADOTAR** (a menos que empresa já use Azure)

## Decisão Final
Adotar **secret-provider.ts do Core** como provedor oficial de criptografia do iavendai.

## Rastreabilidade IVAD
- Gap: Item 3 [ALTA]
- Fonte: AGENTS.md:26, SPEC.md - iavendai
- Decisão: Adotar secret-provider do Core
- Conformidade: AGENTS.md:26 (segredos nunca em .env versionado)

## Responsável
Arquitetura + Time Core

## Prazo
Imediato (já implementado na estrutura de arquivos)

## Documentos Relacionados
- `oficina/docs/cripografia/decisao-provedor.md` (oficina)
- `iavendai/docs/decisao-criptografia.md` (iavendai)
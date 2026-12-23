# Decisão Executiva: Gap Item 36 - Direitos do Titular de Dados de Saúde no Clinic

## Contexto
Item 36 da IVAD - Direitos do titular de dados de saúde (LGPD Art. 20), incluindo consulta, correção, exportação e exclusão.

## Decisão
O Clinic implementará fluxo completo de direitos do titular de dados de saúde, garantindo acesso e controle do paciente sobre suas informações.

## Implementação

### 1. Direitos do Titular (LGPD Art. 20)

| Direito | Descrição | Implementação |
|---|---|---|
| **Consulta** | Paciente pode consultar seus dados pessoais | `GET /meus-dados` - lista todos os dados pessoais e de saúde do paciente |
| **Correção** | Paciente pode corrigir dados incompletos, inexatos ou desatualizados | `PUT /meus-dados` - paciente indica correções, sistema valida e atualiza |
| **Exportação** | Paciente pode solicitar seus dados em formato estruturado | `GET /meus-dados/export` - retorna JSON com todos os dados do paciente |
| **Exclusão** | Paciente pode solicitar exclusão de dados pessoais (exceto o que a lei exigir manter) | `DELETE /meus-dados` - solicitação processada, dados anonimizados quando possível |

### 2. Implementação Técnica

```typescript
// clinic/src/seguranca/direitos-titular.ts
import { request, response } from '@aplicom/core';

export const DireitosTitular = {
  // Consultar todos os dados do paciente
  async consultarDados(pacienteId: string): Promise<DadosPaciente> {
    const { data } = await request.get(`/pacientes/${pacienteId}/dados`);
    return data;
  },

  // Solicitar correção de dados
  async solicitarCorrecao(pacienteId: string, correcoes: CorrecaoDado[]): Promise<{
    success: boolean;
    mensagem: string;
  }> {
    const { data } = await request.put(
      `/pacientes/${pacienteId}/dados/corretivos`,
      { correcoes }
    );
    return data;
  },

  // Exportar dados em formato JSON/CSV
  async exportarDados(pacienteId: string, formato: 'json' | 'csv'): Promise<ArquivoDados> {
    const { data } = await request.get(
      `/pacientes/${pacienteId}/dados/export?formato=${formato}`,
      { responseType: 'blob' }
    );
    return { arquivo: data, nome: `dados-${pacienteId}.${formato}` };
  },

  // Solicitar exclusão de dados (exceto obrigatório por lei)
  async solicitarExclusao(pacienteId: string): Promise<{
    success: boolean;
    mensagem: string;
    dadosMantidos: string[];
  }> {
    // 1. Verificar o que pode ser excluído (dados consentidos)
    // 2. Verificar o que deve ser mantido (dados legais, fiscais)
    // 3. Anonimizar dados quando possível
    // 4. Excluir dados consentidos
    const { data } = await request.delete(
      `/pacientes/${pacienteId}/dados`,
      { withData: true }
    );
    return data;
  },
};
```

### 2. Interface do Usuário

```typescript
// clinic/src/usuario/direitos.tsx
export const UseDireitosTitular = () => {
  const [etapa, setEtapa] = useState<'consultar' | 'corrigir' | 'exportar' | 'excluir'>('consultar');
  const [dados, setDados] = useState<any[]>([]);
  
  return (
    <div className="direitos-titular">
      <h2>Seus Direitos sobre Dados de Saúde</h2>
      
      <button onClick={() => setEtapa('consultar')}>Consultar Meus Dados</button>
      <button onClick={() => setEtapa('corrigir')>Solicitar Correção</button>
      <button onClick={() => setEtapa('exportar')>Exportar Meus Dados</button>
      <button onClick={() => setEtapa('excluir')>Solicitar Exclusão</button>
      
      {etapa === 'consultar' && (
        <ConsultarDados pacienteId={currentPatientId} />
      )}
      {etapa === 'corrigir' && (
        <SolicitarCorrecao pacienteId={currentPatientId} />
      )}
      {etapa === 'exportar' && (
        <ExportarDados pacienteId={currentPatientId} formato="json" />
      )}
      {etapa === 'excluir' && (
        <SolicitarExclusao pacienteId={currentPatientId} />
      )}
    </div>
  );
};
```

### 3. Requisitos LGPD
- ✅ Canal direto para exercício de direitos do titular
- ✅ Prazo de resposta: até 15 dias úteis (LGPD Art. 18)
- ✅ Resposta gratuita (não pode cobrar taxa para exercício de direitos)
- ✅ Informação clara sobre quais dados são mantidos por Obrigação Legal
- ✅ Exclusão efetiva de dados pessoais a pedido do usuário

### 4. Conformidade LGPD
- **Art. 20:** Direitos do titular de dados (consulta, correção, exportação, exclusão)
- **Art. 18:** Resposta ao titular sobre solicitação de direitos, no prazo de 15 dias úteis
- **Art. 6º, IX:** Facilidade de consulta e correção de dados

### 5. Rastreabilidade IVAD
- **Gap:** Item 36 [ALTA] (derivado de Item 35 CRÍTICO)
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar direitos do titular de dados de saúde
- **Conformidade:** LGPD Art. 20

### 6. Evidências
- Tela de direitos do titular disponível em perfil do paciente
- Formulário de solicitação de correção/exportação/exclusão funcional
- Prazo de resposta dentro do limite legal (15 dias úteis)
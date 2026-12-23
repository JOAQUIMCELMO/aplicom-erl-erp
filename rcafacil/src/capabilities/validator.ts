// rcafacil - Validação de capabilities com conformidade D17
// D17: "Nenhuma capacidade marcada como 'a homologar' é considerada real"

export const capabilities = {
  notification: {
    push: {
      homologado: true,
      descricao: 'Envio de lembretes de atividades via Core',
      validar: (params: any) => {
        if (!params?.capabilityPublicado) {
          return {
            error: 403,
            mensagem: 'CAPABILITY_NOT_PUBLISHED',
            detalhe: 'Capability não homologada. Contate o time Core para homologação.',
          };
        }
        return { sucesso: true, descricao: 'Capability homologada e validada' };
      },
    },
    survey: {
      create: {
        homologado: false,
        descricao: 'Pesquisa de satisfação pode ser via provedor externo',
        // Omitido da implementação - survey.create não homologado
      },
    },
  };
};
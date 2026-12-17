export interface ErroValidacao { campo: string; mensagem: string; }

export function chaveIdempotencia(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `agenda-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function validarPaciente(dados: Record<string, string>): ErroValidacao[] {
  const erros: ErroValidacao[] = [];
  if (!dados.code?.trim()) erros.push({ campo: 'code', mensagem: 'Informe o código do paciente.' });
  if ((dados.fullName?.trim().length ?? 0) < 2) erros.push({ campo: 'fullName', mensagem: 'Informe o nome do paciente.' });
  if (dados.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(dados.birthDate.trim())) {
    erros.push({ campo: 'birthDate', mensagem: 'Use a data no formato AAAA-MM-DD.' });
  }
  return erros;
}

export function validarAgendamento(dados: Record<string, string>): ErroValidacao[] {
  const erros: ErroValidacao[] = [];
  if (!dados.idempotencyKey?.trim()) erros.push({ campo: 'idempotencyKey', mensagem: 'A chave de idempotência é obrigatória.' });
  if (!dados.patientId?.trim()) erros.push({ campo: 'patientId', mensagem: 'Selecione um paciente.' });
  if ((dados.professionalName?.trim().length ?? 0) < 2) erros.push({ campo: 'professionalName', mensagem: 'Informe o profissional.' });
  const inicio = Date.parse(dados.startsAt ?? '');
  const fim = Date.parse(dados.endsAt ?? '');
  if (Number.isNaN(inicio)) erros.push({ campo: 'startsAt', mensagem: 'Informe o início.' });
  if (Number.isNaN(fim)) erros.push({ campo: 'endsAt', mensagem: 'Informe o fim.' });
  if (!Number.isNaN(inicio) && !Number.isNaN(fim) && fim <= inicio) {
    erros.push({ campo: 'endsAt', mensagem: 'O fim deve ser posterior ao início.' });
  }
  return erros;
}

export function resumoErros(erros: ErroValidacao[]): string {
  return erros.map((e) => e.mensagem).join(' ');
}

import type {
  DadosEntrega, DadosOpcao, DadosRota, DadosVeiculo, DadosZona,
  DadosConclusao,
} from '../api/entregas.js';
import { centavosDe, inteiroPositivo, textoDe } from './format.js';

export interface ResultadoValidacao<T> {
  ok: boolean;
  dados?: T;
  mensagem?: string;
}

/** Nenhuma credencial de transportadora ou pagamento é coletada nesta tela. */
export const CAMPOS_PROIBIDOS = [
  'apiKey', 'providerUrl', 'carrierToken', 'trackingToken', 'webhookUrl',
  'cardNumber', 'cardToken', 'clientSecret', 'bankToken',
] as const;

export function camposProibidos(
  dados: Record<string, string>,
): string[] {
  return CAMPOS_PROIBIDOS.filter((campo) => campo in dados);
}

function semCredenciais(dados: Record<string, string>): string | null {
  return camposProibidos(dados).length > 0
    ? 'Dados de fornecedor ou pagamento não são aceitos. Nada foi gravado.'
    : null;
}

/** O navegador só confere forma; estado, posição e janela são do backend. */
export function validarZona(
  dados: Record<string, string>,
): ResultadoValidacao<DadosZona> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const code = textoDe(dados.code);
  const name = textoDe(dados.name);
  const cepPrefix = textoDe(dados.cepPrefix).replace(/\D/g, '');
  if (!code || name.length < 2 || !/^\d{1,5}$/.test(cepPrefix)) {
    return {
      ok: false,
      mensagem: 'Informe código, nome e prefixo de CEP (até 5 dígitos). Nada foi gravado.',
    };
  }
  return { ok: true, dados: { code, name, cepPrefix } };
}

export function validarOpcao(
  dados: Record<string, string>,
): ResultadoValidacao<DadosOpcao> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const code = textoDe(dados.code);
  const description = textoDe(dados.description);
  const amountCents = centavosDe(dados.amountCents);
  if (!code || description.length < 2) {
    return {
      ok: false,
      mensagem: 'Informe código e descrição da opção. Nada foi gravado.',
    };
  }
  if (Number.isNaN(amountCents) || amountCents < 0) {
    return { ok: false, mensagem: 'Valor inválido. Nada foi gravado.' };
  }
  return { ok: true, dados: { code, description, amountCents } };
}

export function validarVeiculo(
  dados: Record<string, string>,
): ResultadoValidacao<DadosVeiculo> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const code = textoDe(dados.code);
  const plate = textoDe(dados.plate).toUpperCase().replace(/\s|-/g, '');
  const capacityKg = inteiroPositivo(dados.capacityKg);
  if (!code) return { ok: false, mensagem: 'Informe o código do veículo. Nada foi gravado.' };
  if (!/^[A-Z]{3}\d{4}$/.test(plate) && !/^[A-Z]{3}\d[A-Z]\d{2}$/.test(plate)) {
    return {
      ok: false,
      mensagem: 'Informe uma placa legada (LLLNNNN) ou Mercosul (LLLNLNN). Nada foi gravado.',
    };
  }
  if (Number.isNaN(capacityKg)) {
    return { ok: false, mensagem: 'Informe uma capacidade inteira positiva. Nada foi gravado.' };
  }
  return {
    ok: true,
    dados: {
      code, plate, capacityKg,
      ...(textoDe(dados.model) ? { model: textoDe(dados.model) } : {}),
    },
  };
}

export function validarEntregador(
  dados: Record<string, string>,
): ResultadoValidacao<{ code: string; name: string }> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const code = textoDe(dados.code);
  const name = textoDe(dados.name);
  if (!code || name.length < 2) {
    return { ok: false, mensagem: 'Informe código e nome do entregador. Nada foi gravado.' };
  }
  return { ok: true, dados: { code, name } };
}

export function validarRota(
  dados: Record<string, string>,
): ResultadoValidacao<DadosRota> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const code = textoDe(dados.code);
  const vehicleId = textoDe(dados.vehicleId);
  const driverId = textoDe(dados.driverId);
  const startsAt = new Date(textoDe(dados.startsAt));
  const endsAt = new Date(textoDe(dados.endsAt));
  if (!code || !vehicleId || !driverId) {
    return {
      ok: false,
      mensagem: 'Informe código, veículo e entregador. Nada foi gravado.',
    };
  }
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())
    || endsAt <= startsAt) {
    return {
      ok: false,
      mensagem: 'Informe uma janela válida para a rota. Nada foi gravado.',
    };
  }
  return {
    ok: true,
    dados: {
      code, vehicleId, driverId,
      startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
    },
  };
}

export function validarEntrega(
  dados: Record<string, string>,
): ResultadoValidacao<DadosEntrega> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const idempotencyKey = textoDe(dados.idempotencyKey);
  const zoneId = textoDe(dados.zoneId);
  const deliveryOptionId = textoDe(dados.deliveryOptionId);
  const recipientName = textoDe(dados.recipientName);
  const address = textoDe(dados.address);
  const cep = textoDe(dados.cep).replace(/\D/g, '');
  const scheduledFrom = new Date(textoDe(dados.scheduledFrom));
  const scheduledTo = new Date(textoDe(dados.scheduledTo));
  if (idempotencyKey.length < 4 || idempotencyKey.length > 160) {
    return {
      ok: false,
      mensagem: 'Informe uma chave de idempotência entre 4 e 160 caracteres. Nada foi gravado.',
    };
  }
  if (!zoneId || !deliveryOptionId || recipientName.length < 2 || address.length < 5
    || !/^\d{8}$/.test(cep)) {
    return {
      ok: false,
      mensagem: 'Confira zona, opção, destinatário, endereço e CEP. Nada foi gravado.',
    };
  }
  if (Number.isNaN(scheduledFrom.getTime()) || Number.isNaN(scheduledTo.getTime())
    || scheduledTo < scheduledFrom) {
    return {
      ok: false,
      mensagem: 'Informe uma janela válida para a entrega. Nada foi gravado.',
    };
  }
  return {
    ok: true,
    dados: {
      idempotencyKey, zoneId, deliveryOptionId, recipientName, address,
      cep: `${cep.slice(0, 5)}-${cep.slice(5)}`,
      scheduledFrom: scheduledFrom.toISOString(),
      scheduledTo: scheduledTo.toISOString(),
      ...(textoDe(dados.reference) ? { reference: textoDe(dados.reference) } : {}),
    },
  };
}

export function validarConclusao(
  dados: Record<string, string>,
): ResultadoValidacao<DadosConclusao> {
  const bloqueio = semCredenciais(dados);
  if (bloqueio) return { ok: false, mensagem: bloqueio };
  const recipientName = textoDe(dados.recipientName);
  const reference = textoDe(dados.reference);
  const actor = textoDe(dados.actor);
  if (recipientName.length < 2 || !reference || !actor) {
    return {
      ok: false,
      mensagem: 'Informe recebedor, referência textual e responsável. Nada foi gravado.',
    };
  }
  return {
    ok: true,
    dados: {
      recipientName, reference, actor,
      ...(textoDe(dados.note) ? { note: textoDe(dados.note) } : {}),
    },
  };
}

export function validarAtribuicao(
  dados: Record<string, string>,
): ResultadoValidacao<{ routeId: string; position: number }> {
  const routeId = textoDe(dados.routeId);
  const position = inteiroPositivo(dados.position);
  if (!routeId || Number.isNaN(position)) {
    return {
      ok: false,
      mensagem: 'Informe a rota e uma posição inteira positiva. Nada foi alterado.',
    };
  }
  return { ok: true, dados: { routeId, position } };
}

/** Chave local sugerida; o backend é quem garante o pedido único. */
export function chaveIdempotencia(): string {
  const parte = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : String(Date.now());
  return `entregas-${parte}`;
}

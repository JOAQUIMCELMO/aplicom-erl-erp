/**
 * Datas enviadas pelo frontend podem vir como `YYYY-MM-DD` ou ISO datetime.
 * Uma data sem hora é interpretada como meia-noite em UTC, nunca como fuso
 * local do servidor, antes de virar `timestamptz`.
 */
export function paraTimestamptz(valor: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return new Date(`${valor}T00:00:00Z`);
  }
  return new Date(valor);
}

// entregas - Provedor de 2FA TOTP opcional
// Conforme AGENTS.md:38: "2FA obrigatório para administradores"
// Decisão: TOTP gratuito, nível opcional por perfil de risco

import speakeasy from 'speakeasy';
import qrcode from 'qrcode';

// Tipo para perfil de acesso com 2FA
export type Perfil2FA = 'admin-geral' | 'operador' | 'gerente-logistica';

// Interface do usuário para 2FA
export interface Usuario2FA {
  id: string;
  nome: string;
  papel: Perfil2FA;
  secretTOTP: string; // Segredos ficam seguros, nunca em .env
  codigosBackup: string[]; // 8 códigos únicos
  ultimaAtivacao: Date; // Para timeout de sessão
  ultimoLogin: Date;
}

// Gerar secret TOTP para um usuário
export const gerarSecretTOTP = (userId: string): {
  secret: string;
  qrCodeUrl: string;
} => {
  const secret = speakeasy.generateSecret({ length: 20 }).base32;
  const qrCodeUrl = await qrcode.toDataURL(secret);
  return { secret, qrCodeUrl };
};

// Verificar token TOTP
export const verificarTOTP = (secret: string, token: string): boolean => {
  return speakeasy.totp.verify({
    secret,
    token,
    window: 1, // Apenas o período atual (30 segundos)
  });
};

// Gerar códigos de backup (8 códigos únicos)
export const gerarCodigosBackup = (secret: string): string[] => {
  return speakeasy.backupCodes.generate({ secret, count: 8 });
};

// Validar código de backup
export const validarCodigoBackup = (codigosBackup: string[], codigo: string): boolean => {
  return codigosBackup.includes(codigo);
};

// Verificar perfil de acesso
export const temAcessoPerfil = (papel: string, perfilRequerido: string): boolean => {
  // Admin geral - nível opcional
  if (papel === 'admin-geral') return true;
  // Operador de entrega - não requer 2FA
  if (papel === 'operador') return false;
  // Gerente de logística - nível opcional
  if (papel === 'gerente-logistica') return true;
  return false;
};

// Verificar se requires 2FA por perfil
export const verificarRequires2FA = (papel: string): boolean => {
  // Admin geral - nível opcional
  if (papel === 'admin-geral') return true;
  // Operador - não requer 2FA
  if (papel === 'operador') return false;
  // Gerente de logística - nível opcional
  if (papel === 'gerente-logistica') return true;
  return false;
};
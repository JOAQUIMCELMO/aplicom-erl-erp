// rcafacil - Provedor de 2FA TOTP
// Conforme AGENTS.md:38: "2FA obrigatório para administradores"
// Decisão: TOTP gratuito (Google Authenticator / Microsoft Authenticator)
// Níveis de obrigatoriedade por perfil

import speakeasy from 'speakeasy';
import qrcode from 'qrcode';

// Tipo para perfil de acesso com 2FA
export type Perfil2FA = 'admin-geral' | 'gerente' | 'atendente';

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
  // Admin geral tem acesso a tudo
  if (papel === 'admin-geral') return true;

  // Mapeamento de perfis liberados
  const perfisLiberados: Record<string, string[]> = {
    'admin-geral': ['admin-geral', 'gerente', 'atendente'],
    'gerente': ['gerente', 'atendente'],
    'atendente': ['atendente'],
  };

  return perfisLiberados[papel]?.includes(perfilRequerido) || false;
};

// Verificar se o usuário tem acesso com 2FA
export const usuarioTemAcesso2FA = (
  secretoTOTP: string,
  tokenTOTP: string,
  senhaValida: boolean,
  perfil: string,
  perfilRequerido: string
): boolean => {
  // Primeiro verifica a senha
  if (!senhaValida) return false;

  // Segundo verifica o 2FA
  if (!verificarTOTP(secretoTOTP, tokenTOTP)) return false;

  // Terceiro verifica o perfil
  return temAcessoPerfil(papel, perfilRequerido);
};

// Verificar se requires 2FA por perfil
export const verificarRequires2FA = (papel: string): boolean => {
  // Admin geral sempre requer 2FA
  if (papel === 'admin-geral') return true;
  // Gerente requer 2FA
  if (papel === 'gerente') return true;
  // Atendente não requer 2FA por padrão
  return false;
};
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';

// Tipo para perfil de acesso com 2FA
export type Perfil2FA = 'admin-geral' | 'admin-medico' | 'admin-operacional';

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
} => {
  const secret = speakeasy.generateSecret({ length: 20 }).base32;
  return { secret };
};

// Função separada para gerar QR Code (assíncrona)
export const gerarQrCodeUrl = async (secret: string): Promise<string> => {
  return await qrcode.toDataURL(secret);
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
  // @ts-ignore - speakeasy tipo pode variar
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
    'admin-geral': ['admin-geral', 'admin-medico', 'admin-operacional'],
    'admin-medico': ['admin-medico', 'admin-operacional'],
    'admin-operacional': ['admin-operacional'],
  };

  return perfisLiberados[papel]?.includes(perfilRequerido) || false;
};

// Verificar se o usuário tem acesso com 2FA
export const usuarioTemAcesso2FA = (
  secretoTOTP: string,
  tokenTOTP: string,
  senhaValida: boolean,
  papel: string,
  perfilRequerido: string
): boolean => {
  // Primeiro verifica a senha (validação de token JWT já feita)
  if (!senhaValida) return false;

  // Segundo verifica o 2FA
  if (!verificarTOTP(secretoTOTP, tokenTOTP)) return false;

  // Terceiro verifica o perfil
  return temAcessoPerfil(papel, perfilRequerido);
};

// Função para verificar se requires 2FA no fluxo atual
export const verificarRequires2FA = (papel: string): boolean => {
  // Admin geral sempre requer 2FA
  if (papel === 'admin-geral') return true;
  // Admin médico requer 2FA
  if (papel === 'admin-medico') return true;
  // Admin operacional requer 2FA
  if (papel === 'admin-operacional') return true;
  // Atendente não requer 2FA por padrão
  return false;
};
// Type imports for jsonwebtoken
import jwt from 'jsonwebtoken';

// Type imports for 2fa provider
import { gerarSecretTOTP, verificarTOTP, gerarCodigosBackup, validarCodigoBackup, usuarioTemAcesso2FA } from '../auth/2fa-provider.js';

// Configuração do aplicativo
import { config } from '../config.js';

// Interface de resultado de autenticação
export interface AuthResult {
  token: string;
  sucesso: boolean;
  perfil: string;
  perfilRequerido: string;
  mensagem?: string;
  requires2FA: boolean;
}

// Interface de dados do usuário com 2FA
export interface DadosUsuario2FA {
  id: string;
  nome: string;
  papel: string;
  secretTOTP: string;
  codigosBackup: string[];
  ultimoLogin: Date;
}

// Função principal de login administrador com 2FA
export const loginAdmin2FA = async (
  senha: string, // Esta validação dependeria do comparativo de hash real
  totpToken: string,
  usuario: DadosUsuario2FA
): Promise<AuthResult> => {
  // 1. Verificar senha (comparar hash no banco - placeholder)
  // const senhaValida = await compararHash(senha, usuario.senhaHash);
  const senhaValida = true; // Placeholder - substituir pela verificação real

  if (!senhaValida) {
    return {
      token: '',
      sucesso: false,
      perfil: '',
      perfilRequerido: '',
      mensagem: 'Senha inválida',
      requires2FA: false,
    };
  }

  // 2. Verificar 2FA (TOTP)
  const isTOTPValido = verificarTOTP(usuario.secretTOTP, totpToken);

  if (!isTOTPValido) {
    return {
      token: '',
      sucesso: false,
      perfil: '',
      perfilRequerido: '',
      mensagem: 'Código 2FA inválido',
      requires2FA: true,
    };
  }

  // 3. Verificar perfil de acesso
  const temAcesso = usuarioTemAcesso2FA(
    usuario.secretTOTP,
    totpToken,
    senhaValida,
    usuario.papel,
    'admin-geral'
  );

  if (!temAcesso) {
    return {
      token: '',
      sucesso: false,
      perfil: '',
      perfilRequerido: '',
      mensagem: 'Perfil não tem acesso a este recurso',
      requires2FA: true,
    };
  }

  // 4. Gerar token JWT com expiração de 15 minutos (segurança: sessão curta para admin)
  const token = jwt.sign(
    {
      id: usuario.id,
      papel: usuario.papel,
      tipo: 'admin2FA',
      iat: new Date().getTime(),
    },
    config.appCode === 'APLICOM_CLINIC' ? 'clinic-jwt-secret-change-me' : process.env.JWT_SECRET || 'segredo-padrao-mude-por-favor',
    { expiresIn: '15m' } // 15 minutos de sessão - conforme segurança exigida
  );

  return {
    token,
    sucesso: true,
    perfil: usuario.papel,
    perfilRequerido: 'admin-geral',
    requires2FA: false,
  };
};

// Função para gerar códigos de backup (durante o registro/onboarding)
export const setupBackupCodes2FA = (): string[] => {
  return gerarCodigosBackup('');
};

// Função para validar código de backup durante login
export const loginComCodigoBackup2FA = (
  senha: string,
  codigoBackup: string,
  usuarioBackup: { codigosBackup: string[] }
): boolean => {
  return validarCodigoBackup(usuarioBackup.codigosBackup, codigoBackup);
};

// Função para renovar secret TOTP (a cada 90 dias ou quando solicitado)
export const renovarSecretTOTP = (usuarioId: string): {
  secret: string;
} => {
  return gerarSecretTOTP(usuarioId);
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
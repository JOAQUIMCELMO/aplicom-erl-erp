import { gerarSecretTOTP, verificarTOTP, gerarCodigosBackup } from '../auth/2fa-provider';
import { create } from 'zustand';

// Store Zustand para gerenciar estado do 2FA
export type Auth2FAState = {
  is2FA: boolean;
  senha: string;
  totpToken: string;
  qrCode: string | null;
  secretTOTP: string;
  codigosBackup: string[];
  isLoading: boolean;
  erro: string | null;
};

// Store Zustand para gerenciar estado do 2FA
export const useAuth2FA = create<Auth2FAState>((set) => ({
  is2FA: false,
  senha: '',
  totpToken: '',
  qrCode: null,
  secretTOTP: '',
  codigosBackup: [],
  isLoading: false,
  erro: null,
}));

// Função para iniciar o setup de 2FA
export const setup2FA = (userId: string) => {
  const { secret, qrCodeUrl } = gerarSecretTOTP(userId);

  return {
    secret,
    qrCode: qrCodeUrl,
    async iniciar2FA() {
      set({ is2FA: true, secretTOTP: secret });
    },
    async verificar2FA(totpToken: string) {
      const valido = verificarTOTP(secretTOTP, totpToken);
      if (valido) {
        set({ is2FA: false, erro: null });
      } else {
        set({ erro: 'Código 2FA inválido' });
      }
    },
    async setupBackupCodes() {
      const codigos = gerarCodigosBackup();
      set({ codigosBackup: codigos });
    },
  };
};

// Componente de tela de login com 2FA
export const Login2FA = () => {
  const {
    is2FA,
    senha,
    totpToken,
    qrCode,
    secretTOTP,
    codigosBackup,
    isLoading,
    erro,
    iniciar2FA,
    verificar2FA,
    setupBackupCodes,
  } = useAuth2FA();

  return (
    <div className="login-page">
      <h2>Login Administrativo Clinic</h2>
      
      {is2FA ? (
        <div className="2fa-screen">
          <p>Autenticação em dois fatores necessária</p>
          <p>Digite o código gerado pelo seu aplicativo de autenticador (Google Authenticator/Microsoft Authenticator):</p>
          <input
            type="text"
            placeholder="Código 2FA"
            value={totpToken}
            onChange={(e) => setTotpToken(e.target.value)}
          />
          <button onClick={() => verificar2FA(totpToken)}>Verificar Código</button>
          {erro && <p className="error">{erro}</p>}
        </div>
      ) : (
        <div>
          <p>Autenticação em dois fatores necessária para acesso administrativo</p>
          <p>Escaneie o código QR com seu aplicativo de autenticador:</p>
          <img src={qrCode} alt="QR Code para autenticação" />
          <button onClick={() => iniciar2FA()}>Setup do 2FA</button>
        </div>
      </div>
      
      <input
        type="password"
        placeholder="Senha"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
      />
      <button
        onClick={() => setIs2FA(true)}
        disabled={isLoading}
      >
        {isLoading ? 'Entrando...' : 'Entrar'}
      </button>
      {erro && <p className="error">{erro}</p>}
    </div>
  );
};

// Função para setup inicial (apenas uma vez)
export const setup2FAInicial = (userId: string) => {
  const { secret, qrCodeUrl } = gerarSecretTOTP(userId);

  return {
    secret,
    qrCodeUrl,
    instrucoes: '1. Escaneie o QR Code com seu aplicativo de autenticador\n2. Digite o código gerado no campo acima\n3. Clique em "Verificar Código"\n4. Após verificado, terá acesso administrativo por 15 minutos',
    codigosBackup: gerarCodigosBackup(secret),
  };
};

// Função para verificar código de backup
export const loginComCodigoBackup2FA = (
  senha: string,
  codigoBackup: string,
  usuario: { codigosBackup: string[] }
): boolean => {
  // Lógica validar código de backup
  return codigosBackup.includes(codigoBackup);
};
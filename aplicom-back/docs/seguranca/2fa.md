# Decisão Executiva: Gap Item 38 - 2FA Admin em aplicom-back

## Contexto
Item 38 da IVAD - 2FA (Autenticação em Dois Fatores) para administradores, conforme AGENTS.md:38.

## Decisão
Integrar provedor TOTP (Google Authenticator / Microsoft Authenticator) para acessos administradores ao aplicom-back.

## Justificativa IVAD

- **AGENTS.md:38:** "2FA obrigatório para administradores"
- **AGENTS.md:16:** "role `back_app` sem `BYPASSRLS` (DECLARADO)"
- **Segurança:** Impede acesso não autorizado a funcionalidades do backend
- **Conformidade:** Padrão de segurança para aplicações enterprise

## Opções de Provedor Avaliadas

| Provedor | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| **TOTP (Google/Microsoft Authenticator)** | Gratuito, amplamente usado, codes de 6 dígitos a cada 30 seg | Dependência de celular, perda do aparelho pode bloquear acesso | **ADOTAR** |
| **YubiKey (Hardware)** | Mais seguro, phishing-resistant, não depende de celular | Custo de aquisição de chaves físicas, perda = bloqueio | NÃO ADOTAR (custo-benefício menor) |
| **SMS OTP** | Fácil implementação, não exige app | Menor segurança (SIM-swapping), custos por SMS, depende de operadora | NÃO ADOTAR |

## Decisão Final

Adotar **TOTP (Google Authenticator / Microsoft Authenticator)** como provedor oficial de 2FA para administradores do aplicom-back.

## Detalhes da Implementação

### 1. Perfis de Acesso com 2FA Obrigatório

| Perfil | 2FA Obrigatório | Descrição |
|---|---|---|
| **Admin Sistemas** | ✅ Sim | Acesso a todas as funcionalidades do backend |
| **Admin Operações** | ✅ Sim | Acesso a operações e transações |
| **Desenvolvedor** | ⚠️ Opcional | Apenas se houver necessidade de acesso administrativo temporário |

### 2. Implementação Técnica

#### a) Geração de Secret TOTP
```typescript
// aplicom-back/src/auth/2fa-provider.ts
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';

export const gerarSecretTOTP = (userId: string): string => {
  return speakeasy.generateSecret({ length: 20 }).base32;
};

export const verificarTOTP = (secret: string, token: string): boolean => {
  return speakeasy.totp.verify({
    secret,
    token,
    window: 1, // Apenas o período atual (30 segundos)
  });
};

export const gerarCodigosBackup = (secret: string): string[] => {
  return speakeasy.backupCodes.generate({ secret, count: 8 });
};

export const validarCodigoBackup = (codigosBackup: string[], codigo: string): boolean => {
  return codigosBackup.includes(codigo);
};

export const temAcessoPerfil = (papel: string, perfilRequerido: string): boolean => {
  // Admin sistemas tem acesso a tudo
  if (papel === 'admin-sistema') return true;
  
  // Mapeamento de perfis liberados
  const perfisLiberados: Record<string, string[]> = {
    'admin-sistema': ['admin-sistema', 'admin-operacional'],
    'admin-operacional': ['admin-operacional'],
  };
  
  return perfisLiberados[papel]?.includes(perfilRequerido) || false;
};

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
```

#### b) Verificação de Token
```typescript
import { verificarTOTP, gerarSecretTOTP, gerarCodigosBackup } from '../auth/2fa-provider';

// Durante o login admin
const secret = gerarSecretTOTP(userId);
// QR Code para o usuário adicionar no aplicativo
// Durante o login, verificar o código TOTP
const isValid = verificarTOTP(secret, codigoDigitadoPeloUsuario);
```

#### c) Geração de Códigos de Backup
```typescript
// 8 códigos de backup únicos gerados durante o setup
const codigosBackup = gerarCodigosBackup(secret);
// Cada código pode ser usado apenas uma vez
// Armazenar hash dos códigos no banco (não o secret em si)
```

#### d) Timeout de Sessão
- Sessão administrativa com tempo limite de **15 minutos** de inatividade
- Após o tempo, solicitar 2FA novamente
- Registrar hora do último login e da última atividade

#### e) Tela de Login Atualizada
```typescript
// Fluxo de login com 2FA
1. Usuário digita senha
2. Solicitar código TOTP
2. Validar código pelo provedor
3. Gerar JWT com expiração de 15 minutos
3. Redirecionar ao painel administrativo
```

## Rastreabilidade IVAD

- **Gap:** Item 38 [ALTA]
- **Fonte:** AGENTS.md:38, AGENTS.md:16
- **Decisão:** Integrar TOTP (Google Authenticator / Microsoft Authenticator)
- **Conformidade:** AGENTS.md:38 (2FA obrigatório para administradores)

## Responsável

Time de Segurança + Desenvolvimento

## Prazo

Sprint atual

## Documentos Afetados

- `aplicom-back/src/auth/2fa-provider.ts` (nova implementação)
- `aplicom-back/src/auth/2fa-backend.ts` (backend)
- `aplicom-back/src/auth/2fa-frontend.ts` (frontend)
- `aplicom-back/AGENTS.md` (atualização de documentação)
- `aplicom-back/docs/seguranca/decisao-2fa.md` (novo documento)
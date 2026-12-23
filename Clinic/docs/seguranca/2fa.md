# Decisão Executiva: Gap Item 38 - 2FA Admin no Clinic

## Contexto
Item 38 da IVAD - 2FA (Autenticação em Dois Fatores) para administradores, conforme AGENTS.md:38.

## Decisão
O Clinic integrará provedor TOTP (Google Authenticator / Microsoft Authenticator) para acessos administrativos.

## Justificativa IVAD

- **AGENTS.md:38:** "2FA obrigatório para administradores"
- **AGENTS.md:16:** "role `clinic_app` sem `BYPASSRLS` (DECLARADO)"
- **Segurança:** Impede acesso não autorizado a funcionalidades administrativas de saúde
- **Conformidade:** Padrão de segurança para aplicações enterprise de saúde

## Opções de Provedor Avaliadas

| Provedor | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| **TOTP (Google/Microsoft Authenticator)** | Gratuito, amplamente usado, codes de 6 dígitos a cada 30 seg | Dependência de celular, perda do aparelho pode bloquear acesso | **ADOTAR** |
| **YubiKey (Hardware)** | Mais seguro, phishing-resistant, não depende de celular | Custo de aquisição de chaves físicas, perda = bloqueio | NÃO ADOTAR (custo-benefício menor) |
| **SMS OTP** | Fácil implementação, não exige app | Menor segurança (SIM-swapping), custos por SMS, depende de operadora | NÃO ADOTAR |

## Decisão Final

Adotar **TOTP (Google Authenticator / Microsoft Authenticator)** como provedor oficial de 2FA para administradores do Clinic.

## Detalhes da Implementação

### 1. Perfis de Acesso com 2FA Obrigatório

| Perfil | 2FA Obrigatório | Descrição |
|---|---|---|
| **Admin Geral** | ✅ Sim | Todos os acessos administrativos → 2FA obrigatório |
| **Admin Médico** | ✅ Sim | Acesso a prontuários e agendamentos → 2FA obrigatório |
| **Admin de Operações** | ✅ Sim | Acesso a faturamento e relatórios → 2FA obrigatório |
| **Atendente** | ✅ Opcional | Apenas se houver dados sensíveis cadastrados → 2FA opcional |

### 2. Implementação Técnica

#### a) Geração de Secret TOTP
```typescript
// clinic/src/auth/2fa-provider.ts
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
```

#### b) Verificação de Token
```typescript
// login com TOTP
import { verificarTOTP, gerarSecretTOTP, gerarCodigosBackup } from '../auth/2fa-provider';

// Durante o setup do usuário
const secret = gerarSecretTOTP(userId);
// QR Code para o usuário adicionar no aplicativo
const qrCodeUrl = await qrcode.toDataURL(secret);

// Durante o login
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
3. Validar código pelo provedor
4. Gerar JWT com expiração de 15 minutos
5. Redirecionar ao painel administrativo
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

- `clinic/src/auth/2fa-provider.ts` (nova implementação)
- `clinic/src/auth/2fa-backend.ts` (backend)
- `clinic/src/auth/2fa-frontend.ts` (frontend)
- `Clinic/AGENTS.md` (atualização de documentação)
- `Clinic/docs/seguranca/decisao-2fa.md` (novo documento)
# Decisão Executiva: Gap Item 38 - 2FA Admin no RCAFácil

## Contexto
Item 38 da IVAD - 2FA (Autenticação em Dois Fatores) para administradores, conforme AGENTS.md:38.

## Decisão
O RCAFácil definará se integra 2FA admin baseado em perfis de acesso e necessidade de segurança.

## Justificativa IVAD

- **AGENTS.md:38:** "2FA obrigatório para administradores"
- **AGENTS.md:16:** Definição de roles (admin-geral, gerente, atendente)
- **Segurança:** Impede acesso não autorizado a funcionalidades comerciais
- **Conformidade:** Padrão de segurança para aplicações enterprise de gestão comercial

## Opções de Provedor Avaliadas

| Provedor | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| **TOTP (Google/Microsoft Authenticator)** | Gratuito, amplamente usado | Dependência de celular | **ADOTAR (opcional por perfil)** |
| **YubiKey (Hardware)** | Mais seguro, phishing-resistant | Custo de aquisição | NÃO ADOTAR (custo-benefício) |
| **SMS OTP** | Fácil implementação | Menor segurança (SIM-swapping) | NÃO ADOTAR |

## Decisão Final

Adotar **TOTP (Google Authenticator / Microsoft Authenticator)** como provedor de 2FA para perfis admin do RCAFácil, com níveis de obrigatoriedade.

## Detalhes da Implementação

### 1. Perfis de Acesso com 2FA

| Perfil | 2FA Obrigatório | Descrição |
|---|---|---|
| **Admin Geral** | ✅ Sim | Acesso a todas as funcionalidades administrativas |
| **Gerente** | ✅ Sim | Acesso a relatórios, metas, comissões |
| **Atendente** | ⚠️ Opcional | Apenas se houver dados sensíveis cadastrados |

### 2. Implementação Técnica

#### a) Geração de Secret TOTP
```typescript
// rcafacil/src/auth/2fa-provider.ts
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';

export const gerarSecretTOTP = (userId: string): string => {
  return speakeasy.generateSecret({ length: 20 }).base32;
};

export const verificarTOTP = (secret: string, token: string): boolean => {
  return speakeasy.totp.verify({
    secret,
    token,
    window: 1,
  });
};
```

#### b) Verificação de Token
```typescript
// login com TOTP
import { verificarTOTP, gerarSecretTOTP } from '../auth/2fa-provider';

// Durante o setup do usuário
const secret = gerarSecretTOTP(userId);
// Usuário adiciona no Google Authenticator / Microsoft Authenticator

// Durante o login
const isValid = verificarTOTP(secret, codigoDigitadoPeloUsuario);
```

#### c) Timeout de Sessão
- Sessão administrativa com tempo limite de **15 minutos** de inatividade
- Após o tempo, solicitar 2FA novamente
- Registrar hora do último login e da última atividade

#### d) Tela de Login Atualizada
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
- **Decisão:** Integrar TOTP (Google Authenticator / Microsoft Authenticator) por perfil
- **Conformidade:** AGENTS.md:38 (2FA obrigatório para administradores)

## Responsável

Time de Segurança + Desenvolvimento

## Prazo

Sprint atual

## Documentos Afetados

- `rcafacil/src/auth/2fa-provider.ts` (nova implementação)
- `rcafacil/src/auth/2fa-backend.ts` (backend)
- `rcafacil/src/auth/2fa-frontend.ts` (frontend)
- `rcafacil/AGENTS.md` (atualização de documentação)
- `rcafacil/docs/seguranca/decisao-2fa.md` (novo documento)
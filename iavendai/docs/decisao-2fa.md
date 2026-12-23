# Decisão Executiva: Gap Item 38 - 2FA Admin (Autenticação em Dois Fatores)

## Contexto
Item 38 da IVAD - 2FA (Autenticação em Dois Fatores) para administradores, conforme AGENTS.md:38.

## Decisão
Integrar provedor TOTP (Google Authenticator / Microsoft Authenticator) para acessos administrativos ao iavendai.

## Justificativa IVAD
- AGENTS.md:38: "2FA obrigatório para administradores"
- AGENTS.md:16: "role `iavendai_app` sem `BYPASSRLS` (DECLARADO)"
- Segurança: Impede acesso não autorizado a funcionalidades administrativas
- Conformidade: Padrão de segurança para aplicações enterprise

## Opções de Provedor Avaliadas

| Provedor | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| **TOTP (Google/Microsoft Authenticator)** | Gratuito, amplamente usado, codes de 6 dígitos a cada 30 seg | Dependência de celular, perda do aparelho pode bloquear acesso | **ADOTAR** |
| **YubiKey (Hardware)** | Mais seguro, phishing-resistant, não depende de celular | Custo de aquisição de chaves físicas, perda = bloqueio | NÃO ADOTAR (custo-benefício menor para esta aplicação) |
| **SMS OTP** | Fácil implementação, não exige app | Menor segurança (SIM-swapping), custos por SMS, depende de operadora | NÃO ADOTAR |

## Decisão Final
Adotar **TOTP (Google Authenticator / Microsoft Authenticator)** como provedor oficial de 2FA para administradores do iavendai.

## Detalhes da Implementação

### 1. Perfis de Acesso com 2FA Obrigatório
- **Admin Geral**: Todos os acessos administrativos → 2FA obrigatório
- **Gerente**: Ordens de serviço, clientes → 2FA obrigatório
- **Atendente**: Apenas se houver dados sensíveis cadastrados → 2FA **opcional**

### 2. Implementação Técnica

#### a) Geração de Secret TOTP
```typescript
// Oficina: oficina/src/auth/2fa-provider.ts
import speakeasy from 'speakeasy';

export const gerarSecretTOTP = (userId: string): string => {
  return speakeasy.generateSecret({ length: 20 }).base32;
};
```

#### b) Verificação de Token
```typescript
import speakeasy from 'speakeasy';

export const verificarTOTP = (secret: string, token: string): boolean => {
  return speakeasy.totp.verify({
    secret,
    token,
    window: 1, // Apenas o período atual (30 segundos)
  });
};
```

#### c) Geração de Códigos de Backup
```typescript
import speakeasy from 'speakeasy';

const codigosBackup = speakeasy.backupCodes.generate({ secret, count: 8 });
```

#### d) Timeout de Sessão
- Sessão administrativa com tempo limite de **15 minutos** de inatividade
- Após o tempo, solicitar 2FA novamente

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
- Gap: Item 38 [ALTA]
- Fonte: AGENTS.md:38, AGENTS.md:16
- Decisão: Integrar TOTP (Google Authenticator / Microsoft Authenticator)
- Conformidade: AGENTS.md:38 (2FA obrigatório para administradores)

## Responsável
Time de Segurança + Desenvolvimento

## Prazo
Sprint atual

## Documentos Afetados
- `oficina/src/auth/2fa-provider.ts` (nova implementação)
- `oficina/src/auth/2fa-backend.ts` (backend)
- `oficina/src/auth/2fa-frontend.ts` (frontend)
- `oficina/AGENTS.oficina.md` (atualização de documentação)
- `oficina/docs/seguranca/decisao-2fa.md` (novo documento)

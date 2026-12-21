---
name: Publicação no GitHub
description: Publicar mudanças do ecossistema APLICOM no GitHub com verificação pré-push, commit local por padrão e push somente sob autorização explícita. Use quando o pedido for publicar, enviar, sincronizar, revisar o remoto ou mudar a visibilidade do repositório.
---

Publica por Git. **Não existe pipeline de deploy neste projeto** - sem Docker e sem
script de entrega; há CI limitada em `.github/workflows/` (`vision.yml`, `fiscaly.yml`), não deploy. Se alguém pedir "deploy", confirme o que significa antes de inventar um.

## 1. Regras

- Commit é **local por padrão**. Push exige autorização explícita, sempre.
- Nunca `push --force`, nunca reescrever histórico já publicado.
- Nunca imprimir token. A credencial vive no Git Credential Manager.
- Não commitar `.env`, `dist/`, `node_modules/`, cache de build ou estado de IDE.
- Se o push for rejeitado, **pare e reporte**. Não tente contornar.

## 2. Antes de commitar

```powershell
git status --short
git diff --stat
```

Separe o que é intencional do que é ruído. Um commit deve ter um assunto; mistura de refactor
com correção dificulta a reversão.

Convenção de mensagem observada no repositório:

```text
tipo(escopo): descrição no imperativo, minúscula
```

`tipo`: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`.
`escopo`: nome do app (`rcafacil`, `classixpay`, `aplicom`), de componente da Base (`core`, `vision`,
`fiscaly`, `back`, `aidia`, `base`) ou da área (`skills`, `protocolo`).

## 3. Antes de enviar

1. **Working tree limpo**: `git status --short` sem saída.
2. **Validação**: se houve mudança de código, rode a skill `aplicom-cadeia-validacao` no escopo afetado.
3. **Auditoria**: rode `repo-audit` (skill global) ou `scripts/audit-repo.ps1 -History`.
4. **Sem divergência para trás**:

```powershell
git fetch origin
git rev-list --left-right --count 'HEAD...origin/main'
```

O primeiro número é o que você ainda vai enviar; o segundo **precisa ser `0`**. Se houver
commit no remoto que você não tem, integre primeiro — nunca force.

5. **Revisão final**: `git log --oneline origin/main..HEAD` mostra exatamente o que será publicado.

## 4. Push

```powershell
git push origin main
```

Depois, prove que chegou:

```powershell
git rev-parse HEAD
git rev-parse 'origin/main'
git rev-parse 'HEAD^{tree}'
git rev-parse 'origin/main^{tree}'
git rev-list --left-right --count 'HEAD...origin/main'   # 0    0
```

Árvores iguais + `0 0` = sincronizado. Hash de commit sozinho não basta.

## 5. Push rejeitado

| Motivo | Ação |
|---|---|
| `non-fast-forward` | `git fetch`, inspecionar o remoto, integrar e validar de novo |
| Proteção de branch / permissão | Reportar; não é problema de código |
| Credencial inválida | Reautenticar no Git Credential Manager; nunca colar token em config |

Em nenhum caso: `--force`, `--force-with-lease` sem autorização, ou `reset --hard` no que já
foi publicado. Para desfazer algo publicado, use `git revert <sha>` e envie o revert.

## 6. Visibilidade do repositório

Estado em 10/12/2026: `JOAQUIMCELMO/aplicom-erl-erp` está **público** por decisão temporária.

```powershell
gh api -X PATCH repos/JOAQUIMCELMO/aplicom-erl-erp -F private=true
gh api repos/JOAQUIMCELMO/aplicom-erl-erp --jq '{private, visibility, default_branch}'
```

Alternativa pela interface: Settings → General → Danger Zone → Change visibility.

Depois de tornar privado, revalide:

- branch protection na `main` — no plano Free, repo privado retorna `403` (limitação de plano, não defeito);
- colaboradores, deploy keys e webhooks;
- se o repositório ficou público em algum momento, trate o histórico como já exposto.

## 7. Relatório

Informe: commits publicados (hash + assunto), contagem antes/depois de `ahead/behind`, hashes de
árvore, e o que **não** foi enviado. Sem isso, "publiquei" é `DECLARADO`.

-- Etapa C: corte do legado de campanha e envio.
--
-- O CLASSIXMAIL deixou de enviar e receber e-mail. Caixas, domínios, templates,
-- campanhas, destinatários, envios e o outbox local de `email.send` não têm
-- consumidor no produto. As tabelas do arquivador e a função
-- `fn_classixmail_immutable()` são preservadas.
--
-- Guarda de dados: se qualquer tabela legada ainda tiver registros, a migração
-- aborta antes de remover qualquer coisa. Nada aqui usa CASCADE.

DO $$
DECLARE
  t text;
  total bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sends', 'recipients', 'campaigns', 'templates', 'domains',
    'mailboxes', 'email_outbox'
  ] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM %I', t) INTO total;
      IF total > 0 THEN
        RAISE EXCEPTION
          'corte do legado abortado: a tabela % tem % registro(s). Exporte ou descarte os dados antes de aplicar a 0004.',
          t, total
          USING ERRCODE = '55000';
      END IF;
    END IF;
  END LOOP;
END $$;

-- Ordem inversa das dependências. Sem CASCADE: qualquer vínculo inesperado
-- falha e a migração inteira sofre rollback.
DROP TABLE IF EXISTS sends;
DROP TABLE IF EXISTS recipients;
DROP TABLE IF EXISTS campaigns;
DROP TABLE IF EXISTS templates;
DROP TABLE IF EXISTS domains;
DROP TABLE IF EXISTS mailboxes;
DROP TABLE IF EXISTS email_outbox;

-- Prova positiva dentro da própria migração: o que é base do arquivador não
-- pode ter sido levado pelo corte.
DO $$
DECLARE
  t text;
BEGIN
  IF to_regprocedure('public.fn_classixmail_immutable()') IS NULL THEN
    RAISE EXCEPTION 'corte inválido: fn_classixmail_immutable() desapareceu';
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'email_accounts', 'classifications', 'archived_messages', 'attachments',
    'message_annotations', 'visual_preferences'
  ] LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      RAISE EXCEPTION 'corte inválido: tabela preservada % desapareceu', t;
    END IF;
  END LOOP;
END $$;

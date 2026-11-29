-- As roles lógicas e o BYPASSRLS são criados pelo bootstrap privilegiado:
--   npm run db:bootstrap  (DATABASE_BOOTSTRAP_URL = superusuário)
-- Este arquivo apenas impede que as migrações continuem sem ele.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_app')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_operator')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_runtime')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_admin') THEN
    RAISE EXCEPTION
      'Bootstrap não executado: rode npm run db:bootstrap com DATABASE_BOOTSTRAP_URL (superusuário).';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_app' AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'aplicom_app possui BYPASSRLS: o isolamento por tenant foi comprometido.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_operator' AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'aplicom_operator sem BYPASSRLS: bootstrap incompleto.';
  END IF;
END $$;

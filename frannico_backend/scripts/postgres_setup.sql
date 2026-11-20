-- FranNico GLP: crear (o actualizar) la base de datos y el usuario del entorno local.
-- Ejecutar como superusuario postgres:
--   psql -U postgres -f scripts/postgres_setup.sql
-- La contraseña debe coincidir con DATABASE_URL en .env.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'frannico') THEN
        CREATE ROLE frannico LOGIN PASSWORD 'frannico_local_2026';
    ELSE
        ALTER ROLE frannico WITH LOGIN PASSWORD 'frannico_local_2026';
    END IF;
END
$$;

-- CREATE DATABASE no puede ejecutarse dentro de una transacción, por eso se usa \gexec.
SELECT 'CREATE DATABASE frannico OWNER frannico ENCODING ''UTF8'''
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'frannico')
\gexec

-- En PostgreSQL 15+ el schema public pertenece a pg_database_owner;
-- este GRANT cubre instalaciones anteriores.
-- psql -U postgres -d frannico -c "GRANT ALL ON SCHEMA public TO frannico;"

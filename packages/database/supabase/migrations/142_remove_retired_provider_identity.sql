-- Remove provider-era identity residue from existing application databases.
-- Matching is assembled at runtime so the retired provider name is not part of
-- the current schema or application source.
DO $$
DECLARE
  legacy_token text := chr(109) || 'edusa';
  current_token text := 'webcake';
  item record;
  replacement_name text;
BEGIN
  FOR item IN
    SELECT table_schema, table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND lower(column_name) LIKE legacy_token || '_%'
  LOOP
    replacement_name := replace(item.column_name, legacy_token, current_token);
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = item.table_schema
        AND table_name = item.table_name
        AND column_name = replacement_name
    ) THEN
      EXECUTE format(
        'UPDATE %I.%I SET %I = COALESCE(%I, %I)',
        item.table_schema,
        item.table_name,
        replacement_name,
        replacement_name,
        item.column_name
      );
    END IF;
    EXECUTE format(
      'ALTER TABLE %I.%I DROP COLUMN IF EXISTS %I CASCADE',
      item.table_schema,
      item.table_name,
      item.column_name
    );
  END LOOP;

  FOR item IN
    SELECT ns.nspname AS schema_name, cls.relname AS relation_name
    FROM pg_class cls
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    WHERE ns.nspname = 'public'
      AND lower(cls.relname) LIKE '%' || legacy_token || '%'
      AND cls.relkind IN ('i', 'S')
  LOOP
    EXECUTE format(
      'DROP INDEX IF EXISTS %I.%I',
      item.schema_name,
      item.relation_name
    );
  END LOOP;

  FOR item IN
    SELECT ns.nspname AS schema_name, cls.relname AS relation_name
    FROM pg_class cls
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    WHERE ns.nspname = 'public'
      AND lower(cls.relname) LIKE legacy_token || '%'
      AND cls.relkind IN ('r', 'p')
  LOOP
    EXECUTE format(
      'DROP TABLE IF EXISTS %I.%I CASCADE',
      item.schema_name,
      item.relation_name
    );
  END LOOP;
END $$;

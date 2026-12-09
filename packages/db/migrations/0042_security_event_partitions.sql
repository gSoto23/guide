-- Audit finding SCL-B-20. Migration 0002 created the security_event partitions for the month it ran
-- in and the next one, and nothing created later ones. From 2027-01-01, events would land in the
-- default partition, and the month's partition could then no longer be created: the default would
-- hold matching rows that the append-only trigger keeps in place.
--
-- The function could not have created them anyway: migration 0008 pinned its search_path to
-- `pg_catalog, public`, so its unqualified CREATE TABLE targeted pg_catalog and failed with
-- "permission denied for schema pg_catalog". It is redefined with schema-qualified names, then the
-- first quarter of 2027 is created. From then on the worker's monthly `security-event.partitions`
-- job keeps the table partitioned ahead. The function skips a month whose partition exists.
CREATE OR REPLACE FUNCTION security_event_create_partition(month_start date) RETURNS void
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
DECLARE
  from_date date := date_trunc('month', month_start)::date;
  to_date date := (date_trunc('month', month_start) + interval '1 month')::date;
  partition_name text := format('security_event_y%sm%s', to_char(from_date, 'YYYY'), to_char(from_date, 'MM'));
BEGIN
  IF to_regclass(format('public.%I', partition_name)) IS NULL THEN
    EXECUTE format(
      'CREATE TABLE public.%I PARTITION OF public.security_event FOR VALUES FROM (%L) TO (%L)',
      partition_name, from_date, to_date
    );
    EXECUTE format('REVOKE ALL ON public.%I FROM guidesk_app', partition_name);
  END IF;
END
$$;
--> statement-breakpoint
SELECT security_event_create_partition(DATE '2027-01-01');
--> statement-breakpoint
SELECT security_event_create_partition(DATE '2027-02-01');
--> statement-breakpoint
SELECT security_event_create_partition(DATE '2027-03-01');

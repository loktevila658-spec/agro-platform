-- Additive evidence storage. No foreign bounded-context DML or crop defaults.
CREATE SCHEMA weather;
CREATE FUNCTION weather.immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'WEATHER_IMMUTABLE'; END $$;
CREATE TABLE weather.policy (tenant_id uuid NOT NULL,id text NOT NULL,version text NOT NULL,hash text NOT NULL,data jsonb NOT NULL,PRIMARY KEY(tenant_id,id,version));
CREATE TRIGGER immutable_policy BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.policy FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TABLE weather.snapshot (
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,
 profile_id text NOT NULL,source_key text NOT NULL,content_hash text NOT NULL CHECK(length(content_hash)=64),
 source_policy jsonb NOT NULL,initial_freshness jsonb NOT NULL,snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),context jsonb NOT NULL CHECK(jsonb_typeof(context)='object'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,field_season_id,profile_id,source_key)
);
CREATE TABLE weather.ingestion (
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,
 data jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id)
);
CREATE TABLE weather.calculation (
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,
 policy_id text NOT NULL,policy_version text NOT NULL,policy_hash text NOT NULL,result jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id)
);
CREATE TABLE weather.calculation_input (
 tenant_id uuid NOT NULL,calculation_id uuid NOT NULL,snapshot_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,calculation_id,snapshot_id),
 FOREIGN KEY(tenant_id,calculation_id) REFERENCES weather.calculation(tenant_id,id),FOREIGN KEY(tenant_id,snapshot_id) REFERENCES weather.snapshot(tenant_id,id)
);
CREATE TABLE weather.correction (
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,old_id uuid NOT NULL,new_id uuid NOT NULL,reason text NOT NULL CHECK(length(reason)>0),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,old_id),CHECK(old_id<>new_id),
 FOREIGN KEY(tenant_id,old_id) REFERENCES weather.snapshot(tenant_id,id),FOREIGN KEY(tenant_id,new_id) REFERENCES weather.snapshot(tenant_id,id)
);
CREATE TABLE weather.command_idempotency (
 tenant_id uuid NOT NULL,idempotency_key text NOT NULL,action text NOT NULL,fingerprint text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(tenant_id,idempotency_key)
);
CREATE TABLE weather.audit (
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL,entity_id uuid NOT NULL,action text NOT NULL,actor_id uuid NOT NULL,reason text NOT NULL,data jsonb NOT NULL,correlation_id text NOT NULL,causation_id text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE weather.outbox_event (
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL,event_name text NOT NULL CHECK(event_name IN ('weather.ingestion.completed','weather.gdd.calculated','weather.snapshot.superseded')),event_version text NOT NULL CHECK(event_version='1.0.0'),producer text NOT NULL CHECK(producer='weather'),entity_id uuid NOT NULL,actor_id uuid NOT NULL,correlation_id text NOT NULL,causation_id text NOT NULL,occurred_at timestamptz NOT NULL,payload jsonb NOT NULL
);
CREATE INDEX weather_snapshot_context ON weather.snapshot(tenant_id,organization_id,field_season_id);
CREATE INDEX weather_calculation_context ON weather.calculation(tenant_id,organization_id,field_season_id);

CREATE TRIGGER immutable_snapshot BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.snapshot FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_ingestion BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.ingestion FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_calculation BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.calculation FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_input BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.calculation_input FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_correction BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.correction FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_receipt BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.command_idempotency FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.audit FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
CREATE TRIGGER immutable_outbox BEFORE UPDATE OR DELETE OR TRUNCATE ON weather.outbox_event FOR EACH STATEMENT EXECUTE FUNCTION weather.immutable();
ALTER TABLE platform_events.outbox_delivery DROP CONSTRAINT outbox_delivery_source_check;
ALTER TABLE platform_events.outbox_delivery ADD CONSTRAINT outbox_delivery_source_check CHECK(source IN ('org','identity','master-data','gis','land','farm','tasks','identity-tags','agronomy','agronomy-actual','scouting','weather'));

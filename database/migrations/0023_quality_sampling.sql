-- CR0102 approved early SOIL/PLANT owner; no LIMS or grain authority.
CREATE SCHEMA quality;
CREATE TABLE quality.sampling_profile (
 tenant_id uuid NOT NULL,field_season_id uuid NOT NULL,version text NOT NULL,body jsonb NOT NULL,
 PRIMARY KEY(tenant_id,field_season_id,version)
);
CREATE TABLE quality.sample (
 tenant_id uuid NOT NULL REFERENCES org.tenant(id),id uuid NOT NULL CHECK(substring(id::text,15,1)='7'),
 organization_id uuid NOT NULL,field_season_id uuid NOT NULL,human_identifier varchar(128) NOT NULL,
 sample_type text NOT NULL CHECK(sample_type IN ('SOIL','PLANT')),data jsonb NOT NULL,source_refs jsonb NOT NULL,profile jsonb NOT NULL,
 actor_id uuid NOT NULL,collected_at timestamptz NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,human_identifier)
);
CREATE TABLE quality.sample_head (
 tenant_id uuid NOT NULL,sample_id uuid NOT NULL,version bigint NOT NULL CHECK(version>0),state jsonb NOT NULL,last_event_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,sample_id),FOREIGN KEY(tenant_id,sample_id) REFERENCES quality.sample(tenant_id,id),
 CHECK(state->>'stage' IN ('COLLECTED','SEALED','IN_TRANSIT','RECEIVED_BY_LAB')),
 CHECK(state->>'condition' IN ('NORMAL','LOST','DAMAGED','TAMPERED'))
);
CREATE TABLE quality.custody_event (
 tenant_id uuid NOT NULL,sample_id uuid NOT NULL,id uuid NOT NULL,version bigint NOT NULL,event_type text NOT NULL CHECK(event_type IN ('COLLECTED','SEALED','HANDED_OVER','RECEIVED','RECEIVED_BY_LAB','LOST','DAMAGED','TAMPERED')),
 command_id uuid NOT NULL,actor_id uuid NOT NULL,occurred_at timestamptz NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 data jsonb NOT NULL,before_state jsonb,after_state jsonb NOT NULL,provenance jsonb NOT NULL,reason text NOT NULL,
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,sample_id,version),UNIQUE(tenant_id,command_id),
 FOREIGN KEY(tenant_id,sample_id) REFERENCES quality.sample(tenant_id,id)
);
CREATE TABLE quality.command_receipt (
 tenant_id uuid NOT NULL,idempotency_key text NOT NULL,command_id uuid NOT NULL,actor_id uuid NOT NULL,payload_hash text NOT NULL,result jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,idempotency_key),UNIQUE(tenant_id,command_id)
);
CREATE TABLE quality.audit (
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL,sample_id uuid NOT NULL,event_id uuid NOT NULL,actor_id uuid NOT NULL,action text NOT NULL,
 before_value jsonb,after_value jsonb NOT NULL,reason text NOT NULL,command_id uuid NOT NULL,correlation_id text NOT NULL,causation_id text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),FOREIGN KEY(tenant_id,sample_id) REFERENCES quality.sample(tenant_id,id)
);
CREATE TABLE quality.outbox_event (
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL REFERENCES org.tenant(id),event_name text NOT NULL CHECK(event_name IN ('quality.sample.created','quality.sample.custody.recorded','quality.sample.received')),
 event_version text NOT NULL,producer text NOT NULL CHECK(producer='quality'),entity_id uuid NOT NULL,actor_id uuid NOT NULL,
 correlation_id text NOT NULL,causation_id text NOT NULL,occurred_at timestamptz NOT NULL,payload jsonb NOT NULL
);
CREATE INDEX quality_sample_context ON quality.sample(tenant_id,organization_id,field_season_id,id);
CREATE INDEX quality_custody_history ON quality.custody_event(tenant_id,sample_id,version);
CREATE FUNCTION quality.immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'QUALITY_IMMUTABLE_PROVENANCE'; END $$;
CREATE TRIGGER immutable_profile BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.sampling_profile FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE TRIGGER immutable_sample BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.sample FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE TRIGGER immutable_custody BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.custody_event FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE TRIGGER immutable_receipt BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.command_receipt FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.audit FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE TRIGGER immutable_outbox BEFORE UPDATE OR DELETE OR TRUNCATE ON quality.outbox_event FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
CREATE FUNCTION quality.head_identity() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.sample_id<>OLD.sample_id THEN RAISE EXCEPTION 'QUALITY_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER immutable_head_identity BEFORE UPDATE ON quality.sample_head FOR EACH ROW EXECUTE FUNCTION quality.head_identity();
CREATE TRIGGER immutable_head_delete BEFORE DELETE OR TRUNCATE ON quality.sample_head FOR EACH STATEMENT EXECUTE FUNCTION quality.immutable();
ALTER TABLE identity_tags.tag DROP CONSTRAINT tag_entity_type_check;
ALTER TABLE identity_tags.tag ADD CONSTRAINT tag_entity_type_check CHECK(entity_type IN ('Material','QualitySample'));
ALTER TABLE identity_tags.command_idempotency DROP CONSTRAINT command_idempotency_entity_type_check;
ALTER TABLE identity_tags.command_idempotency ADD CONSTRAINT command_idempotency_entity_type_check CHECK(entity_type IN ('Material','QualitySample'));
ALTER TABLE platform_events.outbox_delivery DROP CONSTRAINT outbox_delivery_source_check;
ALTER TABLE platform_events.outbox_delivery ADD CONSTRAINT outbox_delivery_source_check CHECK(source IN ('org','identity','master-data','gis','land','farm','tasks','identity-tags','agronomy','agronomy-actual','scouting','weather','remote-sensing','quality'));

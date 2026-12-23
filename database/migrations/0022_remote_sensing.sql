-- Owned observation metadata/numeric results only. No raw/derived raster objects.
CREATE SCHEMA remote_sensing;
CREATE FUNCTION remote_sensing.immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'REMOTE_SENSING_IMMUTABLE'; END $$;
CREATE TABLE remote_sensing.profile(tenant_id uuid NOT NULL,id text NOT NULL,version text NOT NULL,hash text NOT NULL,data jsonb NOT NULL,PRIMARY KEY(tenant_id,id,version));
CREATE TABLE remote_sensing.scene(
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,
 source_key text NOT NULL,content_hash text NOT NULL,snapshot jsonb NOT NULL,details jsonb NOT NULL,context jsonb NOT NULL,profile jsonb NOT NULL,
 footprint geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(footprint) AND NOT ST_IsEmpty(footprint)),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,field_season_id,source_key)
);
CREATE INDEX rs_scene_spatial ON remote_sensing.scene USING gist(footprint);
CREATE INDEX rs_scene_context ON remote_sensing.scene(tenant_id,organization_id,field_season_id);
CREATE TABLE remote_sensing.job(
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,scene_id uuid NOT NULL,actor_id uuid NOT NULL,
 request jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id),
 FOREIGN KEY(tenant_id,scene_id) REFERENCES remote_sensing.scene(tenant_id,id)
);
CREATE TABLE remote_sensing.job_state(
 tenant_id uuid NOT NULL,job_id uuid NOT NULL,status text NOT NULL CHECK(status IN('QUEUED','RETRY','SUCCEEDED','UNCALCULATED','FAILED')),
 attempts integer NOT NULL CHECK(attempts>=0 AND attempts<=10),next_attempt_at timestamptz NOT NULL,code text,
 PRIMARY KEY(tenant_id,job_id),FOREIGN KEY(tenant_id,job_id) REFERENCES remote_sensing.job(tenant_id,id)
);
CREATE INDEX rs_job_ready ON remote_sensing.job_state(next_attempt_at,tenant_id,job_id) WHERE status IN('QUEUED','RETRY');
CREATE TABLE remote_sensing.result(
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,job_id uuid NOT NULL,scene_id uuid NOT NULL,
 data jsonb NOT NULL,processed_at timestamptz NOT NULL,PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,job_id),
 FOREIGN KEY(tenant_id,job_id) REFERENCES remote_sensing.job(tenant_id,id),FOREIGN KEY(tenant_id,scene_id) REFERENCES remote_sensing.scene(tenant_id,id)
);
CREATE INDEX rs_result_context ON remote_sensing.result(tenant_id,organization_id,field_season_id,processed_at);
CREATE TABLE remote_sensing.anomaly(
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,result_id uuid NOT NULL,
 geometry geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry)),
 data jsonb NOT NULL,PRIMARY KEY(tenant_id,id),FOREIGN KEY(tenant_id,result_id) REFERENCES remote_sensing.result(tenant_id,id)
);
CREATE INDEX rs_anomaly_spatial ON remote_sensing.anomaly USING gist(geometry);
CREATE TABLE remote_sensing.correction(
 tenant_id uuid NOT NULL,id uuid NOT NULL,organization_id uuid NOT NULL,field_season_id uuid NOT NULL,old_id uuid NOT NULL,new_id uuid NOT NULL,reason text NOT NULL CHECK(length(reason)>0),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,old_id),CHECK(old_id<>new_id),
 FOREIGN KEY(tenant_id,old_id) REFERENCES remote_sensing.scene(tenant_id,id),FOREIGN KEY(tenant_id,new_id) REFERENCES remote_sensing.scene(tenant_id,id)
);
CREATE TABLE remote_sensing.command_idempotency(tenant_id uuid NOT NULL,idempotency_key text NOT NULL,action text NOT NULL,fingerprint text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(tenant_id,idempotency_key));
CREATE TABLE remote_sensing.audit(id uuid PRIMARY KEY,tenant_id uuid NOT NULL,entity_id uuid NOT NULL,actor_id uuid NOT NULL,reason text NOT NULL,data jsonb NOT NULL,correlation_id text NOT NULL,causation_id text NOT NULL,occurred_at timestamptz NOT NULL);
CREATE TABLE remote_sensing.outbox_event(
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL,event_name text NOT NULL CHECK(event_name IN('remote_sensing.scene.registered','remote_sensing.index.processed','remote_sensing.anomaly.detected','remote_sensing.scene.superseded','remote_sensing.job.created')),
 event_version text NOT NULL CHECK(event_version='1.0.0'),producer text NOT NULL CHECK(producer='remote-sensing'),entity_id uuid NOT NULL,actor_id uuid NOT NULL,correlation_id text NOT NULL,causation_id text NOT NULL,occurred_at timestamptz NOT NULL,payload jsonb NOT NULL
);
CREATE FUNCTION remote_sensing.record_effect(t uuid,e uuid,a uuid,reason text,correlation text,causation text,event_name text,data jsonb,at_time timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE event_id uuid:=gen_random_uuid();
BEGIN
 INSERT INTO remote_sensing.audit VALUES(gen_random_uuid(),t,e,a,reason,data,correlation,causation,at_time);
 INSERT INTO remote_sensing.outbox_event VALUES(event_id,t,event_name,'1.0.0','remote-sensing',e,a,correlation,causation,at_time,jsonb_build_object('eventId',event_id,'entityId',e,'revisionId',e,'revision','1','tenantId',t,'actorId',a,'correlationId',correlation,'causationId',causation,'occurredAt',at_time));
END $$;
CREATE TRIGGER immutable_profile BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.profile FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_scene BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.scene FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_job BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.job FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_result BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.result FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_anomaly BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.anomaly FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_correction BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.correction FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_receipt BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.command_idempotency FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.audit FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
CREATE TRIGGER immutable_outbox BEFORE UPDATE OR DELETE OR TRUNCATE ON remote_sensing.outbox_event FOR EACH STATEMENT EXECUTE FUNCTION remote_sensing.immutable();
ALTER TABLE platform_events.outbox_delivery DROP CONSTRAINT outbox_delivery_source_check;
ALTER TABLE platform_events.outbox_delivery ADD CONSTRAINT outbox_delivery_source_check CHECK(source IN('org','identity','master-data','gis','land','farm','tasks','identity-tags','agronomy','agronomy-actual','scouting','weather','remote-sensing'));

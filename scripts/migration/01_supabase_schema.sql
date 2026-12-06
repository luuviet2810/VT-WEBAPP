-- ============================================================
-- VT AUTO — Stage 2 Target Schema for Supabase PostgreSQL (PG 17)
-- Source of Truth: Live Neon PostgreSQL catalog (neondb, 2026-12-06)
-- Target Project: yagemqvxkgowmjemzxzo
--
-- Rules enforced:
--   1. Derived from live Neon schema (NOT replaying 42 legacy migrations)
--   2. PG 17 compatible (inline NOT NULL, no PG18 contype='n')
--   3. Preserves all enums, PKs, UNIQUEs, CHECKs, FKs, indexes, sequences, views
--   4. Does NOT overwrite Supabase auth, storage, or system schemas
--   5. Keeps duplicate plates (no UNIQUE constraint on vehicles.plate)
--   6. Does NOT recreate legacy vehicles_import triggers
--   7. Keeps empty vehicle_images structure & includes out-of-band DDL
--      (users.password_hash, auth_login_attempts, vehicles.is_coming_soon)
-- ============================================================

BEGIN;

-- ============================================================
-- 1. ENUM TYPES (7)
-- ============================================================

DO $$ BEGIN
  CREATE TYPE public."activity_action" AS ENUM (
    'create', 'update', 'delete',
    'login', 'logout', 'register',
    'check_in', 'check_out',
    'move_vehicle', 'check_sheet_in', 'check_sheet_out',
    'approve', 'reject', 'enable', 'disable'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."checksheet_type" AS ENUM ('in', 'out');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."task_priority" AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."task_status" AS ENUM ('todo', 'doing', 'done');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."user_role" AS ENUM ('admin', 'staff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."user_status" AS ENUM ('pending', 'approved', 'rejected', 'disabled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."vehicle_status" AS ENUM ('available', 'deposited', 'sold');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 2. SEQUENCES
-- ============================================================

CREATE SEQUENCE IF NOT EXISTS public."vehicles_import_id_seq"
  AS bigint
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 9223372036854775807
  START WITH 1
  NO CYCLE;

-- ============================================================
-- 3. TABLES (21 operational tables in public schema)
-- ============================================================

CREATE TABLE IF NOT EXISTS public."positions" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "positions_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."users" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "auth_id" text,
  "name" text NOT NULL,
  "phone" text,
  "email" text,
  "avatar" text,
  "role" public."user_role" NOT NULL DEFAULT 'staff'::public."user_role",
  "is_admin" boolean NOT NULL DEFAULT false,
  "status" public."user_status" NOT NULL DEFAULT 'pending'::public."user_status",
  "disabled" boolean NOT NULL DEFAULT false,
  "passkey_enabled" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "password_hash" text,
  CONSTRAINT "users_pkey" PRIMARY KEY (id),
  CONSTRAINT "users_auth_id_key" UNIQUE (auth_id),
  CONSTRAINT "users_email_key" UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS public."passkeys" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "credential_id" text NOT NULL,
  "public_key" text NOT NULL,
  "counter" bigint NOT NULL DEFAULT 0,
  "device_name" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "passkeys_pkey" PRIMARY KEY (id),
  CONSTRAINT "passkeys_credential_id_key" UNIQUE (credential_id)
);

CREATE TABLE IF NOT EXISTS public."locations" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "locations_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."settings" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "work_start_hour" time without time zone NOT NULL DEFAULT '08:30:00'::time without time zone,
  "work_end_hour" time without time zone NOT NULL DEFAULT '17:30:00'::time without time zone,
  "work_hours_per_day" integer NOT NULL DEFAULT 8,
  "gps_radius_meters" integer NOT NULL DEFAULT 200,
  "overtime_multiplier" numeric(3,2) NOT NULL DEFAULT 1.50,
  "night_overtime_multiplier" numeric(3,2) NOT NULL DEFAULT 2.00,
  "late_penalty_30min" boolean NOT NULL DEFAULT true,
  "company_name" text NOT NULL DEFAULT 'Gara xe của tôi'::text,
  "company_phone" text NOT NULL DEFAULT ''::text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "settings_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."website_settings" (
  "id" integer NOT NULL DEFAULT 1,
  "office_address_1" text NOT NULL DEFAULT ''::text,
  "office_address_2" text NOT NULL DEFAULT ''::text,
  "phone_display" text NOT NULL DEFAULT ''::text,
  "phone_raw" text NOT NULL DEFAULT ''::text,
  "kakao_url" text NOT NULL DEFAULT ''::text,
  "tiktok_url" text NOT NULL DEFAULT ''::text,
  "tiktok_display" text NOT NULL DEFAULT ''::text,
  "facebook_url" text NOT NULL DEFAULT ''::text,
  "messenger_url" text NOT NULL DEFAULT ''::text,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "website_settings_single_row" CHECK (id = 1),
  CONSTRAINT "website_settings_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."vehicle_option_defs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "group_key" text NOT NULL,
  "group_label" text NOT NULL,
  "key" text NOT NULL,
  "label" text NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  CONSTRAINT "vehicle_option_defs_pkey" PRIMARY KEY (id),
  CONSTRAINT "vehicle_option_defs_key_key" UNIQUE (key)
);

CREATE TABLE IF NOT EXISTS public."auth_login_attempts" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "identifier" text NOT NULL,
  "attempted_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "auth_login_attempts_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."notifications" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid,
  "type" text NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "read" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "data" jsonb,
  CONSTRAINT "notifications_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."activity_logs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid,
  "action" public."activity_action" NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" uuid,
  "description" text,
  "metadata" jsonb,
  "ip_address" text,
  "user_agent" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "activity_logs_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."attendance" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "date" date NOT NULL,
  "check_in" time without time zone,
  "check_out" time without time zone,
  "note" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "attendance_pkey" PRIMARY KEY (id),
  CONSTRAINT "attendance_user_id_date_key" UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS public."vehicles" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "plate" text NOT NULL,
  "model" text NOT NULL,
  "year" integer,
  "fuel_type" text,
  "displacement" text,
  "mileage" text,
  "color" text,
  "cost_price" bigint DEFAULT 0,
  "sell_price" bigint DEFAULT 0,
  "status" public."vehicle_status" NOT NULL DEFAULT 'available'::public."vehicle_status",
  "position_id" uuid,
  "assignee_id" uuid,
  "note" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "sold_date" date,
  "yard_position" text,
  "images_deleted_at" timestamp with time zone,
  "song_nung_expiry_date" date,
  "registration_expiry_date" date,
  "is_public" boolean NOT NULL DEFAULT false,
  "options" jsonb,
  "brand" text,
  "public_sort_order" integer,
  "options_checked" boolean NOT NULL DEFAULT false,
  "is_coming_soon" boolean NOT NULL DEFAULT false,
  CONSTRAINT "vehicles_fuel_type_check" CHECK (fuel_type = ANY (ARRAY['Xăng'::text, 'Dầu'::text, 'Ga'::text, 'Hybrid'::text, 'Điện'::text])),
  CONSTRAINT "vehicles_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."vehicles_import" (
  "id" bigint NOT NULL DEFAULT nextval('public."vehicles_import_id_seq"'::regclass),
  "plate" text,
  "model" text,
  "year" integer,
  "fuel_type" text,
  "displacement" text,
  "mileage" text,
  "color" text,
  "cost_price" bigint,
  "sell_price" bigint,
  "status" text,
  "created_at" timestamp with time zone DEFAULT now(),
  CONSTRAINT "vehicles_import_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."vehicle_images" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vehicle_id" uuid NOT NULL,
  "path" text NOT NULL,
  "bucket" text NOT NULL DEFAULT 'vehicle-images'::text,
  "url" text NOT NULL,
  "thumbnail" text,
  "size_bytes" bigint,
  "mime_type" text,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "category" text DEFAULT 'vehicle'::text,
  "subtype" text,
  "resolved" boolean DEFAULT false,
  "song_nung_expiry_date" date,
  CONSTRAINT "vehicle_images_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."vehicle_documents" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vehicle_id" uuid NOT NULL,
  "label" text,
  "path" text NOT NULL,
  "bucket" text NOT NULL DEFAULT 'vehicle-documents'::text,
  "url" text NOT NULL,
  "size_bytes" bigint,
  "mime_type" text,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "vehicle_documents_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."vehicle_workflow_logs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vehicle_id" uuid NOT NULL,
  "status" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_by" text,
  CONSTRAINT "vehicle_workflow_logs_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."move_logs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vehicle_id" uuid NOT NULL,
  "from_position_id" uuid,
  "to_position_id" uuid NOT NULL,
  "user_id" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "move_logs_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."check_sheets" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "vehicle_id" uuid NOT NULL,
  "type" public."checksheet_type" NOT NULL,
  "checker_id" uuid,
  "check_date" date NOT NULL,
  "fuel_level" text,
  "screen" text,
  "rear_camera" text,
  "hipass" text,
  "rear_sensor" text,
  "dashcam" text,
  "interior" jsonb,
  "exterior" jsonb,
  "exterior_photos" jsonb,
  "out_check" jsonb,
  "out_notes" text,
  "input_acquy_soh" integer,
  "input_acquy_soc" integer,
  "acquy_soh" integer,
  "acquy_soc" integer,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "input_dieu_hoa" jsonb,
  "input_suoi_ghe" jsonb,
  "input_tire_state" jsonb,
  "input_notes" text,
  "out_tire_state" jsonb,
  "song_nung_result_status" text,
  "key_type" text,
  "smartkey_status" text,
  "out_key_type" text,
  "out_smartkey_status" text,
  "undercarriage_status" text,
  "input_tire_inflated" text,
  "output_tire_inflated" text,
  "cabin_air_filter" text,
  "engine_oil_level" text,
  "engine_air_filter" text,
  "input_den_pha_cot" text,
  "input_motor_guong_nut_bam" text,
  "input_cua_so" text,
  "input_ghe_chinh_dien" text,
  CONSTRAINT "check_sheets_acquy_soc_check" CHECK (acquy_soc >= 0 AND acquy_soc <= 100),
  CONSTRAINT "check_sheets_acquy_soh_check" CHECK (acquy_soh >= 0 AND acquy_soh <= 100),
  CONSTRAINT "check_sheets_dashcam_check" CHECK (dashcam = ANY (ARRAY['good'::text, 'maybe'::text, 'none'::text])),
  CONSTRAINT "check_sheets_fuel_level_check" CHECK (fuel_level = ANY (ARRAY['empty'::text, 'quarter'::text, 'half'::text, 'full'::text])),
  CONSTRAINT "check_sheets_hipass_check" CHECK (hipass = ANY (ARRAY['mirror'::text, 'device'::text, 'none'::text])),
  CONSTRAINT "check_sheets_input_acquy_soc_check" CHECK (input_acquy_soc >= 0 AND input_acquy_soc <= 100),
  CONSTRAINT "check_sheets_input_acquy_soh_check" CHECK (input_acquy_soh >= 0 AND input_acquy_soh <= 100),
  CONSTRAINT "check_sheets_rear_camera_check" CHECK (rear_camera = ANY (ARRAY['ok'::text, 'blurry'::text, 'broken'::text])),
  CONSTRAINT "check_sheets_rear_sensor_check" CHECK (rear_sensor = ANY (ARRAY['ok'::text, 'broken'::text, 'none'::text])),
  CONSTRAINT "check_sheets_screen_check" CHECK (screen = ANY (ARRAY['normal'::text, 'android'::text, 'broken'::text])),
  CONSTRAINT "check_sheets_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."checksheet_logs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "checksheet_id" uuid NOT NULL,
  "editor_id" uuid,
  "field" text NOT NULL,
  "old_value" jsonb,
  "new_value" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "checksheet_logs_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."tasks" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "title" text NOT NULL,
  "description" text,
  "checklist" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "priority" public."task_priority" NOT NULL DEFAULT 'medium'::public."task_priority",
  "status" public."task_status" NOT NULL DEFAULT 'todo'::public."task_status",
  "assignee_id" uuid,
  "vehicle_id" uuid,
  "due_date" date,
  "due_time" time without time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "rule_id" text,
  "source" text DEFAULT 'manual'::text,
  "deferred" boolean DEFAULT false,
  "sold_handled" boolean NOT NULL DEFAULT false,
  "vehicle_model_snapshot" text,
  "vehicle_plate_snapshot" text,
  CONSTRAINT "tasks_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."task_activity_logs" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "task_id" uuid NOT NULL,
  "user_id" uuid,
  "action" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "task_activity_logs_pkey" PRIMARY KEY (id)
);

-- ============================================================
-- 4. SEQUENCE OWNERSHIP
-- ============================================================

ALTER SEQUENCE public."vehicles_import_id_seq" OWNED BY public."vehicles_import"."id";

-- ============================================================
-- 5. FOREIGN KEY CONSTRAINTS (21)
-- ============================================================

ALTER TABLE public."passkeys" DROP CONSTRAINT IF EXISTS "passkeys_user_id_fkey";
ALTER TABLE public."passkeys" ADD CONSTRAINT "passkeys_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE CASCADE;

ALTER TABLE public."notifications" DROP CONSTRAINT IF EXISTS "notifications_user_id_fkey";
ALTER TABLE public."notifications" ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."activity_logs" DROP CONSTRAINT IF EXISTS "activity_logs_user_id_fkey";
ALTER TABLE public."activity_logs" ADD CONSTRAINT "activity_logs_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."attendance" DROP CONSTRAINT IF EXISTS "attendance_user_id_fkey";
ALTER TABLE public."attendance" ADD CONSTRAINT "attendance_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE CASCADE;

ALTER TABLE public."vehicles" DROP CONSTRAINT IF EXISTS "vehicles_assignee_id_fkey";
ALTER TABLE public."vehicles" ADD CONSTRAINT "vehicles_assignee_id_fkey"
  FOREIGN KEY (assignee_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."vehicles" DROP CONSTRAINT IF EXISTS "vehicles_position_id_fkey";
ALTER TABLE public."vehicles" ADD CONSTRAINT "vehicles_position_id_fkey"
  FOREIGN KEY (position_id) REFERENCES public."positions"(id) ON DELETE SET NULL;

ALTER TABLE public."vehicle_images" DROP CONSTRAINT IF EXISTS "vehicle_images_vehicle_id_fkey";
ALTER TABLE public."vehicle_images" ADD CONSTRAINT "vehicle_images_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE CASCADE;

ALTER TABLE public."vehicle_documents" DROP CONSTRAINT IF EXISTS "vehicle_documents_vehicle_id_fkey";
ALTER TABLE public."vehicle_documents" ADD CONSTRAINT "vehicle_documents_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE CASCADE;

ALTER TABLE public."vehicle_workflow_logs" DROP CONSTRAINT IF EXISTS "vehicle_workflow_logs_vehicle_id_fkey";
ALTER TABLE public."vehicle_workflow_logs" ADD CONSTRAINT "vehicle_workflow_logs_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE CASCADE;

ALTER TABLE public."move_logs" DROP CONSTRAINT IF EXISTS "move_logs_from_position_id_fkey";
ALTER TABLE public."move_logs" ADD CONSTRAINT "move_logs_from_position_id_fkey"
  FOREIGN KEY (from_position_id) REFERENCES public."positions"(id) ON DELETE SET NULL;

ALTER TABLE public."move_logs" DROP CONSTRAINT IF EXISTS "move_logs_to_position_id_fkey";
ALTER TABLE public."move_logs" ADD CONSTRAINT "move_logs_to_position_id_fkey"
  FOREIGN KEY (to_position_id) REFERENCES public."positions"(id) ON DELETE SET NULL;

ALTER TABLE public."move_logs" DROP CONSTRAINT IF EXISTS "move_logs_user_id_fkey";
ALTER TABLE public."move_logs" ADD CONSTRAINT "move_logs_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."move_logs" DROP CONSTRAINT IF EXISTS "move_logs_vehicle_id_fkey";
ALTER TABLE public."move_logs" ADD CONSTRAINT "move_logs_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE CASCADE;

ALTER TABLE public."check_sheets" DROP CONSTRAINT IF EXISTS "check_sheets_checker_id_fkey";
ALTER TABLE public."check_sheets" ADD CONSTRAINT "check_sheets_checker_id_fkey"
  FOREIGN KEY (checker_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."check_sheets" DROP CONSTRAINT IF EXISTS "check_sheets_vehicle_id_fkey";
ALTER TABLE public."check_sheets" ADD CONSTRAINT "check_sheets_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE CASCADE;

ALTER TABLE public."checksheet_logs" DROP CONSTRAINT IF EXISTS "checksheet_logs_checksheet_id_fkey";
ALTER TABLE public."checksheet_logs" ADD CONSTRAINT "checksheet_logs_checksheet_id_fkey"
  FOREIGN KEY (checksheet_id) REFERENCES public."check_sheets"(id) ON DELETE CASCADE;

ALTER TABLE public."checksheet_logs" DROP CONSTRAINT IF EXISTS "checksheet_logs_editor_id_fkey";
ALTER TABLE public."checksheet_logs" ADD CONSTRAINT "checksheet_logs_editor_id_fkey"
  FOREIGN KEY (editor_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."tasks" DROP CONSTRAINT IF EXISTS "tasks_assignee_id_fkey";
ALTER TABLE public."tasks" ADD CONSTRAINT "tasks_assignee_id_fkey"
  FOREIGN KEY (assignee_id) REFERENCES public."users"(id) ON DELETE SET NULL;

ALTER TABLE public."tasks" DROP CONSTRAINT IF EXISTS "tasks_vehicle_id_fkey";
ALTER TABLE public."tasks" ADD CONSTRAINT "tasks_vehicle_id_fkey"
  FOREIGN KEY (vehicle_id) REFERENCES public."vehicles"(id) ON DELETE SET NULL;

ALTER TABLE public."task_activity_logs" DROP CONSTRAINT IF EXISTS "task_activity_logs_task_id_fkey";
ALTER TABLE public."task_activity_logs" ADD CONSTRAINT "task_activity_logs_task_id_fkey"
  FOREIGN KEY (task_id) REFERENCES public."tasks"(id) ON DELETE CASCADE;

ALTER TABLE public."task_activity_logs" DROP CONSTRAINT IF EXISTS "task_activity_logs_user_id_fkey";
ALTER TABLE public."task_activity_logs" ADD CONSTRAINT "task_activity_logs_user_id_fkey"
  FOREIGN KEY (user_id) REFERENCES public."users"(id) ON DELETE SET NULL;

-- ============================================================
-- 6. SECONDARY & PARTIAL INDEXES (all live indexes preserved)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON public.activity_logs USING btree (action);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity_id ON public.activity_logs USING btree (entity_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity_type ON public.activity_logs USING btree (entity_type);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON public.activity_logs USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance USING btree (date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_user_id ON public.attendance USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup ON public.auth_login_attempts USING btree (identifier, attempted_at DESC);

CREATE INDEX IF NOT EXISTS idx_check_sheets_check_date ON public.check_sheets USING btree (check_date DESC);
CREATE INDEX IF NOT EXISTS idx_check_sheets_checker_id ON public.check_sheets USING btree (checker_id);
CREATE INDEX IF NOT EXISTS idx_check_sheets_created_at ON public.check_sheets USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_check_sheets_type ON public.check_sheets USING btree (type);
CREATE INDEX IF NOT EXISTS idx_check_sheets_vehicle_id ON public.check_sheets USING btree (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_checksheet_logs_checksheet_id ON public.checksheet_logs USING btree (checksheet_id);
CREATE INDEX IF NOT EXISTS idx_checksheet_logs_created_at ON public.checksheet_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checksheet_logs_editor_id ON public.checksheet_logs USING btree (editor_id);

CREATE INDEX IF NOT EXISTS idx_locations_sort_order ON public.locations USING btree (sort_order);

CREATE INDEX IF NOT EXISTS idx_move_logs_created_at ON public.move_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_move_logs_vehicle_id ON public.move_logs USING btree (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON public.notifications USING btree (read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_passkeys_user_id ON public.passkeys USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_positions_sort_order ON public.positions USING btree (sort_order);

CREATE INDEX IF NOT EXISTS idx_task_activity_logs_created_at ON public.task_activity_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_activity_logs_task_id ON public.task_activity_logs USING btree (task_id);
CREATE INDEX IF NOT EXISTS idx_task_activity_logs_user_id ON public.task_activity_logs USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_tasks_assignee_id ON public.tasks USING btree (assignee_id);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON public.tasks USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON public.tasks USING btree (due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON public.tasks USING btree (priority);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON public.tasks USING btree (status);
CREATE INDEX IF NOT EXISTS idx_tasks_vehicle_id ON public.tasks USING btree (vehicle_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_vehicle_rule ON public.tasks USING btree (vehicle_id, rule_id) WHERE (rule_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_users_auth_id ON public.users USING btree (auth_id);
CREATE INDEX IF NOT EXISTS idx_users_disabled ON public.users USING btree (disabled);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users USING btree (email);
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON public.users USING btree (is_admin);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users USING btree (role);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users USING btree (status);

CREATE INDEX IF NOT EXISTS idx_vehicle_documents_sort_order ON public.vehicle_documents USING btree (sort_order);
CREATE INDEX IF NOT EXISTS idx_vehicle_documents_vehicle_id ON public.vehicle_documents USING btree (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_vehicle_images_category ON public.vehicle_images USING btree (category);
CREATE INDEX IF NOT EXISTS idx_vehicle_images_sort_order ON public.vehicle_images USING btree (sort_order);
CREATE INDEX IF NOT EXISTS idx_vehicle_images_vehicle_id ON public.vehicle_images USING btree (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_vehicles_assignee_id ON public.vehicles USING btree (assignee_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_created_at ON public.vehicles USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vehicles_is_public ON public.vehicles USING btree (is_public);
CREATE INDEX IF NOT EXISTS idx_vehicles_position_id ON public.vehicles USING btree (position_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON public.vehicles USING btree (status);
CREATE INDEX IF NOT EXISTS vehicles_plate_idx ON public.vehicles USING btree (plate);

-- ============================================================
-- 7. PUBLIC READ VIEWS (read by Express Backend public.controller.ts)
--    Note: NO GRANT SELECT to anon/authenticated here (see 02_supabase_security.sql)
-- ============================================================

CREATE OR REPLACE VIEW public."public_vehicle_images" AS
SELECT
  i.id,
  i.vehicle_id,
  i.url,
  i.thumbnail,
  i.sort_order
FROM public.vehicle_images i
JOIN public.vehicles v ON v.id = i.vehicle_id
WHERE i.category = 'website'::text
  AND v.is_public = true
  AND v.status <> 'sold'::public."vehicle_status"
  AND v.status <> 'deposited'::public."vehicle_status";

CREATE OR REPLACE VIEW public."public_vehicles" AS
SELECT
  id,
  model,
  brand,
  year,
  fuel_type,
  mileage,
  color,
  CASE
    WHEN is_coming_soon = true THEN NULL::bigint
    ELSE sell_price
  END AS sell_price,
  options,
  created_at,
  updated_at,
  public_sort_order,
  is_coming_soon
FROM public.vehicles
WHERE is_public = true
  AND status <> 'sold'::public."vehicle_status"
  AND status <> 'deposited'::public."vehicle_status";

COMMIT;

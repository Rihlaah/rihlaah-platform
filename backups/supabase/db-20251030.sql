


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") RETURNS TABLE("id" "uuid", "auth_user_id" "uuid", "voornaam" "text", "achternaam" "text", "email" "text", "role" "text", "status" "text", "organisatie_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- This function runs with elevated privileges to bypass RLS
  -- It's safe because it only returns the user's own data
  RETURN QUERY
  SELECT 
    u.id,
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.role,
    u.status,
    u.organisatie_id
  FROM users u
  WHERE u.auth_user_id = user_auth_id;
END;
$$;


ALTER FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_guides_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_guides_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_user_last_login"("user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    -- Update last_login in users table for all user types
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$;


ALTER FUNCTION "public"."update_user_last_login"("user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") IS 'Updates last_login timestamp in users table for all user roles (admin, organisator, guide, pilgrim)';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."activiteiten" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reis_id" "uuid" NOT NULL,
    "datum" "date" NOT NULL,
    "tijd" time without time zone NOT NULL,
    "naam" "text" NOT NULL,
    "omschrijving" "text" NOT NULL,
    "opmerkingen" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_manual" boolean DEFAULT false
);


ALTER TABLE "public"."activiteiten" OWNER TO "postgres";


COMMENT ON TABLE "public"."activiteiten" IS 'Table to store trip schedule activities for each day of a trip.';



COMMENT ON COLUMN "public"."activiteiten"."reis_id" IS 'Foreign key to the trips table, linking an activity to a specific trip.';



COMMENT ON COLUMN "public"."activiteiten"."datum" IS 'Date when the activity takes place.';



COMMENT ON COLUMN "public"."activiteiten"."tijd" IS 'Time when the activity takes place.';



COMMENT ON COLUMN "public"."activiteiten"."naam" IS 'Name/title of the activity.';



COMMENT ON COLUMN "public"."activiteiten"."omschrijving" IS 'Detailed description of the activity.';



COMMENT ON COLUMN "public"."activiteiten"."opmerkingen" IS 'Optional remarks or notes about the activity.';



COMMENT ON COLUMN "public"."activiteiten"."is_manual" IS 'Indicates whether this activity was manually created by a user (true) or system-generated (false)';



CREATE TABLE IF NOT EXISTS "public"."activiteiten_backup" (
    "id" "uuid",
    "reis_id" "uuid",
    "datum" "date",
    "tijd" time without time zone,
    "naam" "text",
    "omschrijving" "text",
    "opmerkingen" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "is_manual" boolean
);


ALTER TABLE "public"."activiteiten_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_metadata" (
    "backup_id" integer NOT NULL,
    "backup_date" timestamp without time zone DEFAULT "now"(),
    "backup_purpose" "text" DEFAULT 'RLS Enablement Backup'::"text",
    "tables_backed_up" "text"[] DEFAULT ARRAY['users'::"text", 'organisaties'::"text", 'trips'::"text", 'pilgrims'::"text", 'groups'::"text", 'activiteiten'::"text", 'room_availability'::"text", 'room_assignments'::"text", 'room_type_counts'::"text", 'guides'::"text", 'guide_documents'::"text", 'guide_travels'::"text", 'trip_pilgrims'::"text", 'group_pilgrims'::"text", 'trip_settings'::"text", 'trip_accommodations'::"text", 'trip_flights'::"text", 'trip_transport'::"text", 'organization_subscriptions'::"text", 'subscription_plans'::"text", 'pilgrim_documents'::"text", 'pilgrim_notes'::"text", 'pilgrim_relationships'::"text", 'unassigned_pilgrim_reasons'::"text"]
);


ALTER TABLE "public"."backup_metadata" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."backup_metadata_backup_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."backup_metadata_backup_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."backup_metadata_backup_id_seq" OWNED BY "public"."backup_metadata"."backup_id";



CREATE TABLE IF NOT EXISTS "public"."group_pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "group_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."group_pilgrims" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."group_pilgrims_backup" (
    "id" "uuid",
    "group_id" "uuid",
    "pilgrim_id" "uuid",
    "assigned_at" timestamp with time zone
);


ALTER TABLE "public"."group_pilgrims_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."groups" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "group_name" character varying(50) NOT NULL,
    "guide_id" "uuid",
    "max_pilgrims" integer DEFAULT 15 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."groups" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."groups_backup" (
    "id" "uuid",
    "trip_id" "uuid",
    "group_name" character varying(50),
    "guide_id" "uuid",
    "max_pilgrims" integer,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."groups_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guide_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "guide_id" "uuid" NOT NULL,
    "document_name" character varying(255) NOT NULL,
    "document_url" character varying(500) NOT NULL,
    "document_type" character varying(50),
    "upload_date" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."guide_documents" OWNER TO "postgres";


COMMENT ON TABLE "public"."guide_documents" IS 'Table for storing guide document uploads and references';



CREATE TABLE IF NOT EXISTS "public"."guide_documents_backup" (
    "id" "uuid",
    "guide_id" "uuid",
    "document_name" character varying(255),
    "document_url" character varying(500),
    "document_type" character varying(50),
    "upload_date" timestamp with time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."guide_documents_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guide_travels" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "guide_id" "uuid" NOT NULL,
    "travel_name" character varying(255) NOT NULL,
    "travel_date" "date" NOT NULL,
    "travel_status" character varying(50) DEFAULT 'gepland'::character varying,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "guide_travels_travel_status_check" CHECK ((("travel_status")::"text" = ANY ((ARRAY['gepland'::character varying, 'op_reis'::character varying, 'voltooid'::character varying, 'geannuleerd'::character varying])::"text"[])))
);


ALTER TABLE "public"."guide_travels" OWNER TO "postgres";


COMMENT ON TABLE "public"."guide_travels" IS 'Table for storing guide travel assignments and status';



CREATE TABLE IF NOT EXISTS "public"."guide_travels_backup" (
    "id" "uuid",
    "guide_id" "uuid",
    "travel_name" character varying(255),
    "travel_date" "date",
    "travel_status" character varying(50),
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."guide_travels_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "voornaam" character varying(100) NOT NULL,
    "achternaam" character varying(100) NOT NULL,
    "email" character varying(255) NOT NULL,
    "mobiel" character varying(20),
    "status" character varying(20) DEFAULT 'actief'::character varying,
    "groep_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "geboortedatum" "date",
    "nationaliteit" character varying(100),
    "geslacht" character varying(20),
    "voorkeurstaal" character varying(50) DEFAULT 'Nederlands'::character varying,
    "adres" character varying(255),
    "postcode" character varying(10),
    "woonplaats" character varying(100),
    "noodcontact_relatie" character varying(50),
    "noodcontact_naam" character varying(255),
    "noodcontact_mobiel" character varying(20),
    "paspoortnummer" character varying(50),
    "paspoort_vervaldatum" "date",
    "visum_status" character varying(50),
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "profielfoto_url" character varying(500),
    "app_versie" character varying(20),
    "documenten_verificatiestatus" character varying(50) DEFAULT 'pending'::character varying,
    "auth_user_id" "uuid",
    "rolstoel" boolean DEFAULT false,
    CONSTRAINT "guides_documenten_verificatiestatus_check" CHECK ((("documenten_verificatiestatus")::"text" = ANY ((ARRAY['pending'::character varying, 'compleet'::character varying, 'afgewezen'::character varying])::"text"[]))),
    CONSTRAINT "guides_geslacht_check" CHECK ((("geslacht")::"text" = ANY ((ARRAY['man'::character varying, 'vrouw'::character varying, 'anders'::character varying])::"text"[]))),
    CONSTRAINT "guides_status_check" CHECK ((("status")::"text" = ANY ((ARRAY['actief'::character varying, 'inactief'::character varying, 'pending'::character varying])::"text"[])))
);


ALTER TABLE "public"."guides" OWNER TO "postgres";


COMMENT ON TABLE "public"."guides" IS 'Guides table - dieetvoorkeuren column removed as it was not essential for guide management';



COMMENT ON COLUMN "public"."guides"."geboortedatum" IS 'Date of birth of the guide';



COMMENT ON COLUMN "public"."guides"."nationaliteit" IS 'Nationality of the guide';



COMMENT ON COLUMN "public"."guides"."geslacht" IS 'Gender of the guide (man, vrouw, anders)';



COMMENT ON COLUMN "public"."guides"."voorkeurstaal" IS 'Preferred language of the guide';



COMMENT ON COLUMN "public"."guides"."adres" IS 'Address of the guide';



COMMENT ON COLUMN "public"."guides"."postcode" IS 'Postal code of the guide';



COMMENT ON COLUMN "public"."guides"."woonplaats" IS 'City of residence of the guide';



COMMENT ON COLUMN "public"."guides"."noodcontact_relatie" IS 'Relationship to emergency contact';



COMMENT ON COLUMN "public"."guides"."noodcontact_naam" IS 'Full name of emergency contact';



COMMENT ON COLUMN "public"."guides"."noodcontact_mobiel" IS 'Mobile number of emergency contact';



COMMENT ON COLUMN "public"."guides"."paspoortnummer" IS 'Passport number of the guide';



COMMENT ON COLUMN "public"."guides"."paspoort_vervaldatum" IS 'Passport expiry date';



COMMENT ON COLUMN "public"."guides"."visum_status" IS 'Visa status of the guide';



COMMENT ON COLUMN "public"."guides"."visum_vervaldatum" IS 'Visa expiry date';



COMMENT ON COLUMN "public"."guides"."medische_aandoeningen" IS 'Medical conditions of the guide';



COMMENT ON COLUMN "public"."guides"."profielfoto_url" IS 'URL to profile photo of the guide';



COMMENT ON COLUMN "public"."guides"."app_versie" IS 'Version of mobile app used by guide';



COMMENT ON COLUMN "public"."guides"."documenten_verificatiestatus" IS 'Document verification status (pending, compleet, afgewezen)';



COMMENT ON COLUMN "public"."guides"."auth_user_id" IS 'Links guide to their authentication account in auth.users table';



COMMENT ON COLUMN "public"."guides"."rolstoel" IS 'Boolean indicating if guide uses a wheelchair';



CREATE TABLE IF NOT EXISTS "public"."guides_backup" (
    "id" "uuid",
    "organisatie_id" "uuid",
    "voornaam" character varying(100),
    "achternaam" character varying(100),
    "email" character varying(255),
    "mobiel" character varying(20),
    "status" character varying(20),
    "groep_id" "uuid",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "created_by" "uuid",
    "geboortedatum" "date",
    "nationaliteit" character varying(100),
    "geslacht" character varying(20),
    "voorkeurstaal" character varying(50),
    "adres" character varying(255),
    "postcode" character varying(10),
    "woonplaats" character varying(100),
    "noodcontact_relatie" character varying(50),
    "noodcontact_naam" character varying(255),
    "noodcontact_mobiel" character varying(20),
    "paspoortnummer" character varying(50),
    "paspoort_vervaldatum" "date",
    "visum_status" character varying(50),
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "profielfoto_url" character varying(500),
    "app_versie" character varying(20),
    "documenten_verificatiestatus" character varying(50),
    "auth_user_id" "uuid",
    "rolstoel" boolean
);


ALTER TABLE "public"."guides_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organisaties" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "bedrijfsnaam" "text" NOT NULL,
    "adres" "text" NOT NULL,
    "email" "text" NOT NULL,
    "postcode" "text" NOT NULL,
    "telefoon" "text",
    "plaats" "text" NOT NULL,
    "mobiel" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "contact_voornaam" "text" NOT NULL,
    "contact_achternaam" "text" NOT NULL,
    "contact_mobiel" "text",
    "contact_email" "text",
    "iban" "text",
    "btw_nummer" "text",
    "facturatie_email" "text",
    "kvk_nummer" "text",
    "abonnementsplan" "text" DEFAULT 'basic'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "organisaties_status_check" CHECK (("status" = ANY (ARRAY['actief'::"text", 'inactief'::"text", 'pending'::"text"])))
);


ALTER TABLE "public"."organisaties" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organisaties"."abonnementsplan" IS 'Legacy field - use organization_subscriptions table instead';



CREATE TABLE IF NOT EXISTS "public"."organisaties_backup" (
    "id" "uuid",
    "bedrijfsnaam" "text",
    "adres" "text",
    "email" "text",
    "postcode" "text",
    "telefoon" "text",
    "plaats" "text",
    "mobiel" "text",
    "status" "text",
    "contact_voornaam" "text",
    "contact_achternaam" "text",
    "contact_mobiel" "text",
    "contact_email" "text",
    "iban" "text",
    "btw_nummer" "text",
    "facturatie_email" "text",
    "kvk_nummer" "text",
    "abonnementsplan" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."organisaties_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organization_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "start_datum" "date" NOT NULL,
    "eind_datum" "date" NOT NULL,
    "status" character varying(20) DEFAULT 'actief'::character varying NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "organization_subscriptions_status_check" CHECK ((("status")::"text" = ANY ((ARRAY['actief'::character varying, 'inactief'::character varying, 'verlopen'::character varying, 'geannuleerd'::character varying])::"text"[])))
);


ALTER TABLE "public"."organization_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organization_subscriptions_backup" (
    "id" "uuid",
    "organisatie_id" "uuid",
    "plan_id" "uuid",
    "start_datum" "date",
    "eind_datum" "date",
    "status" character varying(20),
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."organization_subscriptions_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrim_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "document_name" "text" NOT NULL,
    "document_url" "text" NOT NULL,
    "document_type" "text",
    "upload_date" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."pilgrim_documents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrim_documents_backup" (
    "id" "uuid",
    "pilgrim_id" "uuid",
    "document_name" "text",
    "document_url" "text",
    "document_type" "text",
    "upload_date" timestamp with time zone
);


ALTER TABLE "public"."pilgrim_documents_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrim_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "note_text" "text" NOT NULL,
    "contact_method" "text" NOT NULL,
    "contact_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "attachment_url" "text",
    "attachment_urls" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    CONSTRAINT "pilgrim_notes_contact_method_check" CHECK (("contact_method" = ANY (ARRAY['Telefoon'::"text", 'E-mail'::"text", 'Whatsapp'::"text", 'In persoon'::"text"])))
);


ALTER TABLE "public"."pilgrim_notes" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilgrim_notes" IS 'Table to store customer contact notes for pilgrims';



COMMENT ON COLUMN "public"."pilgrim_notes"."pilgrim_id" IS 'The pilgrim this note relates to';



COMMENT ON COLUMN "public"."pilgrim_notes"."user_id" IS 'The user who created this note';



COMMENT ON COLUMN "public"."pilgrim_notes"."note_text" IS 'The content of the note';



COMMENT ON COLUMN "public"."pilgrim_notes"."contact_method" IS 'Method used for contact (Telefoon, E-mail, Whatsapp, In persoon)';



COMMENT ON COLUMN "public"."pilgrim_notes"."contact_reason" IS 'Reason for the contact';



COMMENT ON COLUMN "public"."pilgrim_notes"."attachment_url" IS 'URL of uploaded attachment file';



COMMENT ON COLUMN "public"."pilgrim_notes"."attachment_urls" IS 'Array of attachment URLs for the note';



CREATE TABLE IF NOT EXISTS "public"."pilgrim_notes_backup" (
    "id" "uuid",
    "pilgrim_id" "uuid",
    "user_id" "uuid",
    "note_text" "text",
    "contact_method" "text",
    "contact_reason" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "attachment_url" "text",
    "attachment_urls" "jsonb"
);


ALTER TABLE "public"."pilgrim_notes_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrim_relationships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "related_pilgrim_id" "uuid" NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "relationship_type" "text" DEFAULT 'mede-boeker'::"text" NOT NULL,
    "booking_number" character varying(50),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."pilgrim_relationships" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilgrim_relationships" IS 'Table to store relationships between pilgrims on trips';



COMMENT ON COLUMN "public"."pilgrim_relationships"."pilgrim_id" IS 'The main pilgrim for whom this relationship is defined';



COMMENT ON COLUMN "public"."pilgrim_relationships"."related_pilgrim_id" IS 'The related pilgrim';



COMMENT ON COLUMN "public"."pilgrim_relationships"."trip_id" IS 'The trip where this relationship exists';



COMMENT ON COLUMN "public"."pilgrim_relationships"."relationship_type" IS 'Type of relationship (e.g., mede-boeker, partner, familie, etc.)';



COMMENT ON COLUMN "public"."pilgrim_relationships"."booking_number" IS 'The booking number that links these pilgrims';



CREATE TABLE IF NOT EXISTS "public"."pilgrim_relationships_backup" (
    "id" "uuid",
    "pilgrim_id" "uuid",
    "related_pilgrim_id" "uuid",
    "trip_id" "uuid",
    "relationship_type" "text",
    "booking_number" character varying(50),
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."pilgrim_relationships_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid",
    "organisatie_id" "uuid" NOT NULL,
    "voornaam" "text" NOT NULL,
    "achternaam" "text" NOT NULL,
    "geboortedatum" "date" NOT NULL,
    "nationaliteit" "text" NOT NULL,
    "geslacht" "text" NOT NULL,
    "voorkeurstaal" "text" NOT NULL,
    "profielfoto_url" "text",
    "email" "text" NOT NULL,
    "mobiel" "text" NOT NULL,
    "adres" "text" NOT NULL,
    "postcode" "text" NOT NULL,
    "woonplaats" "text" NOT NULL,
    "noodcontact_relatie" "text" NOT NULL,
    "noodcontact_naam" "text" NOT NULL,
    "noodcontact_mobiel" "text" NOT NULL,
    "paspoortnummer" "text" NOT NULL,
    "paspoort_vervaldatum" "date" NOT NULL,
    "visum_status" "text" NOT NULL,
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "registratiedatum" "date" DEFAULT CURRENT_DATE NOT NULL,
    "laatste_interactie_datum" "date",
    "voorkeursmethode_contact" "text",
    "accountstatus" "text" DEFAULT 'active'::"text" NOT NULL,
    "verificatiestatus_documenten" "text" DEFAULT 'Incompleet'::"text" NOT NULL,
    "appversie" "text" DEFAULT '1.0.1'::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "rolstoel" boolean DEFAULT false,
    CONSTRAINT "pilgrims_accountstatus_check" CHECK (("accountstatus" = ANY (ARRAY['active'::"text", 'inactive'::"text"]))),
    CONSTRAINT "pilgrims_geslacht_check" CHECK (("geslacht" = ANY (ARRAY['man'::"text", 'vrouw'::"text"]))),
    CONSTRAINT "pilgrims_verificatiestatus_documenten_check" CHECK (("verificatiestatus_documenten" = ANY (ARRAY['Compleet'::"text", 'Incompleet'::"text"]))),
    CONSTRAINT "pilgrims_visum_status_check" CHECK (("visum_status" = ANY (ARRAY['Geldig'::"text", 'Verlopen'::"text", 'Aangevraagd'::"text", 'Nog aanvragen'::"text"])))
);


ALTER TABLE "public"."pilgrims" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrims_backup" (
    "id" "uuid",
    "auth_user_id" "uuid",
    "organisatie_id" "uuid",
    "voornaam" "text",
    "achternaam" "text",
    "geboortedatum" "date",
    "nationaliteit" "text",
    "geslacht" "text",
    "voorkeurstaal" "text",
    "profielfoto_url" "text",
    "email" "text",
    "mobiel" "text",
    "adres" "text",
    "postcode" "text",
    "woonplaats" "text",
    "noodcontact_relatie" "text",
    "noodcontact_naam" "text",
    "noodcontact_mobiel" "text",
    "paspoortnummer" "text",
    "paspoort_vervaldatum" "date",
    "visum_status" "text",
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "registratiedatum" "date",
    "laatste_interactie_datum" "date",
    "voorkeursmethode_contact" "text",
    "accountstatus" "text",
    "verificatiestatus_documenten" "text",
    "appversie" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "rolstoel" boolean
);


ALTER TABLE "public"."pilgrims_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."room_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "room_availability_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"(),
    "assigned_by" "uuid"
);


ALTER TABLE "public"."room_assignments" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_assignments" IS 'Table to store room assignments for pilgrims';



COMMENT ON COLUMN "public"."room_assignments"."room_availability_id" IS 'Foreign key to room_availability table';



COMMENT ON COLUMN "public"."room_assignments"."pilgrim_id" IS 'Foreign key to pilgrims table';



COMMENT ON COLUMN "public"."room_assignments"."assigned_by" IS 'User who made the assignment';



CREATE TABLE IF NOT EXISTS "public"."room_assignments_backup" (
    "id" "uuid",
    "room_availability_id" "uuid",
    "pilgrim_id" "uuid",
    "assigned_at" timestamp with time zone,
    "assigned_by" "uuid"
);


ALTER TABLE "public"."room_assignments_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."room_availability" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "room_number" character varying(20) NOT NULL,
    "room_type" character varying(50) NOT NULL,
    "max_occupancy" integer DEFAULT 1 NOT NULL,
    "is_available" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "gender_type" character varying(10),
    CONSTRAINT "room_availability_gender_type_check" CHECK ((("gender_type")::"text" = ANY ((ARRAY['Man'::character varying, 'Vrouw'::character varying, 'Gemengd'::character varying])::"text"[])))
);


ALTER TABLE "public"."room_availability" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_availability" IS 'Table to store room availability information for accommodations';



COMMENT ON COLUMN "public"."room_availability"."accommodation_id" IS 'Foreign key to trip_accommodations table';



COMMENT ON COLUMN "public"."room_availability"."room_number" IS 'Room number or identifier';



COMMENT ON COLUMN "public"."room_availability"."room_type" IS 'Type of room (Single, Double, Triple, Quad)';



COMMENT ON COLUMN "public"."room_availability"."max_occupancy" IS 'Maximum number of people that can stay in this room';



COMMENT ON COLUMN "public"."room_availability"."gender_type" IS 'Gender type of the room (Man, Vrouw, Gemengd)';



CREATE TABLE IF NOT EXISTS "public"."room_availability_backup" (
    "id" "uuid",
    "accommodation_id" "uuid",
    "room_number" character varying(20),
    "room_type" character varying(50),
    "max_occupancy" integer,
    "is_available" boolean,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "gender_type" character varying(10)
);


ALTER TABLE "public"."room_availability_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."room_type_counts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "room_type" character varying(50) NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "remarks" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."room_type_counts" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_type_counts" IS 'Table to store room type counts per accommodation';



COMMENT ON COLUMN "public"."room_type_counts"."accommodation_id" IS 'Foreign key to trip_accommodations table';



COMMENT ON COLUMN "public"."room_type_counts"."room_type" IS 'Type of room (2-persoons, 3-persoons, 4-persoons)';



COMMENT ON COLUMN "public"."room_type_counts"."count" IS 'Number of rooms of this type available';



COMMENT ON COLUMN "public"."room_type_counts"."remarks" IS 'Optional remarks for this room type';



CREATE TABLE IF NOT EXISTS "public"."room_type_counts_backup" (
    "id" "uuid",
    "accommodation_id" "uuid",
    "room_type" character varying(50),
    "count" integer,
    "remarks" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."room_type_counts_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscription_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "naam" character varying(50) NOT NULL,
    "prijs" numeric(10,2) NOT NULL,
    "organisatoren" integer NOT NULL,
    "actieve_reizen" integer NOT NULL,
    "email_support" character varying(100) NOT NULL,
    "support_24_7" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."subscription_plans" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscription_plans_backup" (
    "id" "uuid",
    "naam" character varying(50),
    "prijs" numeric(10,2),
    "organisatoren" integer,
    "actieve_reizen" integer,
    "email_support" character varying(100),
    "support_24_7" boolean,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."subscription_plans_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_accommodations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "city" "text" NOT NULL,
    "hotel_name" "text" NOT NULL,
    "check_in_date" "date" NOT NULL,
    "check_out_date" "date" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "check_in_time" time without time zone,
    "check_out_time" time without time zone
);


ALTER TABLE "public"."trip_accommodations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_accommodations_backup" (
    "id" "uuid",
    "trip_id" "uuid",
    "city" "text",
    "hotel_name" "text",
    "check_in_date" "date",
    "check_out_date" "date",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "check_in_time" time without time zone,
    "check_out_time" time without time zone
);


ALTER TABLE "public"."trip_accommodations_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_flights" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "flight_type" "text" NOT NULL,
    "airline" "text" NOT NULL,
    "flight_number" "text" NOT NULL,
    "departure_time" time without time zone NOT NULL,
    "departure_airport" "text" NOT NULL,
    "arrival_airport" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "arrival_time" time without time zone,
    "connection_type" "text" DEFAULT 'direct'::"text",
    CONSTRAINT "trip_flights_connection_type_check" CHECK (("connection_type" = ANY (ARRAY['direct'::"text", 'met_overstap'::"text"])))
);


ALTER TABLE "public"."trip_flights" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_flights_backup" (
    "id" "uuid",
    "trip_id" "uuid",
    "flight_type" "text",
    "airline" "text",
    "flight_number" "text",
    "departure_time" time without time zone,
    "departure_airport" "text",
    "arrival_airport" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "arrival_time" time without time zone,
    "connection_type" "text"
);


ALTER TABLE "public"."trip_flights_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "groep_naam" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "booking_number" character varying(50),
    "co_bookers_together" boolean DEFAULT false,
    "room_type_booked" character varying(20),
    CONSTRAINT "trip_pilgrims_room_type_booked_check" CHECK ((("room_type_booked")::"text" = ANY ((ARRAY['2-persoons'::character varying, '3-persoons'::character varying, '4-persoons'::character varying])::"text"[])))
);


ALTER TABLE "public"."trip_pilgrims" OWNER TO "postgres";


COMMENT ON TABLE "public"."trip_pilgrims" IS 'Junction table linking pilgrims to trips';



COMMENT ON COLUMN "public"."trip_pilgrims"."booking_number" IS 'Booking number linking co-bookers together';



COMMENT ON COLUMN "public"."trip_pilgrims"."co_bookers_together" IS 'Whether co-bookers should be placed together in rooms';



COMMENT ON COLUMN "public"."trip_pilgrims"."room_type_booked" IS 'The room type booked by this pilgrim (2-persoons, 3-persoons, 4-persoons)';



CREATE TABLE IF NOT EXISTS "public"."trip_pilgrims_backup" (
    "id" "uuid",
    "trip_id" "uuid",
    "pilgrim_id" "uuid",
    "groep_naam" "text",
    "created_at" timestamp with time zone,
    "booking_number" character varying(50),
    "co_bookers_together" boolean,
    "room_type_booked" character varying(20)
);


ALTER TABLE "public"."trip_pilgrims_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "max_groepsgrootte" integer DEFAULT 15 NOT NULL,
    "pushbericht_reisschema_wijziging" boolean DEFAULT true,
    "toon_reisschema_dagen_voor_vertrek" integer DEFAULT 7,
    "stuur_survey_dagen_na_reis" integer DEFAULT 1,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."trip_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_settings_backup" (
    "id" "uuid",
    "organisatie_id" "uuid",
    "max_groepsgrootte" integer,
    "pushbericht_reisschema_wijziging" boolean,
    "toon_reisschema_dagen_voor_vertrek" integer,
    "stuur_survey_dagen_na_reis" integer,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."trip_settings_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_transport" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "route_name" "text" NOT NULL,
    "transport_type" "text" NOT NULL,
    "transport_date" "date" NOT NULL,
    "transport_time" time without time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trip_transport" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_transport_backup" (
    "id" "uuid",
    "trip_id" "uuid",
    "route_name" "text",
    "transport_type" "text",
    "transport_date" "date",
    "transport_time" time without time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."trip_transport_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trips" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "reisnaam" "text" NOT NULL,
    "reiscode" "text" NOT NULL,
    "aantal_dagen" integer NOT NULL,
    "status" "text" DEFAULT 'gepland'::"text" NOT NULL,
    "startdatum" "date" NOT NULL,
    "einddatum" "date" NOT NULL,
    "beschrijving" "text",
    "groepen_count" integer DEFAULT 0,
    "pelgrims_count" integer DEFAULT 0,
    "begeleiders_info" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "begeleider_id" "uuid",
    "aantal_steden" integer DEFAULT 2,
    "max_groepsgrootte" integer,
    "reis_publiceren_op_site" boolean DEFAULT true,
    "pushbericht_reisschema_wijziging" boolean DEFAULT true,
    "toon_reisschema_dagen_voor_vertrek" integer DEFAULT 7,
    "stuur_survey_dagen_na_reis" integer DEFAULT 1
);


ALTER TABLE "public"."trips" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trips_backup" (
    "id" "uuid",
    "organisatie_id" "uuid",
    "reisnaam" "text",
    "reiscode" "text",
    "aantal_dagen" integer,
    "status" "text",
    "startdatum" "date",
    "einddatum" "date",
    "beschrijving" "text",
    "groepen_count" integer,
    "pelgrims_count" integer,
    "begeleiders_info" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "begeleider_id" "uuid",
    "aantal_steden" integer,
    "max_groepsgrootte" integer,
    "reis_publiceren_op_site" boolean,
    "pushbericht_reisschema_wijziging" boolean,
    "toon_reisschema_dagen_voor_vertrek" integer,
    "stuur_survey_dagen_na_reis" integer
);


ALTER TABLE "public"."trips_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."unassigned_pilgrim_reasons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "reason" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."unassigned_pilgrim_reasons" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."unassigned_pilgrim_reasons_backup" (
    "id" "uuid",
    "pilgrim_id" "uuid",
    "accommodation_id" "uuid",
    "reason" "text",
    "created_at" timestamp with time zone,
    "created_by" "uuid",
    "updated_at" timestamp with time zone
);


ALTER TABLE "public"."unassigned_pilgrim_reasons_backup" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role" "text" NOT NULL,
    "organisatie_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "voornaam" "text",
    "achternaam" "text",
    "status" "text" DEFAULT 'actief'::"text" NOT NULL,
    "created_by" "uuid",
    "last_activity" timestamp with time zone,
    "last_login" timestamp with time zone,
    "mobiel" "text",
    CONSTRAINT "users_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'organisator'::"text", 'guide'::"text", 'pilgrim'::"text"]))),
    CONSTRAINT "users_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'pending'::"text"])))
);


ALTER TABLE "public"."users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users_backup" (
    "id" "uuid",
    "auth_user_id" "uuid",
    "email" "text",
    "role" "text",
    "organisatie_id" "uuid",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "voornaam" "text",
    "achternaam" "text",
    "status" "text",
    "created_by" "uuid",
    "last_activity" timestamp with time zone,
    "last_login" timestamp with time zone,
    "mobiel" "text"
);


ALTER TABLE "public"."users_backup" OWNER TO "postgres";


ALTER TABLE ONLY "public"."backup_metadata" ALTER COLUMN "backup_id" SET DEFAULT "nextval"('"public"."backup_metadata_backup_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."activiteiten"
    ADD CONSTRAINT "activiteiten_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."backup_metadata"
    ADD CONSTRAINT "backup_metadata_pkey" PRIMARY KEY ("backup_id");



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_pilgrim_id_key" UNIQUE ("pilgrim_id");



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_trip_id_group_name_key" UNIQUE ("trip_id", "group_name");



ALTER TABLE ONLY "public"."guide_documents"
    ADD CONSTRAINT "guide_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guide_travels"
    ADD CONSTRAINT "guide_travels_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organisaties"
    ADD CONSTRAINT "organisaties_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."organisaties"
    ADD CONSTRAINT "organisaties_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_organisatie_id_plan_id_start_dat_key" UNIQUE ("organisatie_id", "plan_id", "start_datum");



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_documents"
    ADD CONSTRAINT "pilgrim_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pilgrim_id_related_pilgrim_id_trip_id_key" UNIQUE ("pilgrim_id", "related_pilgrim_id", "trip_id");



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pilgrim_id_room_availability_id_key" UNIQUE ("pilgrim_id", "room_availability_id");



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_accommodation_id_room_number_key" UNIQUE ("accommodation_id", "room_number");



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_accommodation_id_room_type_key" UNIQUE ("accommodation_id", "room_type");



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_naam_key" UNIQUE ("naam");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_accommodations"
    ADD CONSTRAINT "trip_accommodations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_flights"
    ADD CONSTRAINT "trip_flights_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_trip_id_pilgrim_id_key" UNIQUE ("trip_id", "pilgrim_id");



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_organisatie_id_key" UNIQUE ("organisatie_id");



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_transport"
    ADD CONSTRAINT "trip_transport_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_reiscode_key" UNIQUE ("reiscode");



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_auth_user_id_key" UNIQUE ("auth_user_id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_activiteiten_datum" ON "public"."activiteiten" USING "btree" ("datum");



CREATE INDEX "idx_activiteiten_datum_tijd" ON "public"."activiteiten" USING "btree" ("datum", "tijd");



CREATE INDEX "idx_activiteiten_is_manual" ON "public"."activiteiten" USING "btree" ("is_manual");



CREATE INDEX "idx_activiteiten_reis_id" ON "public"."activiteiten" USING "btree" ("reis_id");



CREATE INDEX "idx_group_pilgrims_group_id" ON "public"."group_pilgrims" USING "btree" ("group_id");



CREATE INDEX "idx_group_pilgrims_pilgrim_id" ON "public"."group_pilgrims" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_groups_guide_id" ON "public"."groups" USING "btree" ("guide_id");



CREATE INDEX "idx_groups_trip_id" ON "public"."groups" USING "btree" ("trip_id");



CREATE INDEX "idx_guide_documents_document_type" ON "public"."guide_documents" USING "btree" ("document_type");



CREATE INDEX "idx_guide_documents_guide_id" ON "public"."guide_documents" USING "btree" ("guide_id");



CREATE INDEX "idx_guide_travels_guide_id" ON "public"."guide_travels" USING "btree" ("guide_id");



CREATE INDEX "idx_guide_travels_travel_date" ON "public"."guide_travels" USING "btree" ("travel_date");



CREATE INDEX "idx_guide_travels_travel_status" ON "public"."guide_travels" USING "btree" ("travel_status");



CREATE INDEX "idx_guides_auth_user_id" ON "public"."guides" USING "btree" ("auth_user_id");



CREATE INDEX "idx_guides_documenten_verificatiestatus" ON "public"."guides" USING "btree" ("documenten_verificatiestatus");



CREATE INDEX "idx_guides_email" ON "public"."guides" USING "btree" ("email");



CREATE INDEX "idx_guides_geboortedatum" ON "public"."guides" USING "btree" ("geboortedatum");



CREATE INDEX "idx_guides_groep_id" ON "public"."guides" USING "btree" ("groep_id");



CREATE INDEX "idx_guides_nationaliteit" ON "public"."guides" USING "btree" ("nationaliteit");



CREATE INDEX "idx_guides_organisatie_id" ON "public"."guides" USING "btree" ("organisatie_id");



CREATE INDEX "idx_guides_paspoortnummer" ON "public"."guides" USING "btree" ("paspoortnummer");



CREATE INDEX "idx_guides_status" ON "public"."guides" USING "btree" ("status");



CREATE INDEX "idx_organisaties_email" ON "public"."organisaties" USING "btree" ("email");



CREATE INDEX "idx_organisaties_status" ON "public"."organisaties" USING "btree" ("status");



CREATE INDEX "idx_organization_subscriptions_dates" ON "public"."organization_subscriptions" USING "btree" ("start_datum", "eind_datum");



CREATE INDEX "idx_organization_subscriptions_organisatie_id" ON "public"."organization_subscriptions" USING "btree" ("organisatie_id");



CREATE INDEX "idx_organization_subscriptions_plan_id" ON "public"."organization_subscriptions" USING "btree" ("plan_id");



CREATE INDEX "idx_organization_subscriptions_status" ON "public"."organization_subscriptions" USING "btree" ("status");



CREATE INDEX "idx_pilgrim_documents_pilgrim_id" ON "public"."pilgrim_documents" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_notes_created_at" ON "public"."pilgrim_notes" USING "btree" ("created_at");



CREATE INDEX "idx_pilgrim_notes_pilgrim_id" ON "public"."pilgrim_notes" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_notes_user_id" ON "public"."pilgrim_notes" USING "btree" ("user_id");



CREATE INDEX "idx_pilgrim_relationships_booking_number" ON "public"."pilgrim_relationships" USING "btree" ("booking_number");



CREATE INDEX "idx_pilgrim_relationships_pilgrim_id" ON "public"."pilgrim_relationships" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_relationships_related_pilgrim_id" ON "public"."pilgrim_relationships" USING "btree" ("related_pilgrim_id");



CREATE INDEX "idx_pilgrim_relationships_trip_id" ON "public"."pilgrim_relationships" USING "btree" ("trip_id");



CREATE INDEX "idx_pilgrims_auth_user_id" ON "public"."pilgrims" USING "btree" ("auth_user_id");



CREATE INDEX "idx_pilgrims_email" ON "public"."pilgrims" USING "btree" ("email");



CREATE INDEX "idx_pilgrims_organisatie_id" ON "public"."pilgrims" USING "btree" ("organisatie_id");



CREATE INDEX "idx_room_assignments_pilgrim_id" ON "public"."room_assignments" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_room_assignments_room_availability_id" ON "public"."room_assignments" USING "btree" ("room_availability_id");



CREATE INDEX "idx_room_availability_accommodation_id" ON "public"."room_availability" USING "btree" ("accommodation_id");



CREATE INDEX "idx_room_availability_gender_type" ON "public"."room_availability" USING "btree" ("gender_type");



CREATE INDEX "idx_room_availability_room_number" ON "public"."room_availability" USING "btree" ("room_number");



CREATE INDEX "idx_room_type_counts_accommodation_id" ON "public"."room_type_counts" USING "btree" ("accommodation_id");



CREATE INDEX "idx_room_type_counts_room_type" ON "public"."room_type_counts" USING "btree" ("room_type");



CREATE INDEX "idx_subscription_plans_naam" ON "public"."subscription_plans" USING "btree" ("naam");



CREATE INDEX "idx_trip_pilgrims_booking_number" ON "public"."trip_pilgrims" USING "btree" ("booking_number");



CREATE INDEX "idx_trip_pilgrims_pilgrim_id" ON "public"."trip_pilgrims" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_trip_pilgrims_room_type_booked" ON "public"."trip_pilgrims" USING "btree" ("room_type_booked");



CREATE INDEX "idx_trip_pilgrims_trip_id" ON "public"."trip_pilgrims" USING "btree" ("trip_id");



CREATE INDEX "idx_trip_settings_organisatie_id" ON "public"."trip_settings" USING "btree" ("organisatie_id");



CREATE INDEX "idx_trips_begeleider_id" ON "public"."trips" USING "btree" ("begeleider_id");



CREATE INDEX "idx_unassigned_pilgrim_reasons_accommodation_id" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("accommodation_id");



CREATE INDEX "idx_unassigned_pilgrim_reasons_created_at" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("created_at");



CREATE INDEX "idx_unassigned_pilgrim_reasons_pilgrim_id" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_users_auth_user_id" ON "public"."users" USING "btree" ("auth_user_id");



CREATE INDEX "idx_users_created_by" ON "public"."users" USING "btree" ("created_by");



CREATE INDEX "idx_users_email" ON "public"."users" USING "btree" ("email");



CREATE INDEX "idx_users_mobiel" ON "public"."users" USING "btree" ("mobiel");



CREATE INDEX "idx_users_organisatie_id" ON "public"."users" USING "btree" ("organisatie_id");



CREATE INDEX "idx_users_role" ON "public"."users" USING "btree" ("role");



CREATE INDEX "idx_users_status" ON "public"."users" USING "btree" ("status");



CREATE OR REPLACE TRIGGER "set_trip_accommodations_updated_at" BEFORE UPDATE ON "public"."trip_accommodations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trip_flights_updated_at" BEFORE UPDATE ON "public"."trip_flights" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trip_transport_updated_at" BEFORE UPDATE ON "public"."trip_transport" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trips_updated_at" BEFORE UPDATE ON "public"."trips" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "trigger_update_guide_documents_updated_at" BEFORE UPDATE ON "public"."guide_documents" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_update_guide_travels_updated_at" BEFORE UPDATE ON "public"."guide_travels" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_update_guides_updated_at" BEFORE UPDATE ON "public"."guides" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "update_groups_updated_at" BEFORE UPDATE ON "public"."groups" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organisaties_updated_at" BEFORE UPDATE ON "public"."organisaties" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organization_subscriptions_updated_at" BEFORE UPDATE ON "public"."organization_subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_pilgrim_notes_updated_at" BEFORE UPDATE ON "public"."pilgrim_notes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_pilgrim_relationships_updated_at" BEFORE UPDATE ON "public"."pilgrim_relationships" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_subscription_plans_updated_at" BEFORE UPDATE ON "public"."subscription_plans" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_trip_settings_updated_at" BEFORE UPDATE ON "public"."trip_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_users_updated_at" BEFORE UPDATE ON "public"."users" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."activiteiten"
    ADD CONSTRAINT "activiteiten_reis_id_fkey" FOREIGN KEY ("reis_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guide_documents"
    ADD CONSTRAINT "guide_documents_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guide_travels"
    ADD CONSTRAINT "guide_travels_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."pilgrim_documents"
    ADD CONSTRAINT "pilgrim_documents_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_related_pilgrim_id_fkey" FOREIGN KEY ("related_pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_room_availability_id_fkey" FOREIGN KEY ("room_availability_id") REFERENCES "public"."room_availability"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_accommodations"
    ADD CONSTRAINT "trip_accommodations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_flights"
    ADD CONSTRAINT "trip_flights_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_transport"
    ADD CONSTRAINT "trip_transport_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_begeleider_id_fkey" FOREIGN KEY ("begeleider_id") REFERENCES "public"."guides"("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



CREATE POLICY "Admin users can delete activities for any trip" ON "public"."activiteiten" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can delete notes for any pilgrim" ON "public"."pilgrim_notes" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can delete relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can insert activities for any trip" ON "public"."activiteiten" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can insert notes for any pilgrim" ON "public"."pilgrim_notes" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can insert relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can update activities for any trip" ON "public"."activiteiten" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can update notes for any pilgrim" ON "public"."pilgrim_notes" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can update relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can view all activities" ON "public"."activiteiten" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can view all notes" ON "public"."pilgrim_notes" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admin users can view all relationships" ON "public"."pilgrim_relationships" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can delete organisaties" ON "public"."organisaties" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can delete users" ON "public"."users" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users" "users_1"
  WHERE (("users_1"."auth_user_id" = "auth"."uid"()) AND ("users_1"."role" = 'admin'::"text") AND ("users_1"."status" = 'active'::"text")))));



CREATE POLICY "Admins can do everything with group pilgrim assignments" ON "public"."group_pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can do everything with groups" ON "public"."groups" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can insert organisaties" ON "public"."organisaties" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can insert users" ON "public"."users" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users" "users_1"
  WHERE (("users_1"."auth_user_id" = "auth"."uid"()) AND ("users_1"."role" = 'admin'::"text") AND ("users_1"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all activities" ON "public"."activiteiten" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all group pilgrims" ON "public"."group_pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all groups" ON "public"."groups" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all guide documents table" ON "public"."guide_documents" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all guides" ON "public"."guides" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'actief'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can manage all pilgrims" ON "public"."pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all room assignments" ON "public"."room_assignments" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all room availability" ON "public"."room_availability" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all room type counts" ON "public"."room_type_counts" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all trip settings" ON "public"."trip_settings" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage all trips" ON "public"."trips" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all unassigned pilgrim reasons" ON "public"."unassigned_pilgrim_reasons" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage organization subscriptions" ON "public"."organization_subscriptions" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can manage subscription plans" ON "public"."subscription_plans" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can update all users" ON "public"."users" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users" "users_1"
  WHERE (("users_1"."auth_user_id" = "auth"."uid"()) AND ("users_1"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can update organisaties" ON "public"."organisaties" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can update users" ON "public"."users" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users" "users_1"
  WHERE (("users_1"."auth_user_id" = "auth"."uid"()) AND ("users_1"."role" = 'admin'::"text") AND ("users_1"."status" = 'active'::"text")))));



CREATE POLICY "Admins can view all organisaties" ON "public"."organisaties" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view all room assignments" ON "public"."room_assignments" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view all room availability" ON "public"."room_availability" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view all room type counts" ON "public"."room_type_counts" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view all users" ON "public"."users" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "users_1"
  WHERE (("users_1"."auth_user_id" = "auth"."uid"()) AND ("users_1"."role" = 'admin'::"text") AND ("users_1"."status" = 'active'::"text")))));



CREATE POLICY "Allow authenticated users to manage pilgrim documents" ON "public"."pilgrim_documents" TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Anyone can view subscription plans" ON "public"."subscription_plans" FOR SELECT USING (true);



CREATE POLICY "Guides can update their own data" ON "public"."guides" FOR UPDATE USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Guides can view their own data" ON "public"."guides" FOR SELECT USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Organisators can create accommodations for their organisation's" ON "public"."trip_accommodations" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can create flights for their organisation's trips" ON "public"."trip_flights" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can create group pilgrim assignments" ON "public"."group_pilgrims" FOR INSERT WITH CHECK (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can create groups for their trips" ON "public"."groups" FOR INSERT WITH CHECK (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can create guides in their organisation" ON "public"."guides" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can create pilgrims for their organisation" ON "public"."pilgrims" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can create transport for their organisation's trip" ON "public"."trip_transport" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can create trip settings for their organization" ON "public"."trip_settings" FOR INSERT WITH CHECK (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete accommodations for their organisation's" ON "public"."trip_accommodations" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete activities for their trips" ON "public"."activiteiten" FOR DELETE USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can delete flights for their organisation's trips" ON "public"."trip_flights" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete group pilgrim assignments" ON "public"."group_pilgrims" FOR DELETE USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can delete groups for their trips" ON "public"."groups" FOR DELETE USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can delete guide documents table" ON "public"."guide_documents" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can delete guides in their organisation" ON "public"."guides" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can delete notes for their pilgrims" ON "public"."pilgrim_notes" FOR DELETE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can delete relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR DELETE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can delete room assignments for their trips" ON "public"."room_assignments" FOR DELETE USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete room availability for their trips" ON "public"."room_availability" FOR DELETE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete room type counts for their trips" ON "public"."room_type_counts" FOR DELETE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete their guides" ON "public"."guides" FOR DELETE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can delete their organisation's pilgrims" ON "public"."pilgrims" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can delete their organisation's trips" ON "public"."trips" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can delete transport for their organisation's trip" ON "public"."trip_transport" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can insert activities for their trips" ON "public"."activiteiten" FOR INSERT WITH CHECK (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can insert guide documents table" ON "public"."guide_documents" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can insert notes for their pilgrims" ON "public"."pilgrim_notes" FOR INSERT WITH CHECK (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can insert relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR INSERT WITH CHECK (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can insert room assignments for their trips" ON "public"."room_assignments" FOR INSERT WITH CHECK (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can insert room availability for their trips" ON "public"."room_availability" FOR INSERT WITH CHECK (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can insert room type counts for their trips" ON "public"."room_type_counts" FOR INSERT WITH CHECK (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can insert their guides" ON "public"."guides" FOR INSERT WITH CHECK (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can manage activities for their trips" ON "public"."activiteiten" USING ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "activiteiten"."reis_id") AND ("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'active'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "activiteiten"."reis_id") AND ("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'active'::"text")))));



CREATE POLICY "Organisators can manage guide documents" ON "public"."guide_documents" USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_documents"."guide_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can manage guide travels" ON "public"."guide_travels" USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_travels"."guide_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_travels"."guide_id")))));



CREATE POLICY "Organisators can manage pilgrims in their organization" ON "public"."pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'active'::"text") AND ("u"."organisatie_id" = "pilgrims"."organisatie_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'active'::"text") AND ("u"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can manage their organization trips" ON "public"."trips" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'active'::"text") AND ("users"."organisatie_id" = "trips"."organisatie_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'active'::"text") AND ("users"."organisatie_id" = "trips"."organisatie_id")))));



CREATE POLICY "Organisators can manage trip pilgrims for their trips" ON "public"."trip_pilgrims" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "trip_pilgrims"."trip_id") AND ("u"."auth_user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "trip_pilgrims"."trip_id") AND ("u"."auth_user_id" = "auth"."uid"())))));



CREATE POLICY "Organisators can update accommodations for their organisation's" ON "public"."trip_accommodations" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update activities for their trips" ON "public"."activiteiten" FOR UPDATE USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can update flights for their organisation's trips" ON "public"."trip_flights" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update group pilgrim assignments" ON "public"."group_pilgrims" FOR UPDATE USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text"))))))) WITH CHECK (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can update groups for their trips" ON "public"."groups" FOR UPDATE USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text"))))))) WITH CHECK (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can update guide documents table" ON "public"."guide_documents" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can update guides in their organisation" ON "public"."guides" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can update notes for their pilgrims" ON "public"."pilgrim_notes" FOR UPDATE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can update relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR UPDATE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can update room assignments for their trips" ON "public"."room_assignments" FOR UPDATE USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update room availability for their trips" ON "public"."room_availability" FOR UPDATE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update room type counts for their trips" ON "public"."room_type_counts" FOR UPDATE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update their guides" ON "public"."guides" FOR UPDATE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text"))))) WITH CHECK (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can update their organisation's pilgrims" ON "public"."pilgrims" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can update their organisation's trips" ON "public"."trips" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" = 'organisator'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update their own organisation" ON "public"."organisaties" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "organisaties"."id")))));



CREATE POLICY "Organisators can update their trip settings" ON "public"."trip_settings" FOR UPDATE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can update transport for their organisation's trip" ON "public"."trip_transport" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view activities for their trips" ON "public"."activiteiten" FOR SELECT USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can view group pilgrim assignments" ON "public"."group_pilgrims" FOR SELECT USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can view group pilgrims for their trips" ON "public"."group_pilgrims" FOR SELECT USING (("group_id" IN ( SELECT "groups"."id"
   FROM "public"."groups"
  WHERE ("groups"."trip_id" IN ( SELECT "trips"."id"
           FROM "public"."trips"
          WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
                   FROM "public"."users"
                  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))))));



CREATE POLICY "Organisators can view groups for their trips" ON "public"."groups" FOR SELECT USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can view guide documents" ON "public"."guide_documents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can view guide documents table" ON "public"."guide_documents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can view guide travels" ON "public"."guide_travels" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_travels"."guide_id")))));



CREATE POLICY "Organisators can view notes for their pilgrims" ON "public"."pilgrim_notes" FOR SELECT USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can view relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR SELECT USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))))));



CREATE POLICY "Organisators can view room assignments for their trips" ON "public"."room_assignments" FOR SELECT USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view room availability for their trips" ON "public"."room_availability" FOR SELECT USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view room type counts for their trips" ON "public"."room_type_counts" FOR SELECT USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view their guides" ON "public"."guides" FOR SELECT USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can view their organisation's pilgrims" ON "public"."pilgrims" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can view their organisation's trip accommodations" ON "public"."trip_accommodations" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view their organisation's trip flights" ON "public"."trip_flights" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view their organisation's trip transport" ON "public"."trip_transport" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view their organisation's trips" ON "public"."trips" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view their own guides" ON "public"."guides" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can view their own organisation" ON "public"."organisaties" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text") AND ("users"."organisatie_id" = "organisaties"."id")))));



CREATE POLICY "Organisators can view their trip settings" ON "public"."trip_settings" FOR SELECT USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'organisator'::"text")))));



CREATE POLICY "Organisators can view users in their organization" ON "public"."users" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text") AND ("u"."status" = 'active'::"text") AND ("u"."organisatie_id" = "users"."organisatie_id")))));



CREATE POLICY "Organizers can manage unassigned pilgrim reasons for their acco" ON "public"."unassigned_pilgrim_reasons" USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" = 'organisator'::"text")))));



CREATE POLICY "Pilgrims can update their own data" ON "public"."pilgrims" FOR UPDATE USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Pilgrims can view their own data" ON "public"."pilgrims" FOR SELECT USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Users can update their own data" ON "public"."users" FOR UPDATE USING (("auth"."uid"() = "auth_user_id"));



CREATE POLICY "Users can view organization subscriptions" ON "public"."organization_subscriptions" FOR SELECT USING (((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" = 'admin'::"text") AND ("users"."status" = 'actief'::"text")))) OR (EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "organization_subscriptions"."organisatie_id") AND ("users"."status" = 'actief'::"text"))))));



CREATE POLICY "Users can view their own data" ON "public"."users" FOR SELECT USING (("auth"."uid"() = "auth_user_id"));



CREATE POLICY "Users can view their own record" ON "public"."users" FOR SELECT USING (("auth_user_id" = "auth"."uid"()));



ALTER TABLE "public"."activiteiten" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."group_pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."groups" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guide_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guide_travels" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organisaties" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_relationships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_availability" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_type_counts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."subscription_plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_accommodations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_flights" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_transport" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trips" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "service_role";


















GRANT ALL ON TABLE "public"."activiteiten" TO "anon";
GRANT ALL ON TABLE "public"."activiteiten" TO "authenticated";
GRANT ALL ON TABLE "public"."activiteiten" TO "service_role";



GRANT ALL ON TABLE "public"."activiteiten_backup" TO "anon";
GRANT ALL ON TABLE "public"."activiteiten_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."activiteiten_backup" TO "service_role";



GRANT ALL ON TABLE "public"."backup_metadata" TO "anon";
GRANT ALL ON TABLE "public"."backup_metadata" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_metadata" TO "service_role";



GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."group_pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."group_pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."group_pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."group_pilgrims_backup" TO "anon";
GRANT ALL ON TABLE "public"."group_pilgrims_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."group_pilgrims_backup" TO "service_role";



GRANT ALL ON TABLE "public"."groups" TO "anon";
GRANT ALL ON TABLE "public"."groups" TO "authenticated";
GRANT ALL ON TABLE "public"."groups" TO "service_role";



GRANT ALL ON TABLE "public"."groups_backup" TO "anon";
GRANT ALL ON TABLE "public"."groups_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."groups_backup" TO "service_role";



GRANT ALL ON TABLE "public"."guide_documents" TO "anon";
GRANT ALL ON TABLE "public"."guide_documents" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_documents" TO "service_role";



GRANT ALL ON TABLE "public"."guide_documents_backup" TO "anon";
GRANT ALL ON TABLE "public"."guide_documents_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_documents_backup" TO "service_role";



GRANT ALL ON TABLE "public"."guide_travels" TO "anon";
GRANT ALL ON TABLE "public"."guide_travels" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_travels" TO "service_role";



GRANT ALL ON TABLE "public"."guide_travels_backup" TO "anon";
GRANT ALL ON TABLE "public"."guide_travels_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_travels_backup" TO "service_role";



GRANT ALL ON TABLE "public"."guides" TO "anon";
GRANT ALL ON TABLE "public"."guides" TO "authenticated";
GRANT ALL ON TABLE "public"."guides" TO "service_role";



GRANT ALL ON TABLE "public"."guides_backup" TO "anon";
GRANT ALL ON TABLE "public"."guides_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."guides_backup" TO "service_role";



GRANT ALL ON TABLE "public"."organisaties" TO "anon";
GRANT ALL ON TABLE "public"."organisaties" TO "authenticated";
GRANT ALL ON TABLE "public"."organisaties" TO "service_role";



GRANT ALL ON TABLE "public"."organisaties_backup" TO "anon";
GRANT ALL ON TABLE "public"."organisaties_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."organisaties_backup" TO "service_role";



GRANT ALL ON TABLE "public"."organization_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."organization_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."organization_subscriptions_backup" TO "anon";
GRANT ALL ON TABLE "public"."organization_subscriptions_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_subscriptions_backup" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_documents" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_documents" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_documents" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_documents_backup" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_documents_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_documents_backup" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_notes" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_notes" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_notes_backup" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_notes_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_notes_backup" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_relationships_backup" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_relationships_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_relationships_backup" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrims_backup" TO "anon";
GRANT ALL ON TABLE "public"."pilgrims_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrims_backup" TO "service_role";



GRANT ALL ON TABLE "public"."room_assignments" TO "anon";
GRANT ALL ON TABLE "public"."room_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."room_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."room_assignments_backup" TO "anon";
GRANT ALL ON TABLE "public"."room_assignments_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."room_assignments_backup" TO "service_role";



GRANT ALL ON TABLE "public"."room_availability" TO "anon";
GRANT ALL ON TABLE "public"."room_availability" TO "authenticated";
GRANT ALL ON TABLE "public"."room_availability" TO "service_role";



GRANT ALL ON TABLE "public"."room_availability_backup" TO "anon";
GRANT ALL ON TABLE "public"."room_availability_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."room_availability_backup" TO "service_role";



GRANT ALL ON TABLE "public"."room_type_counts" TO "anon";
GRANT ALL ON TABLE "public"."room_type_counts" TO "authenticated";
GRANT ALL ON TABLE "public"."room_type_counts" TO "service_role";



GRANT ALL ON TABLE "public"."room_type_counts_backup" TO "anon";
GRANT ALL ON TABLE "public"."room_type_counts_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."room_type_counts_backup" TO "service_role";



GRANT ALL ON TABLE "public"."subscription_plans" TO "anon";
GRANT ALL ON TABLE "public"."subscription_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."subscription_plans" TO "service_role";



GRANT ALL ON TABLE "public"."subscription_plans_backup" TO "anon";
GRANT ALL ON TABLE "public"."subscription_plans_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."subscription_plans_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trip_accommodations" TO "anon";
GRANT ALL ON TABLE "public"."trip_accommodations" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_accommodations" TO "service_role";



GRANT ALL ON TABLE "public"."trip_accommodations_backup" TO "anon";
GRANT ALL ON TABLE "public"."trip_accommodations_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_accommodations_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trip_flights" TO "anon";
GRANT ALL ON TABLE "public"."trip_flights" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_flights" TO "service_role";



GRANT ALL ON TABLE "public"."trip_flights_backup" TO "anon";
GRANT ALL ON TABLE "public"."trip_flights_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_flights_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trip_pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."trip_pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."trip_pilgrims_backup" TO "anon";
GRANT ALL ON TABLE "public"."trip_pilgrims_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_pilgrims_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trip_settings" TO "anon";
GRANT ALL ON TABLE "public"."trip_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_settings" TO "service_role";



GRANT ALL ON TABLE "public"."trip_settings_backup" TO "anon";
GRANT ALL ON TABLE "public"."trip_settings_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_settings_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trip_transport" TO "anon";
GRANT ALL ON TABLE "public"."trip_transport" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_transport" TO "service_role";



GRANT ALL ON TABLE "public"."trip_transport_backup" TO "anon";
GRANT ALL ON TABLE "public"."trip_transport_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_transport_backup" TO "service_role";



GRANT ALL ON TABLE "public"."trips" TO "anon";
GRANT ALL ON TABLE "public"."trips" TO "authenticated";
GRANT ALL ON TABLE "public"."trips" TO "service_role";



GRANT ALL ON TABLE "public"."trips_backup" TO "anon";
GRANT ALL ON TABLE "public"."trips_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."trips_backup" TO "service_role";



GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "anon";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "authenticated";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "service_role";



GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons_backup" TO "anon";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons_backup" TO "service_role";



GRANT ALL ON TABLE "public"."users" TO "anon";
GRANT ALL ON TABLE "public"."users" TO "authenticated";
GRANT ALL ON TABLE "public"."users" TO "service_role";



GRANT ALL ON TABLE "public"."users_backup" TO "anon";
GRANT ALL ON TABLE "public"."users_backup" TO "authenticated";
GRANT ALL ON TABLE "public"."users_backup" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































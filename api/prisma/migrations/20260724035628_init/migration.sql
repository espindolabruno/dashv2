-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR');

-- CreateEnum
CREATE TYPE "StatusUpdateMode" AS ENUM ('DASHBOARD', 'SPREADSHEET');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('EM_ANALISE', 'LEAD', 'CLIENTE_EM_POTENCIAL', 'EM_NEGOCIACAO', 'PROPOSTA_ENVIADA', 'CONVERTIDO', 'PERDIDO', 'NAO_RESPONDEU');

-- CreateEnum
CREATE TYPE "StatusSource" AS ENUM ('SYSTEM', 'DASHBOARD', 'SPREADSHEET');

-- CreateEnum
CREATE TYPE "MessageDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "InsightLevel" AS ENUM ('CAMPAIGN', 'ADSET', 'AD');

-- CreateEnum
CREATE TYPE "SyncJobType" AS ENUM ('META_INSIGHTS_SYNC', 'DRIVE_FOLDER_SYNC', 'EVOLUTION_LID_RESOLVE', 'WEBHOOK_INGEST_ERROR');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('SUCCESS', 'ERROR', 'RUNNING');

-- CreateEnum
CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE', 'META');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "drive_folder_id" TEXT NOT NULL,
    "meta_ad_account_id" TEXT,
    "meta_pixel_id" TEXT,
    "google_ads_customer_id" TEXT,
    "integration_slug" TEXT NOT NULL,
    "status_update_mode" "StatusUpdateMode" NOT NULL DEFAULT 'DASHBOARD',
    "spreadsheet_id" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "phone_e164" TEXT,
    "wa_lid" TEXT,
    "name" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'EM_ANALISE',
    "status_updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_source" "StatusSource",
    "status_updated_by_user_id" UUID,
    "conversion_value_cents" BIGINT,
    "conversion_currency" TEXT NOT NULL DEFAULT 'BRL',
    "lost_reason" TEXT,
    "first_contact_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_contact_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ctwa_clid" TEXT,
    "source_campaign_id" TEXT,
    "source_campaign_name" TEXT,
    "source_adset_id" TEXT,
    "source_ad_id" TEXT,
    "source_headline" TEXT,
    "source_url" TEXT,
    "source_app" TEXT,
    "raw_referral" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_status_history" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "from_status" "LeadStatus",
    "to_status" "LeadStatus" NOT NULL,
    "source" "StatusSource" NOT NULL,
    "changed_by_user_id" UUID,
    "value_cents" BIGINT,
    "external_event_id" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_messages" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "wa_message_id" TEXT NOT NULL,
    "direction" "MessageDirection" NOT NULL,
    "has_referral" BOOLEAN NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_insights_daily" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "level" "InsightLevel" NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "campaign_name" TEXT NOT NULL,
    "adset_id" TEXT,
    "adset_name" TEXT,
    "ad_id" TEXT,
    "ad_name" TEXT,
    "status" TEXT NOT NULL,
    "spend_cents" BIGINT NOT NULL,
    "reach" INTEGER NOT NULL,
    "impressions" INTEGER NOT NULL,
    "frequency" DECIMAL(10,4),
    "clicks_all" INTEGER NOT NULL,
    "link_clicks" INTEGER NOT NULL,
    "ctr" DECIMAL(10,4),
    "cpc_cents" BIGINT NOT NULL,
    "cost_per_link_click_cents" BIGINT NOT NULL,
    "engagement" INTEGER,
    "budget_cents" BIGINT,
    "start_date" DATE,
    "messaging_conversations_started" INTEGER NOT NULL,
    "cost_per_messaging_conversation_cents" BIGINT NOT NULL,
    "purchases" INTEGER,
    "purchase_value_cents" BIGINT,
    "video_plays_3s" INTEGER,
    "video_plays_15s" INTEGER,
    "raw" JSONB NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_insights_daily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_runs" (
    "id" UUID NOT NULL,
    "client_id" UUID,
    "job_type" "SyncJobType" NOT NULL,
    "status" "SyncStatus" NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,
    "error_message" TEXT,
    "items_processed" INTEGER,

    CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_credentials" (
    "id" UUID NOT NULL,
    "provider" "OAuthProvider" NOT NULL,
    "account_label" TEXT NOT NULL,
    "access_token_encrypted" TEXT NOT NULL,
    "refresh_token_encrypted" TEXT,
    "expires_at" TIMESTAMPTZ,
    "scopes" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "oauth_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "clients_drive_folder_id_key" ON "clients"("drive_folder_id");

-- CreateIndex
CREATE UNIQUE INDEX "clients_integration_slug_key" ON "clients"("integration_slug");

-- CreateIndex
CREATE INDEX "leads_client_id_status_idx" ON "leads"("client_id", "status");

-- CreateIndex
CREATE INDEX "leads_ctwa_clid_idx" ON "leads"("ctwa_clid");

-- CreateIndex
CREATE INDEX "leads_source_campaign_id_idx" ON "leads"("source_campaign_id");

-- CreateIndex
CREATE UNIQUE INDEX "leads_client_id_phone_e164_key" ON "leads"("client_id", "phone_e164");

-- CreateIndex
CREATE UNIQUE INDEX "lead_status_history_external_event_id_key" ON "lead_status_history"("external_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "ad_insights_daily_client_id_level_campaign_id_adset_id_ad_i_key" ON "ad_insights_daily"("client_id", "level", "campaign_id", "adset_id", "ad_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_credentials_provider_account_label_key" ON "oauth_credentials"("provider", "account_label");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_status_history" ADD CONSTRAINT "lead_status_history_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_status_history" ADD CONSTRAINT "lead_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_messages" ADD CONSTRAINT "lead_messages_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_insights_daily" ADD CONSTRAINT "ad_insights_daily_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

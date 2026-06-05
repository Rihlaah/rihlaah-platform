-- Migration: create activation_reminder_logs
-- Purpose: track which account-activation reminder emails have been sent per pilgrim per booking,
--          so the daily cron never sends the same reminder twice.
--
-- Run this in the Supabase SQL editor before deploying the activation-reminder cron.

create table if not exists activation_reminder_logs (
  id                  uuid        primary key default gen_random_uuid(),
  booking_pilgrim_id  uuid        not null references booking_pilgrims(id) on delete cascade,
  booking_id          uuid        not null references bookings(id) on delete cascade,
  reminder_type       text        not null,
  sent_at             timestamptz not null default now(),
  recipient_email     text        not null,

  -- Prevent duplicate sends: one reminder type per pilgrim per booking
  unique (booking_pilgrim_id, reminder_type),

  constraint activation_reminder_logs_type_check
    check (reminder_type in ('3d_after_activation', '2d_before_trip', '1d_before_trip'))
);

create index if not exists activation_reminder_logs_booking_pilgrim_idx
  on activation_reminder_logs (booking_pilgrim_id);

create index if not exists activation_reminder_logs_booking_idx
  on activation_reminder_logs (booking_id);

create index if not exists activation_reminder_logs_type_idx
  on activation_reminder_logs (reminder_type);

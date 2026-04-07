
-- ═══════════════════════════════════════════════
-- MIGRATION: Add missing updated_at columns
-- Run this in Supabase SQL Editor if tables exist
-- ═══════════════════════════════════════════════
ALTER TABLE finance_tx 
  ADD COLUMN IF NOT EXISTS updated_at timestamptz default now();

ALTER TABLE stock_movements 
  ADD COLUMN IF NOT EXISTS updated_at timestamptz default now();

-- Verify
SELECT table_name, column_name 
FROM information_schema.columns 
WHERE table_name IN ('finance_tx','stock_movements') 
  AND column_name = 'updated_at';

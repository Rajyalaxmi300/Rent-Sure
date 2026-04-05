// migrate_claims.js
// Adds AI analysis columns to the Claims table
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost')
    ? false
    : { rejectUnauthorized: false }
});

async function migrate() {
  try {
    console.log('Running migration: Adding AI analysis columns to Claims...');

    await pool.query(`
      ALTER TABLE Claims
        ADD COLUMN IF NOT EXISTS damage_detected BOOLEAN,
        ADD COLUMN IF NOT EXISTS confidence      FLOAT,
        ADD COLUMN IF NOT EXISTS severity        VARCHAR(20),
        ADD COLUMN IF NOT EXISTS fraud_risk      VARCHAR(20),
        ADD COLUMN IF NOT EXISTS image_path      TEXT;
    `);

    console.log('✅ Added: damage_detected, confidence, severity, fraud_risk, image_path');
    console.log('✅ Claims table migration completed successfully!');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
  } finally {
    pool.end();
  }
}

migrate();

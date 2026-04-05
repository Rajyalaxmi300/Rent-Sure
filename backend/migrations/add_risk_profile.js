const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool(
  process.env.DATABASE_URL 
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
      }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: process.env.DB_PORT || 5432,
      }
);

async function addRiskToUsers() {
  try {
    console.log('Adding risk_score and risk_category to Users table...');
    
    await pool.query(`
      ALTER TABLE Users 
      ADD COLUMN IF NOT EXISTS risk_score FLOAT,
      ADD COLUMN IF NOT EXISTS risk_category VARCHAR(20);
    `);
    
    console.log('✅ Migration successful!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
  } finally {
    pool.end();
  }
}

addRiskToUsers();

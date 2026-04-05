require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });

async function run() {
  try {
    const cols = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_name='risk_assessments'`);
    console.log('risk_assessments columns:', cols.rows.map(x => x.column_name).join(', '));

    const rows = await p.query(`SELECT * FROM risk_assessments LIMIT 3`);
    console.log('sample rows:', JSON.stringify(rows.rows, null, 2));
  } catch(e) {
    console.error('ERROR:', e.message);
  } finally {
    p.end();
  }
}
run();

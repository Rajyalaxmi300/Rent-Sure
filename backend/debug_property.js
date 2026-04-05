require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });

async function check() {
  try {
    const r = await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name='properties'`);
    console.log('Properties columns:', r.rows.map(x => x.column_name).join(', '));

    // Also test a simple insert to see exact error
    try {
      await pool.query(`INSERT INTO Properties (owner_id, address, city, rent_amount, estimated_deposit, building_year, invite_code) VALUES (1,'test','test',1000,3000,2020,'TSTCOD') RETURNING property_id`);
      console.log('Test insert OK — deleting test row');
      await pool.query(`DELETE FROM Properties WHERE invite_code='TSTCOD'`);
    } catch(e) {
      console.error('INSERT ERROR:', e.message);
    }
  } catch(e) {
    console.error('QUERY ERROR:', e.message);
  } finally {
    pool.end();
  }
}
check();

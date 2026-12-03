// Prints table row counts only. No rows, no emails, no secrets.
//   node scripts/check-db.mjs
import "dotenv/config";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
for (const table of ["users", "user_credentials", "user_identities", "user_sessions"]) {
  const result = await client.query(`select count(*)::int as n from ${table}`);
  console.log(table.padEnd(18), result.rows[0].n);
}
await client.end();

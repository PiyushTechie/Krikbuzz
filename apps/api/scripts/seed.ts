import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/krikbuzz';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'AdminPassword123!';
const ADMIN_NAME = process.env.ADMIN_NAME ?? 'Krikbuzz Admin';
const DEMO_OVERS_LIMIT = Number(process.env.DEMO_OVERS_LIMIT ?? 5);

async function seed(): Promise<void> {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);

    await client.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [ADMIN_EMAIL, passwordHash, ADMIN_NAME]
    );
    console.log(`✓ Ensured admin user: ${ADMIN_EMAIL}`);

    await client.query(
      `INSERT INTO matches (id, title, team_a, team_b, overs_limit, status, current_innings, current_over, last_seq, cycle_number)
       VALUES ('demo', 'IND vs AUS · Live T20 Demo', 'India', 'Australia', $1, 'live', 1, 0, 0, 1)
       ON CONFLICT (id) DO NOTHING`,
      [DEMO_OVERS_LIMIT]
    );
    console.log('✓ Ensured demo match: demo');
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

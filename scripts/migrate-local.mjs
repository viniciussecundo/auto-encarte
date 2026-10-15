// Aplica as migrações de drizzle/ ao D1 local do `npm run dev` (.wrangler/state).
// Em produção o Sites aplica as mesmas migrações a partir de dist/.openai/drizzle.
// Pare o `npm run dev` antes de executar. Uma cópia .bak do banco é criada antes.
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
const migrations = readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort();

for (const file of files) {
  const target = path.join(dir, file);
  copyFileSync(target, target + '.bak');
  const db = new DatabaseSync(target);
  db.exec('CREATE TABLE IF NOT EXISTS _local_migrations (tag TEXT PRIMARY KEY)');
  const applied = new Set(
    db
      .prepare('SELECT tag FROM _local_migrations')
      .all()
      .map((r) => r.tag),
  );
  for (const migration of migrations) {
    if (applied.has(migration)) continue;
    const statements = readFileSync(path.join('drizzle', migration), 'utf8')
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sql of statements) {
      try {
        db.exec(sql);
      } catch (error) {
        // Bancos criados antes deste script já têm parte do schema.
        if (!/already exists|duplicate column/i.test(error.message)) throw error;
      }
    }
    db.prepare('INSERT INTO _local_migrations (tag) VALUES (?)').run(migration);
    console.log(`${file.slice(0, 8)}: ${migration}`);
  }
  db.close();
}

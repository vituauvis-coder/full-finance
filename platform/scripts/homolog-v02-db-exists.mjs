#!/usr/bin/env node
/** Consulta Postgres embutido da homolog (meta em /tmp/mm-v02-homolog-meta.json). */
import fs from 'node:fs';
import pg from 'pg';

const metaPath = '/tmp/mm-v02-homolog-meta.json';
const table = process.argv[2];
const description = process.argv[3];
if (!table || !description) {
    console.error('usage: homolog-v02-db-exists.mjs <gains|expenses> <description>');
    process.exit(2);
}
if (!['gains', 'expenses'].includes(table)) {
    console.error('invalid table');
    process.exit(2);
}
if (!fs.existsSync(metaPath)) {
    console.error('missing meta — start homolog-v02-local-server.mjs');
    process.exit(2);
}
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const client = new pg.Client({ connectionString: meta.databaseUrl });
await client.connect();
const { rows } = await client.query(
    `SELECT id FROM ${table} WHERE description = $1 LIMIT 1`,
    [description]
);
await client.end();
if (rows.length) {
    console.log('FOUND');
    process.exit(0);
}
process.exit(1);
#!/usr/bin/env node
/**
 * Applies migrations to the isolated test database before Jest runs.
 * Resolves TEST_DATABASE_URL from the environment or apps/api/.env.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const apiDir = path.resolve(__dirname, '..');
const envPath = path.join(apiDir, '.env');

let testUrl = process.env.TEST_DATABASE_URL;

if (!testUrl && fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const match = /^\s*TEST_DATABASE_URL\s*=\s*(.*)\s*$/.exec(line);
    if (match) {
      testUrl = match[1].replace(/^["']|["']$/g, '').trim();
      break;
    }
  }
}

if (!testUrl) testUrl = 'postgresql://dstore:dstore@localhost:5432/dstore_test';

if (/dstore_dev$/.test(testUrl)) {
  console.error('Refusing to run tests against the development database.');
  process.exit(1);
}

const prismaBin = path.join(apiDir, 'node_modules', '.bin', 'prisma');
const bin = fs.existsSync(prismaBin) ? prismaBin : 'prisma';

const result = spawnSync(bin, ['migrate', 'deploy'], {
  cwd: apiDir,
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: testUrl },
});

process.exit(result.status ?? 1);

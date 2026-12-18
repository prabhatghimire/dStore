import 'reflect-metadata';

// Runs before any test module is imported (Jest `setupFiles`).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://dstore:dstore@localhost:5432/dstore_test';
process.env.JWT_SECRET = 'test-secret';
process.env.PORT = '0';

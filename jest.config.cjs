// Back-end tests: the stores that read and write the database (src/stores), run against
// an in-memory Supabase (tests/backend/fakeSupabase.ts). They never reach the real one.
// Front-end tests live in tests/e2e and run with Playwright.
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/backend'],
  transform: {
    // Babel only strips types and turns modules into CommonJS; the browser build uses Vite.
    '^.+\\.[jt]s$': [
      'babel-jest',
      { presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-typescript'] },
    ],
  },
  // Every store gets its client from here; point it at the in-memory database.
  moduleNameMapper: { '^.*/lib/supabaseClient\\.js$': '<rootDir>/tests/backend/fakeSupabase.ts' },
};

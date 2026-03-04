/** @type {import('jest').Config} */
module.exports = {
  // ── Transform ──────────────────────────────────────────────────────────────
  preset: 'ts-jest',
  testEnvironment: 'node',

  // ── Root & Paths ──────────────────────────────────────────────────────────
  rootDir: '.',
  modulePaths: ['<rootDir>'],
  moduleFileExtensions: ['ts', 'js', 'json'],

  // ── Test patterns ─────────────────────────────────────────────────────────
  // Unit tests
  testMatch: ['<rootDir>/src/**/*.spec.ts'],

  // ── Coverage ──────────────────────────────────────────────────────────────
  collectCoverage: false, // enabled via --coverage CLI flag
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/*.dto.ts',
    '!src/**/*.entity.ts',
    '!src/**/*.interface.ts',
    '!src/database/**',
    '!src/config/**',
    '!**/__mocks__/**',
  ],
  coverageDirectory: 'coverage',
  // lcov  → SonarQube reads coverage/lcov.info
  // clover → alternative for CI
  // text   → human-readable console summary
  coverageReporters: ['lcov', 'clover', 'text', 'text-summary'],

  // ── SonarQube test-result report ──────────────────────────────────────────
  // jest-junit writes coverage/junit.xml  (JUnit format SonarQube reads)
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: 'coverage',
      outputName: 'junit.xml',
      classNameTemplate: '{classname}',
      titleTemplate: '{title}',
      ancestorSeparator: ' › ',
    }],
  ],

  // ── ts-jest tweaks ────────────────────────────────────────────────────────
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: 'tsconfig.json',
        diagnostics: false, // skip type-check in tests (faster)
      },
    ],
  },

  // ── Module name mapper ────────────────────────────────────────────────────
  moduleNameMapper: {
    '^src/(.*)$': '<rootDir>/src/$1',
  },

  // ── Misc ──────────────────────────────────────────────────────────────────
  clearMocks: true,
  restoreMocks: true,
  verbose: true,
};

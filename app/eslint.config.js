// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');

const expoConfig = require('eslint-config-expo/flat');

const nodeGlobals = {
  Buffer: 'readonly',
  URL: 'readonly',
  console: 'readonly',
  fetch: 'readonly',
  process: 'readonly',
  clearInterval: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  setTimeout: 'readonly',
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'],
  },
  {
    // Node test runner and maintenance scripts run outside the React Native runtime.
    files: ['tests/**/*.mjs', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: nodeGlobals,
    },
  },
  {
    // New advisory diagnostics enabled by eslint-plugin-react-hooks v7. They flag
    // patterns in legacy JavaScript screens that predate ESLint (and the React
    // Compiler). Keep them visible as warnings; do not add new ones.
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // `useCode` in pairing.js is a plain local helper, not a React hook, but the
    // `use` prefix makes rules-of-hooks report it. Rename it when that file is
    // next touched; until then treat the finding as a warning.
    files: ['src/screens/pairing.js'],
    rules: {
      'react-hooks/rules-of-hooks': 'warn',
      'react/no-unescaped-entities': 'warn',
    },
  },
  {
    // Intentional "default, then spread, then override" pattern in saveSheet().
    // Kept as a warning so the duplicate key is fixed with the file's owner.
    files: ['src/screens/deviceSettings.js'],
    rules: {
      'no-dupe-keys': 'warn',
    },
  },
]);

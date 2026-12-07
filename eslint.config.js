const tsParser = require('@typescript-eslint/parser');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const prettierPlugin = require('eslint-plugin-prettier');

module.exports = [
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**', 'example/**'] },
  {
    files: ['**/*.js', '**/*.ts', '**/*.tsx'],
    languageOptions: { parser: tsParser, ecmaVersion: 2020, sourceType: 'module' },
    plugins: { '@typescript-eslint': tsPlugin, prettier: prettierPlugin },
    rules: {
      'prettier/prettier': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
];

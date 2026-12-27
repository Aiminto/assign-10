import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Type-aware rules are intentionally not enabled: `tsc --noEmit` is the type
// gate (see AGENTS.md §5) and enabling the full TS lint stack adds rules we
// have not agreed on. ESLint covers JS/config files and code-quality basics.
export default tseslint.config(
  { ignores: ['node_modules/**', 'coverage/**', 'dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly' },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);

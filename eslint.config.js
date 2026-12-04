import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

const uiOrDom = {
  patterns: [
    { group: ['react', 'react-dom', 'zustand', '**/ui/**', '**/state/**', '**/audio/**'], message: 'Pure layers (engine/variants/clock/ai/net room) must not depend on UI, state or DOM code.' },
  ],
};

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '**/.wrangler'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['src/engine/**', 'src/variants/**', 'src/clock/**', 'src/ai/**', 'src/net/room.ts', 'src/net/protocol.ts'],
    rules: { 'no-restricted-imports': ['error', uiOrDom] },
  },
);

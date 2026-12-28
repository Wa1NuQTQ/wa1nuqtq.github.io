import antfu from '@antfu/eslint-config'

export default antfu({
  typescript: true,
  astro: true,
  unocss: true,
  ignores: ['src/content/**', 'assignments/**'],
  rules: {
    'e18e/prefer-static-regex': 'off',
  },
}, {
  files: ['service/tests/*.test.mjs'],
  rules: { 'test/no-import-node-test': 'off' },
})

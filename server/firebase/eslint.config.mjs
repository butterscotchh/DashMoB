import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'client/build/**/*', 'node_modules/**/*', 'client/node_modules/**/*', 'server/node_modules/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];

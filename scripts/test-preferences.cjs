// Real preference modules, isolated memory storage. No backend/account writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
let checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }
function load(file, modules, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (!(name in modules)) throw new Error('Unexpected dependency: ' + name);
    return modules[name];
  }, ...globals });
  return module.exports;
}
(async () => {
  const entries = new Map();
  const preferences = load('src/preferences/storage.ts', {
    'react-native': { Platform: { OS: 'web' } }, 'expo-secure-store': {},
  }, { window: { localStorage: {
    getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value),
  } } });
  const react = { useMemo: fn => fn(), useSyncExternalStore: (_, get) => get(), useEffect: () => {}, useState: () => [{ name: '' }, () => {}] };
  const theme = load('src/theme/appearance.ts', {
    react, 'react-native': { StyleSheet: { flatten: style => style } }, '../preferences/storage': preferences,
  });
  await theme.setThemeMode('dark');
  check(theme.useAppearance().mode === 'dark', 'dark mode immediately visible');
  check(entries.get('stock_ai_theme_v1') === 'dark', 'theme persisted');
  const styles = theme.useThemedStyles({ card: { backgroundColor: '#fff', color: '#111827' }, button: { color: '#fff' } });
  check(styles.card.backgroundColor === '#1C1F23', 'neutral dark surface');
  check(styles.card.color === '#F1F5F9', 'dark readable text');
  check(styles.button.color === '#fff', 'white button text preserved');
  await theme.setThemeMode('light');
  const original = { card: { backgroundColor: '#fff' } };
  check(theme.useThemedStyles(original) === original, 'light style preserved');
  entries.set('stock_ai_theme_v1', 'dark');
  await theme.initializeAppearance();
  check(theme.useAppearance().mode === 'dark', 'saved theme restored');
  let resolveRead;
  const delayed = load('src/theme/appearance.ts', {
    react, 'react-native': { StyleSheet: { flatten: style => style } },
    '../preferences/storage': { readPreference: () => new Promise(resolve => { resolveRead = resolve; }), writePreference: async () => {} },
  });
  const restoring = delayed.initializeAppearance();
  await delayed.setThemeMode('dark');
  resolveRead('light'); await restoring;
  check(delayed.useAppearance().mode === 'dark', 'late restore cannot overwrite chosen theme');
  const profile = load('src/hooks/use-profile.ts', { react,
    '../config': { API_BASE_URL: 'http://offline.test' }, '../preferences/storage': preferences,
  });
  await profile.saveDisplayName(2, '  Berkan  ');
  await profile.saveDisplayName(3, 'Deniz');
  check(JSON.parse(entries.get('stock_ai_profile_2')).name === 'Berkan', 'name trimmed');
  check(JSON.parse(entries.get('stock_ai_profile_3')).name === 'Deniz', 'names isolated per user');
  check(JSON.parse(entries.get('stock_ai_profile_2')).baseUrl === 'http://offline.test', 'profile tied to backend');
  await assert.rejects(profile.saveDisplayName(2, 'a')); checks++;
  await assert.rejects(profile.saveDisplayName(2, 'a'.repeat(61))); checks++;
  await assert.rejects(profile.saveDisplayName(0, 'Berkan')); checks++;
  check(profile.useProfile().name === '', 'guest has no previous name');
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  function renderProfile(file = 'src/app/auth.tsx') {
    const element = tag => ({ children }) => React.createElement(tag, null, children);
    const screen = load(file, {
      'react/jsx-runtime': require('react/jsx-runtime'),
      react: { ...React, useState: value => [value, () => {}] },
      'expo-router': { router: {}, useLocalSearchParams: () => ({}) },
      'react-native': { ActivityIndicator: element('span'), KeyboardAvoidingView: element('div'),
        Platform: { OS: 'web' }, Pressable: element('button'), ScrollView: element('div'),
        StyleSheet: { create: value => value }, Text: element('span'), TextInput: element('input'), View: element('div') },
      '../hooks/use-auth': { useAuth: () => ({ ready: true, user: { id: 2, email: 'offline@example.com' } }) },
      '../hooks/use-profile': { useProfile: () => ({ name: 'Berkan' }), saveDisplayName: () => {} },
      '../theme/appearance': { useThemedStyles: value => value, useAppearance: () => ({ mode: 'dark', colors: {} }) },
      '../components/LoginPrompt': { default: element('div') },
    });
    return renderToStaticMarkup(React.createElement(screen.default));
  }
  const closed = renderProfile();
  check(closed.includes('Kullanıcı ayarları'), 'profile has user settings entry');
  check(!closed.includes('İsmi kaydet') && !closed.includes('offline@example.com'), 'name form and email hidden initially');
  check(closed.includes('Görünüm'), 'appearance section stays accessible');
  const opened = renderProfile('src/app/user-settings.tsx');
  check(opened.includes('İsmi kaydet') && opened.includes('offline@example.com'), 'separate user settings page contains name form and email');
  console.log(`${checks} offline profile/theme checks passed. No live accounts or network.`);
})().catch(error => { console.error(error); process.exitCode = 1; });

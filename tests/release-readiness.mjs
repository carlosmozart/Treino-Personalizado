// Contratos que não podem quebrar num lançamento e que os testes do app (app/) não veem: o projeto
// Android, as notificações e a versão igual em todos os lugares. Roda no CI e em scripts/release.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRelease } from '../scripts/release-check.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(resolve(root, file), 'utf8');
const [pkg, gradle, androidManifest, capacitorGradle, capacitorSettings, capacitorConfig, unitTest, deviceTest, mainActivity, notifications] = await Promise.all([
  read('package.json'),
  read('android/app/build.gradle'),
  read('android/app/src/main/AndroidManifest.xml'),
  read('android/app/capacitor.build.gradle'),
  read('android/capacitor.settings.gradle'),
  read('capacitor.config.json'),
  read('android/app/src/test/java/com/treinopersonalizado/app/ExampleUnitTest.java'),
  read('android/app/src/androidTest/java/com/treinopersonalizado/app/ExampleInstrumentedTest.java'),
  read('android/app/src/main/java/com/treinopersonalizado/app/MainActivity.java'),
  read('app/src/platform/notifications.ts')
]);

// ---------- projeto Android ----------
assert.equal(gradle.match(/applicationId "([^"]+)"/)?.[1], 'com.treinopersonalizado.app', 'Identificador Android inesperado.');
assert.match(unitTest, /BuildConfig\.APPLICATION_ID/, 'Teste unitário deve proteger o identificador.');
assert.match(deviceTest, /com\.treinopersonalizado\.app/, 'Teste em aparelho deve conferir o identificador.');
assert.match(androidManifest, /android:screenOrientation="portrait"/, 'Android deve respeitar o layout retrato.');
assert.match(androidManifest, /android:windowSoftInputMode="adjustResize"/, 'Teclado Android deve redimensionar a tela.');
assert.match(androidManifest, /android:backupAgent="\.SystemBackupAgent"\s+android:fullBackupOnly="true"/, 'O backup do Android só pode sair com o sim da pessoa.');

// ---------- notificações ----------
assert.match(androidManifest, /<uses-permission android:name="android\.permission\.SCHEDULE_EXACT_ALARM"\s*\/>/, 'O fim do descanso precisa poder usar alarmes exatos.');
assert.match(capacitorGradle, /capacitor-local-notifications/, 'Plugin de notificações deve entrar no app Android.');
assert.match(capacitorSettings, /capacitor-local-notifications/, 'Plugin de notificações deve ser registrado no Gradle.');
assert.match(capacitorConfig, /"LocalNotifications"/, 'Ícone de notificações deve estar configurado.');
assert.match(pkg, /@capacitor\/local-notifications/, 'Pacote de notificações deve permanecer instalado.');
assert.match(notifications, /id: REST_NOTIFICATION_ID,[^}]*?extra: \{ type: 'rest-finished' \},[\s\S]{0,120}?isExactNotification: true/, 'O aviso de descanso deve usar alarme exato.');
for (const type of ['dose-reminder', 'training-reminder']) {
  assert.ok(notifications.includes(`type: '${type}'`), `${type}: falta a categoria.`);
}
assert.match(notifications, /extra: \{ type \},[\s\S]{0,120}?isExactNotification: false/, 'Lembretes devem evitar alarmes exatos sem necessidade.');
assert.equal(notifications.match(/isExactNotification: true/g).length, 1, 'Só o descanso usa alarme exato.');
assert.match(notifications, /checkExactNotificationSetting/, 'O app precisa verificar a autorização de alarmes exatos.');
const restChannel = /REST_CHANNEL = '([^']+)'/.exec(notifications)?.[1];
assert.ok(restChannel && mainActivity.includes(`REST_CHANNEL_ID = "${restChannel}"`), 'O canal do descanso deve ser o mesmo no app e no Android.');
assert.match(mainActivity, /AudioAttributes\.USAGE_ALARM/, 'Canal de descanso precisa usar o volume de alarmes do Android.');
assert.match(mainActivity, /RingtoneManager\.TYPE_ALARM/, 'Canal de descanso precisa usar toque de alarme.');
for (const [suffix, sound, vibrate] of [['-sound', true, false], ['-vibrate', false, true], ['-silent', false, false]]) {
  assert.ok(mainActivity.includes(`REST_CHANNEL_ID + "${suffix}"`) &&
    new RegExp(`"${suffix}"[^\\n]+${sound}, ${vibrate}\\)`).test(mainActivity), 'Canais de descanso devem cobrir cada combinação de som/vibração.');
}
assert.match(mainActivity, /channel\.enableVibration\(vibrate\)/, 'O canal deve respeitar a preferência de vibração.');
assert.match(mainActivity, /channel\.setSound\(sound \?[^\n]+: null, attributes\)/, 'Canais sem som devem ser explicitamente silenciosos.');

// ---------- versão ----------
// X12: igual nos dois package.json, nos dois lockfiles, no build.gradle (nome e código), no
// CHANGELOG, nas novidades e na página de convite.
const release = await checkRelease(root);
assert.deepEqual(release.problems, [], `Versão ${release.version} fora do lugar.`);

console.log(`Prontidão de lançamento validada: v${release.version}.`);

// O teto do backup é um só: o que o app consegue ler é o que o plugin do Android aceita gravar (KT03).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const value = (source, name) => {
  const expression = new RegExp(`${name} = ([^;]+);`).exec(source)?.[1];
  assert.ok(expression, `${name} não encontrado`);
  return expression;
};

test('o leitor e o plugin do Android têm o mesmo limite em bytes', () => {
  const ts = read('app/src/domain/backup.ts');
  const java = read('android/app/src/main/java/com/treinopersonalizado/app/BackupFilePlugin.java');
  const content = Function(`return ${value(ts, 'MAX_BACKUP_BYTES')}`)();
  const file = Function('MAX_BACKUP_BYTES', `return ${value(ts, 'MAX_BACKUP_FILE_BYTES')}`)(content);
  assert.equal(content, 15 * 1024 * 1024);
  assert.equal(Function(`return ${value(java, 'MAX_BYTES')}`)(), file);
});

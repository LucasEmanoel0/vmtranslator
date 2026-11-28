import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { translateDirectory, translateSingleFile, vmFilesIn } from '../src/main/main.js';
import { runHack } from '../tools/hackSim.js';

function makeProgram(files) {
  const root = mkdtempSync(join(tmpdir(), 'vmt-'));
  const dir = join(root, 'Prog');
  mkdirSync(dir);
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(dir, name), text);
  }
  return { dir, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('pasta vira um único Pasta.asm dentro dela', () => {
  const { dir, cleanup } = makeProgram({ 'A.vm': 'push constant 1\n', 'B.vm': 'push constant 2\n' });
  try {
    const writer = translateDirectory(dir);
    assert.equal(writer.outputPath, join(dir, 'Prog.asm'));
    const { ram } = runHack(writer.toString(), { 0: 256 });
    assert.equal(ram[0], 258);
    assert.equal(ram[256], 1);
    assert.equal(ram[257], 2);
  } finally {
    cleanup();
  }
});

test('cada arquivo da pasta tem as próprias variáveis static', () => {
  const { dir, cleanup } = makeProgram({
    'Main.vm': 'push constant 5\npop static 0\n',
    'Aux.vm': 'push constant 7\npop static 0\n',
  });
  try {
    const { ram, symbols } = runHack(translateDirectory(dir).toString(), { 0: 256 });
    assert.equal(ram[symbols['Main.0']], 5);
    assert.equal(ram[symbols['Aux.0']], 7);
  } finally {
    cleanup();
  }
});

test('só os arquivos .vm da pasta entram, em ordem alfabética', () => {
  const { dir, cleanup } = makeProgram({ 'B.vm': '', 'A.vm': '', 'notas.txt': 'x', 'Velho.asm': '' });
  try {
    assert.deepEqual(vmFilesIn(dir), [join(dir, 'A.vm'), join(dir, 'B.vm')]);
  } finally {
    cleanup();
  }
});

test('pasta sem arquivos .vm dá erro claro', () => {
  const { dir, cleanup } = makeProgram({ 'leia.txt': 'x' });
  try {
    assert.throws(() => translateDirectory(dir), /Nenhum arquivo \.vm/);
  } finally {
    cleanup();
  }
});

test('arquivo único precisa terminar em .vm e gera o .asm ao lado', () => {
  const { dir, cleanup } = makeProgram({ 'Soma.vm': 'push constant 3\n' });
  try {
    assert.equal(translateSingleFile(join(dir, 'Soma.vm')).outputPath, join(dir, 'Soma.asm'));
    assert.throws(() => translateSingleFile(join(dir, 'Soma.txt')), /precisa terminar em \.vm/);
  } finally {
    cleanup();
  }
});

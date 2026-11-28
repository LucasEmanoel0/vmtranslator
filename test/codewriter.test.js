import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CodeWriter } from '../src/codewriter/CodeWriter.js';
import { C_PUSH, C_POP } from '../src/parser/commandTypes.js';
import { runHack } from '../tools/hackSim.js';

const RAM0 = { 0: 256, 1: 300, 2: 400, 3: 3000, 4: 3010 };

function run(commands, initialRam = RAM0) {
  const w = new CodeWriter('unused.asm');
  w.setFileName('Foo.vm');
  for (const [cmd, seg, i] of commands) w.writePushPop(cmd, seg, i);
  return runHack(w.toString(), initialRam);
}

test('push constant coloca o valor no topo e incrementa SP', () => {
  const { ram } = run([[C_PUSH, 'constant', 17], [C_PUSH, 'constant', 42]]);
  assert.equal(ram[256], 17);
  assert.equal(ram[257], 42);
  assert.equal(ram[0], 258);
});

for (const [segment, base] of [['local', 300], ['argument', 400], ['this', 3000], ['that', 3010]]) {
  test(`pop e push ${segment} usam a base + índice`, () => {
    const { ram } = run([
      [C_PUSH, 'constant', 7],
      [C_POP, segment, 2],
      [C_PUSH, segment, 2],
    ]);
    assert.equal(ram[base + 2], 7);
    assert.equal(ram[256], 7);
    assert.equal(ram[0], 257);
  });
}

test('temp usa RAM[5 + i]', () => {
  const { ram } = run([[C_PUSH, 'constant', 9], [C_POP, 'temp', 6], [C_PUSH, 'temp', 6]]);
  assert.equal(ram[11], 9);
  assert.equal(ram[256], 9);
});

test('pointer 0/1 mudam THIS/THAT', () => {
  const { ram } = run([
    [C_PUSH, 'constant', 3030], [C_POP, 'pointer', 0],
    [C_PUSH, 'constant', 3040], [C_POP, 'pointer', 1],
    [C_PUSH, 'constant', 5], [C_POP, 'this', 2],
    [C_PUSH, 'pointer', 1],
  ]);
  assert.equal(ram[3], 3030);
  assert.equal(ram[4], 3040);
  assert.equal(ram[3032], 5);
  assert.equal(ram[256], 3040);
});

test('static vira a variável Arquivo.i', () => {
  const w = new CodeWriter('unused.asm');
  w.setFileName('pasta/Foo.vm');
  w.writePushPop(C_PUSH, 'constant', 8);
  w.writePushPop(C_POP, 'static', 3);
  w.writePushPop(C_PUSH, 'static', 3);
  assert.match(w.toString(), /@Foo\.3/);
  const { ram, symbols } = runHack(w.toString(), RAM0);
  assert.equal(ram[symbols['Foo.3']], 8);
  assert.equal(ram[256], 8);
});

test('valores inválidos dão erro claro', () => {
  const w = new CodeWriter('unused.asm');
  assert.throws(() => w.writePushPop(C_POP, 'constant', 1), /pop constant/);
  assert.throws(() => w.writePushPop(C_PUSH, 'temp', 8), /temp/);
  assert.throws(() => w.writePushPop(C_PUSH, 'pointer', 2), /pointer/);
  assert.throws(() => w.writePushPop(C_PUSH, 'static', 0), /setFileName/);
  assert.throws(() => w.writePushPop(C_PUSH, 'banana', 0), /desconhecido/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Parser } from '../src/parser/Parser.js';
import { CodeWriter } from '../src/codewriter/CodeWriter.js';
import { C_ARITHMETIC, C_PUSH, C_POP, C_LABEL, C_GOTO, C_IF } from '../src/parser/commandTypes.js';
import { runHack } from '../tools/hackSim.js';

function translate(vm, currentFunction = '') {
  const w = new CodeWriter('unused.asm');
  w.setFileName('Teste.vm');
  w.currentFunction = currentFunction;
  const p = new Parser(vm);
  while (p.hasMoreLines()) {
    p.advance();
    const type = p.commandType();
    if (type === C_ARITHMETIC) w.writeArithmetic(p.arg1());
    else if (type === C_PUSH || type === C_POP) w.writePushPop(type, p.arg1(), p.arg2());
    else if (type === C_LABEL) w.writeLabel(p.arg1());
    else if (type === C_GOTO) w.writeGoto(p.arg1());
    else if (type === C_IF) w.writeIf(p.arg1());
  }
  return w.toString();
}

const BASIC_LOOP = `
push constant 0
pop local 0
label LOOP
push argument 0
push local 0
add
pop local 0
push argument 0
push constant 1
sub
pop argument 0
push argument 0
if-goto LOOP
push local 0
`;

test('laço com if-goto soma 1 + 2 + ... + n', () => {
  for (const [n, soma] of [[3, 6], [10, 55]]) {
    const { ram } = runHack(translate(BASIC_LOOP), { 0: 256, 1: 300, 2: 400, 400: n });
    assert.equal(ram[0], 257);
    assert.equal(ram[256], soma);
  }
});

test('if-goto não salta quando o topo é 0 e sempre tira o topo da pilha', () => {
  const { ram } = runHack(translate(`
push constant 0
if-goto FIM
push constant 7
label FIM
`), { 0: 256 });
  assert.equal(ram[256], 7);
  assert.equal(ram[0], 257);
});

test('goto pula os comandos até o rótulo', () => {
  const { ram } = runHack(translate(`
goto DEPOIS
push constant 1
label DEPOIS
push constant 2
`), { 0: 256 });
  assert.equal(ram[256], 2);
  assert.equal(ram[0], 257);
});

test('dentro de uma função o rótulo vira Funcao$rotulo', () => {
  const asm = translate('label LOOP\ngoto LOOP\n', 'Main.fib');
  assert.match(asm, /^\(Main\.fib\$LOOP\)$/m);
  assert.match(asm, /^@Main\.fib\$LOOP$/m);
});

test('nome de rótulo inválido dá erro claro', () => {
  const w = new CodeWriter('unused.asm');
  assert.throws(() => w.writeLabel('1LOOP'), /rótulo inválido/);
});

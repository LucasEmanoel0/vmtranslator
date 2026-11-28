import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Parser } from '../src/parser/Parser.js';
import {
  C_ARITHMETIC, C_PUSH, C_POP, C_LABEL, C_GOTO, C_IF,
  C_FUNCTION, C_RETURN, C_CALL,
} from '../src/parser/commandTypes.js';

// Percorre o parser e devolve [tipo, arg1, arg2] de cada comando.
function parseAll(text) {
  const parser = new Parser(text);
  const out = [];
  while (parser.hasMoreLines()) {
    parser.advance();
    const type = parser.commandType();
    const a1 = type === C_RETURN ? null : parser.arg1();
    const a2 = [C_PUSH, C_POP, C_FUNCTION, C_CALL].includes(type) ? parser.arg2() : null;
    out.push([type, a1, a2]);
  }
  return out;
}

test('ignora comentários, espaços e linhas vazias', () => {
  const vm = [
    '// comentário de linha inteira',
    '',
    '   push constant 7   // comentário no fim',
    '\tpush   constant\t8',
    '   ',
    'add//colado',
  ].join('\n');
  assert.deepEqual(parseAll(vm), [
    [C_PUSH, 'constant', 7],
    [C_PUSH, 'constant', 8],
    [C_ARITHMETIC, 'add', null],
  ]);
});

test('aceita quebras de linha do Windows (\\r\\n)', () => {
  assert.deepEqual(parseAll('push constant 1\r\npop local 0\r\n'), [
    [C_PUSH, 'constant', 1],
    [C_POP, 'local', 0],
  ]);
});

test('arquivo vazio ou só comentários não tem comandos', () => {
  assert.equal(new Parser('').hasMoreLines(), false);
  assert.equal(new Parser('// nada\n\n   \n').hasMoreLines(), false);
});

test('as 9 operações aritméticas viram C_ARITHMETIC e arg1 é o próprio comando', () => {
  const ops = ['add', 'sub', 'neg', 'eq', 'gt', 'lt', 'and', 'or', 'not'];
  assert.deepEqual(
    parseAll(ops.join('\n')),
    ops.map((op) => [C_ARITHMETIC, op, null]),
  );
});

test('push/pop: arg1 é o segmento e arg2 é número', () => {
  const [[, seg, idx]] = parseAll('pop argument 12');
  assert.equal(seg, 'argument');
  assert.equal(idx, 12);
  assert.equal(typeof idx, 'number');
});

test('reconhece os comandos da Parte 2', () => {
  const vm = [
    'label LOOP',
    'goto END',
    'if-goto LOOP',
    'function Main.fib 2',
    'call Main.fib 1',
    'return',
  ].join('\n');
  assert.deepEqual(parseAll(vm), [
    [C_LABEL, 'LOOP', null],
    [C_GOTO, 'END', null],
    [C_IF, 'LOOP', null],
    [C_FUNCTION, 'Main.fib', 2],
    [C_CALL, 'Main.fib', 1],
    [C_RETURN, null, null],
  ]);
});

test('hasMoreLines/advance seguem a ordem', () => {
  const p = new Parser('add\nsub');
  assert.equal(p.hasMoreLines(), true);
  p.advance();
  assert.equal(p.arg1(), 'add');
  assert.equal(p.hasMoreLines(), true);
  p.advance();
  assert.equal(p.arg1(), 'sub');
  assert.equal(p.hasMoreLines(), false);
  assert.throws(() => p.advance(), /sem mais comandos/);
});

test('hasMoreCommands() (nome do enunciado) é igual a hasMoreLines()', () => {
  const p = new Parser('add');
  assert.equal(p.hasMoreCommands(), true);
  p.advance();
  assert.equal(p.hasMoreCommands(), false);
});

test('ler antes do primeiro advance() dá erro claro', () => {
  assert.throws(() => new Parser('add').commandType(), /advance\(\)/);
});

test('comando desconhecido dá erro com o número da linha', () => {
  const p = new Parser('add\n\n  mul  // não existe');
  p.advance();
  p.advance();
  assert.throws(() => p.commandType(), /linha 3.*mul/);
});

test('argumentos faltando ou inválidos dão erro', () => {
  const missing = new Parser('push constant');
  missing.advance();
  assert.throws(() => missing.arg2(), /dois argumentos/);

  const notNumber = new Parser('push constant x');
  notNumber.advance();
  assert.throws(() => notNumber.arg2(), /inteiro/);

  const arith = new Parser('add');
  arith.advance();
  assert.throws(() => arith.arg2(), /não se aplica/);

  const ret = new Parser('return');
  ret.advance();
  assert.throws(() => ret.arg1(), /não se aplica/);
});

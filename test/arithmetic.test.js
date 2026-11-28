import { test } from 'node:test';
import assert from 'node:assert/strict';

import { translateArithmetic } from '../src/codewriter/arithmetic.js';
import { CodeWriter } from '../src/codewriter/CodeWriter.js';
import { Parser } from '../src/parser/Parser.js';
import { C_ARITHMETIC } from '../src/parser/commandTypes.js';

// ---------------------------------------------------------------------------
// Mini-simulador Hack, só para estes testes. Quando o tools/hackSim.js do
// Lucas estiver no repositório, dá para trocar por runHack.
// ---------------------------------------------------------------------------
const to16 = (v) => ((v << 16) >> 16); // valor com sinal de 16 bits

function evalComp(comp, A, D, M) {
  const val = { A, D, M, 0: 0, 1: 1 };
  let m;
  if ((m = comp.match(/^([-!])([ADM01])$/))) {
    const x = val[m[2]];
    return m[1] === '-' ? -x : ~x;
  }
  if ((m = comp.match(/^([ADM01])([-+&|])([ADM01])$/))) {
    const x = val[m[1]];
    const y = val[m[3]];
    return { '+': x + y, '-': x - y, '&': x & y, '|': x | y }[m[2]];
  }
  if (comp in val) return val[comp];
  throw new Error(`comp não suportado: ${comp}`);
}

function runHack(asm, ram, maxSteps = 100_000) {
  // 1ª passada: rótulos
  const labels = { SP: 0, LCL: 1, ARG: 2, THIS: 3, THAT: 4 };
  const program = [];
  for (const raw of asm) {
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    const lab = line.match(/^\((.+)\)$/);
    if (lab) labels[lab[1]] = program.length;
    else program.push(line);
  }
  // 2ª passada: execução
  let A = 0, D = 0, pc = 0;
  for (let steps = 0; pc < program.length; steps++) {
    if (steps > maxSteps) throw new Error('laço infinito?');
    const ins = program[pc];
    if (ins.startsWith('@')) {
      const sym = ins.slice(1);
      if (/^\d+$/.test(sym)) A = Number(sym);
      else if (sym in labels) A = labels[sym];
      else throw new Error(`símbolo desconhecido: ${sym}`);
      pc++;
      continue;
    }
    const m = ins.match(/^(?:([AMD]+)=)?([^;]+)(?:;(J\w\w))?$/);
    if (!m) throw new Error(`instrução inválida: ${ins}`);
    const [, dest = '', comp, jump] = m;
    const out = to16(evalComp(comp, A, D, ram[A] ?? 0));
    const addr = A; // M usa o A de antes da instrução
    if (dest.includes('M')) ram[addr] = out;
    if (dest.includes('D')) D = out;
    if (dest.includes('A')) A = out;
    const jumps = {
      JGT: out > 0, JEQ: out === 0, JGE: out >= 0, JLT: out < 0,
      JNE: out !== 0, JLE: out <= 0, JMP: true,
    };
    pc = jump && jumps[jump] ? A : pc + 1;
  }
  return ram;
}

// push constant (é parte do Lucas; aqui só para montar os cenários).
const pushConstant = (n) => [`@${n}`, 'D=A', '@SP', 'A=M', 'M=D', '@SP', 'M=M+1'];

let n = 0;
const nextLabel = () => `TEST_LABEL_${n++}`;

// Monta pilha [x, y] (ou [y] para unários), roda o comando e devolve a RAM.
function run(command, ...operands) {
  const ram = { 0: 256 };
  operands.forEach((v, i) => { ram[256 + i] = to16(v); });
  ram[0] = 256 + operands.length;
  return runHack(translateArithmetic(command, nextLabel), ram);
}

// Confere que o resultado ficou no topo e o SP está certo.
function expectTop(ram, value, sp) {
  assert.equal(ram[0], sp, 'SP');
  assert.equal(ram[sp - 1], value, 'topo da pilha');
}

const TRUE = -1;
const FALSE = 0;

test('add', () => expectTop(run('add', 7, 8), 15, 257));
test('sub respeita a ordem (x - y)', () => expectTop(run('sub', 10, 3), 7, 257));
test('sub com resultado negativo', () => expectTop(run('sub', 3, 10), -7, 257));
test('neg', () => expectTop(run('neg', 5), -5, 257));
test('and', () => expectTop(run('and', 0b1100, 0b1010), 0b1000, 257));
test('or', () => expectTop(run('or', 0b1100, 0b1010), 0b1110, 257));
test('not', () => {
  expectTop(run('not', 0), TRUE, 257);
  expectTop(run('not', TRUE), FALSE, 257);
});

test('eq', () => {
  expectTop(run('eq', 17, 17), TRUE, 257);
  expectTop(run('eq', 17, 16), FALSE, 257);
});
test('gt', () => {
  expectTop(run('gt', 5, 3), TRUE, 257);
  expectTop(run('gt', 3, 5), FALSE, 257);
  expectTop(run('gt', 4, 4), FALSE, 257);
});
test('lt', () => {
  expectTop(run('lt', 3, 5), TRUE, 257);
  expectTop(run('lt', 5, 3), FALSE, 257);
  expectTop(run('lt', 4, 4), FALSE, 257);
});

test('comparações usam rótulos diferentes a cada uso', () => {
  const asm = [
    ...translateArithmetic('eq', nextLabel),
    ...translateArithmetic('eq', nextLabel),
  ];
  const labels = asm.filter((l) => l.startsWith('('));
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0], labels[1]);
});

test('comando desconhecido dá erro', () => {
  assert.throws(() => translateArithmetic('mul', nextLabel), /desconhecido/);
});

// Mesmo programa do SimpleAdd.vm e do StackTest.vm (Project 07),
// com os valores esperados dos .cmp do professor.
function translateProgram(lines) {
  return lines.flatMap((l) => {
    const [cmd, , value] = l.split(' ');
    return cmd === 'push' ? pushConstant(Number(value)) : translateArithmetic(cmd, nextLabel);
  });
}

test('SimpleAdd: 7 + 8', () => {
  const ram = runHack(translateProgram(['push constant 7', 'push constant 8', 'add']), { 0: 256 });
  assert.equal(ram[0], 257);
  assert.equal(ram[256], 15);
});

test('StackTest: resultado igual ao StackTest.cmp', () => {
  const program = [
    'push constant 17', 'push constant 17', 'eq',
    'push constant 17', 'push constant 16', 'eq',
    'push constant 16', 'push constant 17', 'eq',
    'push constant 892', 'push constant 891', 'lt',
    'push constant 891', 'push constant 892', 'lt',
    'push constant 891', 'push constant 891', 'lt',
    'push constant 32767', 'push constant 32766', 'gt',
    'push constant 32766', 'push constant 32767', 'gt',
    'push constant 32766', 'push constant 32766', 'gt',
    'push constant 57', 'push constant 31', 'push constant 53', 'add',
    'push constant 112', 'sub', 'neg', 'and',
    'push constant 82', 'or', 'not',
  ];
  const ram = runHack(translateProgram(program), { 0: 256 });
  assert.equal(ram[0], 266);
  const stack = Array.from({ length: 10 }, (_, i) => ram[256 + i]);
  assert.deepEqual(stack, [-1, 0, 0, 0, -1, 0, -1, 0, 0, -91]);
});

// Integração: Parser + CodeWriter de verdade (writePushPop do Lucas + writeArithmetic).
function translateWithCodeWriter(vmText) {
  const parser = new Parser(vmText);
  const writer = new CodeWriter('nao-grava.asm'); // só usamos toString(), sem close()
  writer.setFileName('Teste.vm');
  while (parser.hasMoreCommands()) {
    parser.advance();
    const type = parser.commandType();
    if (type === C_ARITHMETIC) writer.writeArithmetic(parser.arg1());
    else writer.writePushPop(type, parser.arg1(), parser.arg2());
  }
  return writer.toString().split('\n');
}

test('CodeWriter.writeArithmetic: comparações ganham rótulos CMP_ únicos', () => {
  const asm = translateWithCodeWriter('push constant 1\npush constant 1\neq\npush constant 2\npush constant 2\nlt');
  const labels = asm.filter((l) => l.startsWith('('));
  assert.deepEqual(labels, ['(CMP_0)', '(CMP_1)']);
});

test('CodeWriter.writeArithmetic: StackTest completo pelo CodeWriter', () => {
  const vm = `
    push constant 17
    push constant 17
    eq
    push constant 17
    push constant 16
    eq
    push constant 16
    push constant 17
    eq
    push constant 892
    push constant 891
    lt
    push constant 891
    push constant 892
    lt
    push constant 891
    push constant 891
    lt
    push constant 32767
    push constant 32766
    gt
    push constant 32766
    push constant 32767
    gt
    push constant 32766
    push constant 32766
    gt
    push constant 57
    push constant 31
    push constant 53
    add
    push constant 112
    sub
    neg
    and
    push constant 82
    or
    not`;
  const ram = runHack(translateWithCodeWriter(vm), { 0: 256 });
  assert.equal(ram[0], 266);
  const stack = Array.from({ length: 10 }, (_, i) => ram[256 + i]);
  assert.deepEqual(stack, [-1, 0, 0, 0, -1, 0, -1, 0, 0, -91]);
});

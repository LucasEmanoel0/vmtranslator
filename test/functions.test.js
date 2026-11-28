import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CodeWriter } from '../src/codewriter/CodeWriter.js';
import { C_PUSH } from '../src/parser/commandTypes.js';
import { runHack } from '../tools/hackSim.js';

// Estado inicial "de quem chama": pilha em 256 e ponteiros com valores
// reconhecíveis, para conferir que o return restaura tudo.
const CALLER = { 0: 256, 1: 300, 2: 400, 3: 3000, 4: 4000 };

function newWriter() {
  const w = new CodeWriter('unused.asm');
  w.setFileName('Teste.vm');
  return w;
}

// Instruções Assembly cruas, para montar o "esqueleto" de cada cenário.
const halt = (w) => w.lines.push('@END', '0;JMP');
const end = (w) => w.lines.push('(END)');

// ---------------------------------------------------------------- function

test('function cria o rótulo de entrada e zera nVars locais', () => {
  const w = newWriter();
  w.writeFunction('Main.f', 3);
  assert.ok(w.toString().includes('(Main.f)'));

  const { ram } = runHack(w.toString(), { 0: 300, 300: 9, 301: 9, 302: 9 });
  assert.equal(ram[0], 303);
  assert.deepEqual([ram[300], ram[301], ram[302]], [0, 0, 0]);
});

test('function com 0 variáveis não empilha nada', () => {
  const w = newWriter();
  w.writeFunction('Main.g', 0);
  const { ram } = runHack(w.toString(), { 0: 300 });
  assert.equal(ram[0], 300);
});

test('function atualiza a função corrente (prefixo dos rótulos)', () => {
  const w = newWriter();
  w.writeFunction('Foo.bar', 0);
  assert.equal(w.currentFunction, 'Foo.bar');
});

test('function e call rejeitam argumentos inválidos', () => {
  const w = newWriter();
  assert.throws(() => w.writeFunction('Main.f', -1), /nVars inválido/);
  assert.throws(() => w.writeFunction('', 0), /nome/);
  assert.throws(() => w.writeCall('Main.f', 1.5), /nArgs inválido/);
  assert.throws(() => w.writeCall('', 0), /nome/);
});

// ---------------------------------------------------- call + return juntos

// Programa: push 3, push 4, call Soma.add 2  →  Soma.add devolve x + y.
function somaProgram() {
  const w = newWriter();
  w.writeFunction('Main.main', 0);
  w.writePushPop(C_PUSH, 'constant', 3);
  w.writePushPop(C_PUSH, 'constant', 4);
  w.writeCall('Soma.add', 2);
  halt(w);
  w.writeFunction('Soma.add', 0);
  w.writePushPop(C_PUSH, 'argument', 0);
  w.writePushPop(C_PUSH, 'argument', 1);
  w.writeArithmetic('add');
  w.writeReturn();
  end(w);
  return w;
}

test('call + return: o resultado fica no lugar dos argumentos', () => {
  const { ram } = runHack(somaProgram().toString(), CALLER);
  assert.equal(ram[256], 7, 'resultado no antigo argument 0');
  assert.equal(ram[0], 257, 'SP logo acima do resultado');
});

test('call + return: LCL, ARG, THIS e THAT do chamador são restaurados', () => {
  const { ram } = runHack(somaProgram().toString(), CALLER);
  assert.deepEqual([ram[1], ram[2], ram[3], ram[4]], [300, 400, 3000, 4000]);
});

test('call monta o frame: ARG = SP - 5 - nArgs e LCL = SP', () => {
  // Para dentro da função chamada (sem return) e confere os ponteiros.
  const w = newWriter();
  w.writeFunction('Main.main', 0);
  w.writePushPop(C_PUSH, 'constant', 10);
  w.writePushPop(C_PUSH, 'constant', 20);
  w.writeCall('Alvo.f', 2);
  halt(w);
  w.writeFunction('Alvo.f', 0);
  halt(w);
  end(w);

  const { ram } = runHack(w.toString(), CALLER);
  // pilha: 256=10, 257=20, 258=retAddr, 259=LCL, 260=ARG, 261=THIS, 262=THAT
  assert.equal(ram[0], 263, 'SP');
  assert.equal(ram[1], 263, 'LCL = SP');
  assert.equal(ram[2], 256, 'ARG aponta para o argument 0');
  assert.deepEqual([ram[259], ram[260], ram[261], ram[262]], [300, 400, 3000, 4000]);
});

test('return com 0 argumentos: guarda o endereço de retorno antes de sobrescrevê-lo', () => {
  // Com nArgs = 0, *ARG é a própria célula do endereço de retorno.
  const w = newWriter();
  w.writeFunction('Main.main', 0);
  w.writeCall('Const.f', 0);
  w.writePushPop(C_PUSH, 'constant', 1); // só roda se o return voltou certo
  halt(w);
  w.writeFunction('Const.f', 0);
  w.writePushPop(C_PUSH, 'constant', 42);
  w.writeReturn();
  end(w);

  const { ram } = runHack(w.toString(), CALLER);
  assert.equal(ram[256], 42, 'valor de retorno');
  assert.equal(ram[257], 1, 'execução continuou depois do call');
  assert.equal(ram[0], 258);
});

test('chamadas aninhadas: f chama g e cada return volta para o lugar certo', () => {
  const w = newWriter();
  w.writeFunction('Main.main', 0);
  w.writePushPop(C_PUSH, 'constant', 5);
  w.writeCall('Dobro.f', 1);           // f(5) = g(5) + g(5) = 20
  halt(w);

  w.writeFunction('Dobro.f', 0);       // f(x) = g(x) + g(x)
  w.writePushPop(C_PUSH, 'argument', 0);
  w.writeCall('Dobro.g', 1);
  w.writePushPop(C_PUSH, 'argument', 0);
  w.writeCall('Dobro.g', 1);
  w.writeArithmetic('add');
  w.writeReturn();

  w.writeFunction('Dobro.g', 0);       // g(x) = x + x
  w.writePushPop(C_PUSH, 'argument', 0);
  w.writePushPop(C_PUSH, 'argument', 0);
  w.writeArithmetic('add');
  w.writeReturn();
  end(w);

  const { ram } = runHack(w.toString(), CALLER);
  assert.equal(ram[256], 20);
  assert.equal(ram[0], 257);
  assert.deepEqual([ram[1], ram[2], ram[3], ram[4]], [300, 400, 3000, 4000]);
});

test('cada call ganha um rótulo de retorno único: chamador$ret.i', () => {
  const w = newWriter();
  w.writeFunction('Main.main', 0);
  w.writeCall('X.f', 0);
  w.writeCall('X.f', 0);
  const labels = w.lines.filter((l) => /\$ret\.\d+\)$/.test(l));
  assert.deepEqual(labels, ['(Main.main$ret.0)', '(Main.main$ret.1)']);
});

// --------------------------------------------------------------- bootstrap

test('bootstrap: SP = 256 e call Sys.init deixa SP = 261, LCL = 261, ARG = 256', () => {
  const w = newWriter();
  w.writeInit();
  halt(w);
  w.writeFunction('Sys.init', 0);
  halt(w); // para logo ao entrar em Sys.init
  end(w);

  const { ram } = runHack(w.toString(), {});
  assert.equal(ram[0], 261, 'SP');
  assert.equal(ram[1], 261, 'LCL');
  assert.equal(ram[2], 256, 'ARG');
});

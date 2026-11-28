import {
  C_ARITHMETIC,
  C_PUSH,
  C_POP,
  C_LABEL,
  C_GOTO,
  C_IF,
  C_FUNCTION,
  C_RETURN,
  C_CALL,
} from './commandTypes.js';

// As 9 operações aritméticas/lógicas da VM.
export const ARITHMETIC_COMMANDS = new Set([
  'add', 'sub', 'neg', 'eq', 'gt', 'lt', 'and', 'or', 'not',
]);

// Primeira palavra do comando -> tipo. Os da Parte 2 já ficam reconhecidos.
const KEYWORD_TYPES = {
  push: C_PUSH,
  pop: C_POP,
  label: C_LABEL,
  goto: C_GOTO,
  'if-goto': C_IF,
  function: C_FUNCTION,
  call: C_CALL,
  return: C_RETURN,
};

// Tipos que têm segundo argumento numérico.
const TYPES_WITH_ARG2 = new Set([C_PUSH, C_POP, C_FUNCTION, C_CALL]);

/**
 * Lê o texto de um arquivo .vm e percorre os comandos um a um.
 *
 * Uso:
 *   const parser = new Parser(textoDoVm);
 *   while (parser.hasMoreLines()) {
 *     parser.advance();
 *     parser.commandType(); parser.arg1(); parser.arg2();
 *   }
 */
export class Parser {
  #commands = []; // { words: string[], lineNumber: number, text: string }
  #index = -1;    // -1 = ainda não chamou advance()

  constructor(vmText) {
    if (typeof vmText !== 'string') {
      throw new TypeError('Parser: esperado o texto do arquivo .vm (string)');
    }
    const lines = vmText.split(/\r?\n/);
    lines.forEach((raw, i) => {
      const commentAt = raw.indexOf('//');
      const text = (commentAt >= 0 ? raw.slice(0, commentAt) : raw).trim();
      if (text === '') return;
      this.#commands.push({
        words: text.split(/\s+/),
        lineNumber: i + 1,
        text,
      });
    });
  }

  /** Há comando depois do atual? */
  hasMoreLines() {
    return this.#index + 1 < this.#commands.length;
  }

  /** Mesmo que hasMoreLines(): é o nome usado no enunciado do professor. */
  hasMoreCommands() {
    return this.hasMoreLines();
  }

  /** Passa para o próximo comando. Só chamar se hasMoreLines() for true. */
  advance() {
    if (!this.hasMoreLines()) {
      throw new Error('Parser: advance() chamado sem mais comandos');
    }
    this.#index++;
  }

  /** Tipo do comando atual (uma das constantes de commandTypes.js). */
  commandType() {
    const { words } = this.#current();
    const keyword = words[0];
    if (ARITHMETIC_COMMANDS.has(keyword)) return C_ARITHMETIC;
    const type = KEYWORD_TYPES[keyword];
    if (type === undefined) {
      this.#fail(`comando desconhecido "${keyword}"`);
    }
    return type;
  }

  /**
   * Primeiro argumento: para C_ARITHMETIC, o próprio comando ("add");
   * para os outros, a segunda palavra ("local", "LOOP", "Main.fib").
   * Não deve ser chamado para C_RETURN.
   */
  arg1() {
    const type = this.commandType();
    const { words } = this.#current();
    if (type === C_ARITHMETIC) return words[0];
    if (type === C_RETURN) this.#fail('arg1() não se aplica a return');
    if (words.length < 2) this.#fail(`"${words[0]}" precisa de argumento`);
    return words[1];
  }

  /** Segundo argumento como número. Só para push, pop, function e call. */
  arg2() {
    const type = this.commandType();
    const { words } = this.#current();
    if (!TYPES_WITH_ARG2.has(type)) {
      this.#fail(`arg2() não se aplica a "${words[0]}"`);
    }
    if (words.length < 3) this.#fail(`"${words[0]}" precisa de dois argumentos`);
    const n = Number(words[2]);
    if (!Number.isInteger(n) || n < 0) {
      this.#fail(`"${words[2]}" não é um inteiro não negativo`);
    }
    return n;
  }

  #current() {
    if (this.#index < 0) {
      throw new Error('Parser: chame advance() antes de ler o comando');
    }
    return this.#commands[this.#index];
  }

  #fail(message) {
    const { lineNumber, text } = this.#current();
    throw new Error(`Parser, linha ${lineNumber} ("${text}"): ${message}`);
  }
}

// Tradução dos 9 comandos aritméticos/lógicos da VM para Assembly Hack.
// Fica em arquivo separado para não mexer na base do CodeWriter (do Lucas):
// o método writeArithmetic só chama translateArithmetic e grava as linhas.
//
// Convenção Hack: verdadeiro = -1 (todos os bits 1), falso = 0.
// SP aponta para a próxima posição livre; o topo da pilha está em SP-1.

// Tira y do topo, deixa A apontando para x (que vira o resultado).
const POP_Y_POINT_X = [
  '@SP',
  'AM=M-1', // SP--, A = endereço de y
  'D=M',    // D = y
  'A=A-1',  // A = endereço de x
];

// Operações de dois operandos: o resultado sobrescreve x, SP já foi decrementado.
const BINARY = {
  add: 'M=D+M', // x + y
  sub: 'M=M-D', // x - y (a ordem importa)
  and: 'M=D&M', // x & y
  or: 'M=D|M',  // x | y
};

// Operações de um operando: modificam o topo no lugar, SP não muda.
const UNARY = {
  neg: 'M=-M',
  not: 'M=!M',
};

// Comparações: salto condicional sobre D = x - y.
const COMPARE = {
  eq: 'JEQ',
  gt: 'JGT',
  lt: 'JLT',
};

let fallbackCounter = 0;
const defaultNextLabel = () => `CMP_${fallbackCounter++}`;

/**
 * @param {string} command  um de add, sub, neg, eq, gt, lt, and, or, not
 * @param {() => string} nextLabel  gera um rótulo único a cada chamada
 *        (no CodeWriter: () => this.#nextLabel())
 * @returns {string[]} linhas de Assembly, a primeira é um comentário
 */
export function translateArithmetic(command, nextLabel = defaultNextLabel) {
  const header = `// ${command}`;

  if (command in BINARY) {
    return [header, ...POP_Y_POINT_X, BINARY[command]];
  }

  if (command in UNARY) {
    return [header, '@SP', 'A=M-1', UNARY[command]];
  }

  if (command in COMPARE) {
    const label = nextLabel();
    return [
      header,
      ...POP_Y_POINT_X,
      'D=M-D',            // D = x - y
      'M=-1',             // supõe verdadeiro
      `@${label}`,
      `D;${COMPARE[command]}`, // se for verdade, já está certo: pula
      '@SP',
      'A=M-1',
      'M=0',              // senão, falso
      `(${label})`,
    ];
  }

  throw new Error(`writeArithmetic: comando aritmético desconhecido "${command}"`);
}

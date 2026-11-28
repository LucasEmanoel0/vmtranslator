import { writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { C_PUSH, C_POP } from '../parser/commandTypes.js';

const BASE_POINTERS = {
  local: 'LCL',
  argument: 'ARG',
  this: 'THIS',
  that: 'THAT',
};

export class CodeWriter {
  constructor(outputPath) {
    this.outputPath = outputPath;
    this.lines = [];
    this.fileName = '';
    this.labelCount = 0;
  }

  setFileName(vmFilePath) {
    this.fileName = basename(vmFilePath, extname(vmFilePath));
  }

  writePushPop(command, segment, index) {
    if (!Number.isInteger(index) || index < 0) {
      throw new Error(`Índice inválido em ${segment}: ${index}`);
    }

    if (command === C_PUSH) {
      this.#comment(`push ${segment} ${index}`);
      this.#loadSegmentValueIntoD(segment, index);
      this.#pushD();
    } else if (command === C_POP) {
      this.#comment(`pop ${segment} ${index}`);
      this.#popIntoSegment(segment, index);
    } else {
      throw new Error(`writePushPop recebeu um comando que não é push/pop: ${command}`);
    }
  }

  writeArithmetic(command) {
    throw new Error(`writeArithmetic('${command}'): não implementado (Augusto)`);
  }

  close() {
    writeFileSync(this.outputPath, this.toString());
  }

  toString() {
    return this.lines.join('\n') + '\n';
  }

  #loadSegmentValueIntoD(segment, index) {
    if (segment === 'constant') {
      this.#emit(`@${index}`, 'D=A');
    } else if (segment in BASE_POINTERS) {
      this.#emit(`@${index}`, 'D=A', `@${BASE_POINTERS[segment]}`, 'A=D+M', 'D=M');
    } else {
      throw new Error(`push ${segment}: ainda não implementado`);
    }
  }

  #pushD() {
    this.#emit('@SP', 'A=M', 'M=D', '@SP', 'M=M+1');
  }

  #popIntoSegment(segment, index) {
    if (segment === 'constant') {
      throw new Error('Não existe pop constant');
    }

    if (segment in BASE_POINTERS) {
      this.#emit(`@${index}`, 'D=A', `@${BASE_POINTERS[segment]}`, 'D=D+M', '@R13', 'M=D');
      this.#popIntoD();
      this.#emit('@R13', 'A=M', 'M=D');
    } else {
      throw new Error(`pop ${segment}: ainda não implementado`);
    }
  }

  #popIntoD() {
    this.#emit('@SP', 'AM=M-1', 'D=M');
  }

  #nextLabel(prefix = 'LABEL') {
    return `${prefix}_${this.labelCount++}`;
  }

  #comment(text) {
    this.lines.push(`// ${text}`);
  }

  #emit(...instructions) {
    this.lines.push(...instructions);
  }
}

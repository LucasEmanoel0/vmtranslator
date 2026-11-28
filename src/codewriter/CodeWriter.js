import { writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { C_PUSH, C_POP } from '../parser/commandTypes.js';
import { translateArithmetic } from './arithmetic.js';

const BASE_POINTERS = {
  local: 'LCL',
  argument: 'ARG',
  this: 'THIS',
  that: 'THAT',
};

const TEMP_BASE = 5;
const TEMP_SIZE = 8;

export class CodeWriter {
  constructor(outputPath) {
    this.outputPath = outputPath;
    this.lines = [];
    this.fileName = '';
    this.labelCount = 0;
    this.currentFunction = '';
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
    this.#emit(...translateArithmetic(command, () => this.#nextLabel('CMP')));
  }

  writeLabel(label) {
    this.#comment(`label ${label}`);
    this.#emit(`(${this.#scopedLabel(label)})`);
  }

  writeGoto(label) {
    this.#comment(`goto ${label}`);
    this.#emit(`@${this.#scopedLabel(label)}`, '0;JMP');
  }

  writeIf(label) {
    this.#comment(`if-goto ${label}`);
    this.#popIntoD();
    this.#emit(`@${this.#scopedLabel(label)}`, 'D;JNE');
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
      this.#emit(`@${this.#fixedAddress(segment, index)}`, 'D=M');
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
      this.#popIntoD();
      this.#emit(`@${this.#fixedAddress(segment, index)}`, 'M=D');
    }
  }

  #popIntoD() {
    this.#emit('@SP', 'AM=M-1', 'D=M');
  }

  #fixedAddress(segment, index) {
    switch (segment) {
      case 'temp':
        if (index >= TEMP_SIZE) throw new Error(`temp vai de 0 a 7, recebeu ${index}`);
        return TEMP_BASE + index;
      case 'pointer':
        if (index > 1) throw new Error(`pointer só aceita 0 ou 1, recebeu ${index}`);
        return index === 0 ? 'THIS' : 'THAT';
      case 'static':
        if (!this.fileName) throw new Error('Chame setFileName antes de usar static');
        return `${this.fileName}.${index}`;
      default:
        throw new Error(`Segmento desconhecido: ${segment}`);
    }
  }

  #scopedLabel(label) {
    if (!/^[A-Za-z_.:][A-Za-z0-9_.:]*$/.test(label)) {
      throw new Error(`Nome de rótulo inválido: ${label}`);
    }
    return this.currentFunction ? `${this.currentFunction}$${label}` : label;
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

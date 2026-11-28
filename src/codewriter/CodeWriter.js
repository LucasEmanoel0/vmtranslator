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
    // Função VM sendo traduzida agora: prefixo dos rótulos (f$LOOP) e dos
    // endereços de retorno (f$ret.i). Atualizada em writeFunction.
    this.currentFunction = '';
    this.returnCount = 0; // contador dos rótulos de retorno (f$ret.i)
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

  // function f nVars:
  //   (f)              rótulo de entrada, para onde o call salta
  //   push 0 (nVars×)  aloca e zera as variáveis locais
  writeFunction(functionName, nVars) {
    if (!functionName) throw new Error('function precisa de um nome');
    if (!Number.isInteger(nVars) || nVars < 0) {
      throw new Error(`function ${functionName}: nVars inválido (${nVars})`);
    }
    this.currentFunction = functionName;
    this.#comment(`function ${functionName} ${nVars}`);
    this.#emit(`(${functionName})`);
    for (let i = 0; i < nVars; i++) {
      this.#emit('@SP', 'A=M', 'M=0', '@SP', 'M=M+1');
    }
  }

  // Bootstrap: código que roda antes de tudo quando o programa tem Sys.vm.
  //   SP = 256
  //   call Sys.init 0   (um call completo, não só um goto: deixa
  //                      SP = 261, LCL = 261 e ARG = 256, que os testes conferem)
  // O main chama isto uma vez, antes do primeiro arquivo, só para diretórios
  // que contenham Sys.vm.
  writeInit() {
    this.#comment('bootstrap');
    this.#emit('@256', 'D=A', '@SP', 'M=D');
    this.writeCall('Sys.init', 0);
  }

  // call f nArgs:
  //   push retAddr              rótulo único: chamador$ret.i
  //   push LCL, ARG, THIS, THAT salva o estado de quem chamou
  //   ARG = SP - 5 - nArgs      ARG passa a apontar para o argument 0 de f
  //   LCL = SP                  os locais de f começam aqui
  //   goto f
  //   (retAddr)                 o return volta para cá
  writeCall(functionName, nArgs) {
    if (!functionName) throw new Error('call precisa de um nome de função');
    if (!Number.isInteger(nArgs) || nArgs < 0) {
      throw new Error(`call ${functionName}: nArgs inválido (${nArgs})`);
    }
    const caller = this.currentFunction || 'Bootstrap';
    const returnLabel = `${caller}$ret.${this.returnCount++}`;

    this.#comment(`call ${functionName} ${nArgs}`);
    this.#emit(`@${returnLabel}`, 'D=A');
    this.#pushD();
    for (const pointer of ['LCL', 'ARG', 'THIS', 'THAT']) {
      this.#emit(`@${pointer}`, 'D=M');
      this.#pushD();
    }
    this.#emit('@SP', 'D=M', `@${5 + nArgs}`, 'D=D-A', '@ARG', 'M=D'); // ARG = SP-5-nArgs
    this.#emit('@SP', 'D=M', '@LCL', 'M=D');                            // LCL = SP
    this.#emit(`@${functionName}`, '0;JMP');
    this.#emit(`(${returnLabel})`);
  }

  // return:
  //   endFrame = LCL                 (R13)
  //   retAddr  = *(endFrame - 5)     (R14) — ANTES de escrever em *ARG, porque
  //                                  com 0 argumentos *ARG é o próprio retAddr
  //   *ARG = pop()                   valor de retorno no lugar do argument 0
  //   SP = ARG + 1
  //   THAT, THIS, ARG, LCL = *(endFrame - 1), -2, -3, -4
  //   goto retAddr
  writeReturn() {
    this.#comment('return');
    this.#emit('@LCL', 'D=M', '@R13', 'M=D');            // R13 = endFrame
    this.#emit('@5', 'A=D-A', 'D=M', '@R14', 'M=D');     // R14 = retAddr
    this.#popIntoD();
    this.#emit('@ARG', 'A=M', 'M=D');                    // *ARG = valor de retorno
    this.#emit('@ARG', 'D=M+1', '@SP', 'M=D');           // SP = ARG + 1
    for (const pointer of ['THAT', 'THIS', 'ARG', 'LCL']) {
      this.#emit('@R13', 'AM=M-1', 'D=M', `@${pointer}`, 'M=D'); // endFrame-1..-4
    }
    this.#emit('@R14', 'A=M', '0;JMP');                  // goto retAddr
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

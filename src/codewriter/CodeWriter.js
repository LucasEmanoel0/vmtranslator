import { writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';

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

  writeArithmetic(command) {
    throw new Error(`writeArithmetic('${command}'): não implementado (Augusto)`);
  }

  close() {
    writeFileSync(this.outputPath, this.toString());
  }

  toString() {
    return this.lines.join('\n') + '\n';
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

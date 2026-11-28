#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Parser } from '../parser/Parser.js';
import { CodeWriter } from '../codewriter/CodeWriter.js';
import {
  C_ARITHMETIC, C_PUSH, C_POP, C_LABEL, C_GOTO, C_IF, C_FUNCTION, C_RETURN, C_CALL,
} from '../parser/commandTypes.js';

export function translateFile(vmPath, writer) {
  const parser = new Parser(readFileSync(vmPath, 'utf8'));
  writer.setFileName(vmPath);

  while (parser.hasMoreLines()) {
    parser.advance();
    const type = parser.commandType();

    switch (type) {
      case C_ARITHMETIC:
        writer.writeArithmetic(parser.arg1());
        break;
      case C_PUSH:
      case C_POP:
        writer.writePushPop(type, parser.arg1(), parser.arg2());
        break;
      case C_LABEL:
        writer.writeLabel(parser.arg1());
        break;
      case C_GOTO:
        writer.writeGoto(parser.arg1());
        break;
      case C_IF:
        writer.writeIf(parser.arg1());
        break;
      case C_FUNCTION:
        writer.writeFunction(parser.arg1(), parser.arg2());
        break;
      case C_CALL:
        writer.writeCall(parser.arg1(), parser.arg2());
        break;
      case C_RETURN:
        writer.writeReturn();
        break;
      default:
        throw new Error(`Comando ainda não suportado: ${type}`);
    }
  }
}

function main(args) {
  const input = args[0];
  if (!input) {
    console.error('Uso: node src/main/main.js <Arquivo.vm | Pasta>');
    process.exit(1);
  }

  let stats;
  try {
    stats = statSync(input);
  } catch {
    console.error(`Não encontrei: ${input}`);
    process.exit(1);
  }

  if (stats.isDirectory()) {
    console.error('Tradução de diretórios ainda não implementada (Parte 2).');
    process.exit(1);
  }

  if (extname(input) !== '.vm') {
    console.error(`O arquivo precisa terminar em .vm: ${input}`);
    process.exit(1);
  }

  const outputPath = input.slice(0, -'.vm'.length) + '.asm';
  const writer = new CodeWriter(outputPath);
  try {
    translateFile(input, writer);
  } catch (err) {
    console.error(`Erro ao traduzir ${input}: ${err.message}`);
    process.exit(1);
  }
  writer.close();
  console.log(`Gerado: ${outputPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}

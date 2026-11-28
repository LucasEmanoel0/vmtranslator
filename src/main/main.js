#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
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

export function vmFilesIn(dirPath) {
  return readdirSync(dirPath)
    .filter((name) => extname(name) === '.vm')
    .sort()
    .map((name) => join(dirPath, name));
}

export function translateDirectory(dirPath) {
  const dir = resolve(dirPath);
  const files = vmFilesIn(dir);
  if (files.length === 0) {
    throw new Error(`Nenhum arquivo .vm em ${dirPath}`);
  }

  const writer = new CodeWriter(join(dir, `${basename(dir)}.asm`));
  if (files.some((file) => basename(file) === 'Sys.vm')) {
    if (typeof writer.writeInit !== 'function') {
      throw new Error('A pasta tem Sys.vm, mas o bootstrap (writeInit) ainda não existe');
    }
    writer.writeInit();
  }
  for (const file of files) {
    translateFile(file, writer);
  }
  return writer;
}

export function translateSingleFile(vmPath) {
  if (extname(vmPath) !== '.vm') {
    throw new Error(`O arquivo precisa terminar em .vm: ${vmPath}`);
  }
  const writer = new CodeWriter(vmPath.slice(0, -'.vm'.length) + '.asm');
  translateFile(vmPath, writer);
  return writer;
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

  let writer;
  try {
    writer = stats.isDirectory() ? translateDirectory(input) : translateSingleFile(input);
  } catch (err) {
    console.error(`Erro ao traduzir ${input}: ${err.message}`);
    process.exit(1);
  }
  writer.close();
  console.log(`Gerado: ${writer.outputPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}

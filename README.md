# VMTranslator

Tradutor da linguagem VM do Nand2Tetris para Assembly Hack (Projects 07 e 08).

## Equipe

| Nome | Matrícula |
|---|---|
| Lucas Emanoel Amaral Gomes | 20250071250 |
| José Augusto Santos Lopes | 20260060115 |

## Linguagem

JavaScript, Node.js 24 (funciona a partir do Node 20). Não tem dependências externas.

## Estrutura

```
src/
  parser/       lê o .vm e separa cada comando em tipo e argumentos
  codewriter/   gera o Assembly Hack de cada comando
  main/         ponto de entrada: traduz um arquivo ou uma pasta
test/           testes unitários (node:test)
tools/          simulador Hack mínimo usado pelos testes
```

## Como executar

Não precisa compilar. Basta ter o Node instalado.

Traduzir um arquivo (gera `Arquivo.asm` ao lado do `.vm`):

```
node src/main/main.js caminho/Arquivo.vm
```

Traduzir uma pasta (gera um único `Pasta/Pasta.asm` com todos os `.vm` da pasta):

```
node src/main/main.js caminho/Pasta
```

Quando a pasta tem `Sys.vm`, o código de inicialização (bootstrap) entra no começo do `.asm`: `SP = 256` e `call Sys.init 0`.

Rodar os testes unitários:

```
npm test
```

## Funcionalidades

- `push` e `pop` nos 8 segmentos: `constant`, `local`, `argument`, `this`, `that`, `temp`, `pointer`, `static`
- Aritmética e lógica: `add`, `sub`, `neg`, `eq`, `gt`, `lt`, `and`, `or`, `not`
- Desvios: `label`, `goto`, `if-goto` (rótulos ficam no formato `Funcao$rotulo`)
- Funções: `function`, `call`, `return`
- Bootstrap e tradução de uma pasta inteira em um único `.asm`
- Mensagens de erro com o número da linha do `.vm` quando um comando é inválido

## Testes oficiais

Executados no CPU Emulator do Nand2Tetris.

| Projeto | Teste | Resultado |
|---|---|---|
| 07 | SimpleAdd | ✅ Passou |
| 07 | StackTest | ✅ Passou |
| 07 | BasicTest | ✅ Passou |
| 07 | PointerTest | ✅ Passou |
| 07 | StaticTest | ✅ Passou |
| 08 | BasicLoop | ✅ Passou |
| 08 | FibonacciSeries | ✅ Passou |
| 08 | SimpleFunction | ✅ Passou |
| 08 | NestedCall | ✅ Passou |
| 08 | FibonacciElement | ✅ Passou |
| 08 | StaticsTest | ✅ Passou |

São 57 testes unitários (Parser, aritmética, push/pop, desvios, funções, bootstrap e tradução de pastas).

## Vídeo

_(link do vídeo)_

https://drive.google.com/file/d/1SJtcU5UQ3gNZSnpIIAq1ZfYwgxcUui6b/view?usp=drive_link

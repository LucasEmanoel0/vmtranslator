const PREDEFINED = {
  SP: 0, LCL: 1, ARG: 2, THIS: 3, THAT: 4,
  ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`R${i}`, i])),
  SCREEN: 16384, KBD: 24576,
};

const to16 = (v) => ((v % 65536) + 65536) % 65536;
const signed = (v) => (v >= 32768 ? v - 65536 : v);

export function runHack(asm, initialRam = {}, maxSteps = 100000) {
  const lines = asm
    .split('\n')
    .map((l) => l.replace(/\/\/.*/, '').trim())
    .filter(Boolean);

  const symbols = { ...PREDEFINED };
  const program = [];
  for (const line of lines) {
    if (line.startsWith('(')) symbols[line.slice(1, -1)] = program.length;
    else program.push(line);
  }

  let nextVar = 16;
  const ram = new Array(32768).fill(0);
  for (const [addr, val] of Object.entries(initialRam)) ram[addr] = to16(val);

  let A = 0, D = 0, pc = 0;
  for (let step = 0; step < maxSteps && pc < program.length; step++) {
    const inst = program[pc];
    if (inst.startsWith('@')) {
      const sym = inst.slice(1);
      if (/^\d+$/.test(sym)) A = Number(sym);
      else {
        if (!(sym in symbols)) symbols[sym] = nextVar++;
        A = symbols[sym];
      }
      pc++;
      continue;
    }

    const [left, jump] = inst.split(';');
    const [dest, comp] = left.includes('=') ? left.split('=') : ['', left];
    const M = ram[A];
    const target = A;
    const value = to16(evalComp(comp, A, D, M));

    if (dest.includes('M')) ram[A] = value;
    if (dest.includes('D')) D = value;
    if (dest.includes('A')) A = value;

    const v = signed(value);
    const jumps = {
      JGT: v > 0, JEQ: v === 0, JGE: v >= 0, JLT: v < 0,
      JNE: v !== 0, JLE: v <= 0, JMP: true,
    };
    pc = jump && jumps[jump] ? target : pc + 1;
  }

  return { ram: ram.map(signed), symbols };
}

function evalComp(comp, A, D, M) {
  const table = {
    '0': 0, '1': 1, '-1': -1,
    D, A, M, '!D': ~D, '!A': ~A, '!M': ~M,
    '-D': -D, '-A': -A, '-M': -M,
    'D+1': D + 1, 'A+1': A + 1, 'M+1': M + 1,
    'D-1': D - 1, 'A-1': A - 1, 'M-1': M - 1,
    'D+A': D + A, 'D+M': D + M, 'A+D': D + A, 'M+D': D + M,
    'D-A': D - A, 'D-M': D - M, 'A-D': A - D, 'M-D': M - D,
    'D&A': D & A, 'D&M': D & M, 'D|A': D | A, 'D|M': D | M,
  };
  if (!(comp in table)) throw new Error(`comp inválido: ${comp}`);
  return table[comp];
}

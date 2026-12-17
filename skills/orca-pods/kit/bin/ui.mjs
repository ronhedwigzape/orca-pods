// How orca-pods looks in a terminal: the same style as the skills CLI (skills.sh), without dependencies.
// Only for people. In a pipe, a log or an agent's shell `fancy` is false, and each command prints plain text.
import readline from 'node:readline';
import { spawn } from 'node:child_process';

// Runs a program without blocking Node, so that the spinner can move.
export const capture = (bin, args, { timeout = 0, ...options } = {}) => new Promise((resolve) => {
  let stdout = ''; let stderr = ''; const p = spawn(bin, args, { ...options, timeout, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; }); p.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
  p.on('error', (e) => resolve({ status: 1, stdout, stderr: e.message })); p.on('close', (status) => resolve({ status: status ?? 1, stdout, stderr }));
});

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/g;
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹯＀-｠￠-￦]|\p{Extended_Pictographic}/u;
const charWidth = (c) => (WIDE.test(c) && !/[©®™↔↕▪▫]/.test(c) ? 2 : 1);
export const widthOf = (s) => [...s.replace(ANSI, '')].reduce((n, c) => n + charWidth(c), 0);

// Breaks plain text at spaces, and inside a word only when the word alone is too long.
export function wrap(text, width) {
  const lines = []; let line = '';
  for (let word of text.replace(ANSI, '').replace(CONTROL, ' ').split(' ')) {
    if (line && widthOf(line) + 1 + widthOf(word) <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    while (widthOf(word) > width) {
      let part = ''; for (const c of word) { if (widthOf(part + c) > width) break; part += c; }
      if (!part) break;
      lines.push(part); word = word.slice(part.length);
    }
    line = word;
  }
  return [...lines, line];
}

const LOGO = [
  ' ██████╗ ██████╗  ██████╗ █████╗     ██████╗  ██████╗ ██████╗ ███████╗',
  '██╔═══██╗██╔══██╗██╔════╝██╔══██╗    ██╔══██╗██╔═══██╗██╔══██╗██╔════╝',
  '██║   ██║██████╔╝██║     ███████║    ██████╔╝██║   ██║██║  ██║███████╗',
  '██║   ██║██╔══██╗██║     ██╔══██║    ██╔═══╝ ██║   ██║██║  ██║╚════██║',
  '╚██████╔╝██║  ██║╚██████╗██║  ██║    ██║     ╚██████╔╝██████╔╝███████║',
  ' ╚═════╝ ╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝    ╚═╝      ╚═════╝ ╚═════╝ ╚══════╝',
];
const GREYS = [250, 248, 245, 243, 240, 238];

// The old Windows console can't draw these characters.
const drawsUnicode = (env, platform) => (platform !== 'win32' ? env.TERM !== 'linux'
  : Boolean(env.WT_SESSION || env.TERMINUS_SUBLIME || env.ConEmuTask || env.TERMINAL_EMULATOR === 'JetBrains-JediTerm'
    || ['vscode', 'Terminus-Sublime'].includes(env.TERM_PROGRAM) || ['xterm-256color', 'alacritty'].includes(env.TERM)));

export function createUi({ out = process.stdout, input = process.stdin, env = process.env, platform = process.platform } = {}) {
  const fancy = Boolean(out.isTTY) && env.TERM !== 'dumb' && !env.CI;
  const color = fancy && !env.NO_COLOR;
  const uni = drawsUnicode(env, platform);
  const g = (a, b) => (uni ? a : b);
  const paint = (on, off) => (s) => (color ? `\x1b[${on}m${s}\x1b[${off}m` : String(s));
  const c = {
    bold: paint(1, 22), dim: paint(2, 22), red: paint(31, 39), green: paint(32, 39), yellow: paint(33, 39), blue: paint(34, 39),
    magenta: paint(35, 39), cyan: paint(36, 39), gray: paint(90, 39), text: paint('38;5;145', 39), muted: paint('38;5;102', 39),
    badge: (s) => (color ? `\x1b[46m\x1b[30m ${s} \x1b[39m\x1b[49m` : s),
  };
  const bar = c.gray(g('│', '|')); const tick = c.green(g('✓', '+')); const warnMark = c.yellow(g('▲', '!'));
  const put = (s = '') => out.write(`${s}\n`);
  const columns = () => Math.max(24, Math.min(out.columns || 80, 110));
  const say = (mark, text, style = (s) => s) => wrap(text, columns() - 4).forEach((l, i) => put(`${i ? bar : mark}  ${style(l)}`));
  const line = (mark, text, style) => { put(bar); say(mark, text, style); };

  // A row in a box: { mark, label, text, indent, style, labelStyle }. Long text wraps under itself.
  function rows(list, width) {
    return list.flatMap((r) => {
      if (!r) return [''];
      const { mark = '', label = '', text = '', indent = 0, style = (s) => s, labelStyle = c.cyan } = r;
      const head = ' '.repeat(indent) + (mark ? `${mark} ` : '') + (label ? `${labelStyle(label)}${text ? ' ' : ''}` : '');
      const fits = widthOf(head) <= width / 2 || !text; const hang = fits ? widthOf(head) : indent + 2;
      const top = widthOf(head) <= width ? [head.trimEnd()] : wrap(label, width - indent - 2).map((l, i) => `${' '.repeat(indent)}${i ? '  ' : mark ? `${mark} ` : ''}${labelStyle(l)}`);
      const body = !text ? [] : wrap(text, width - (fits ? widthOf(head) : hang));
      const pad = ' '.repeat(hang);
      if (!text) return top;
      return fits ? body.map((l, i) => (i ? pad : head) + (l ? style(l) : '')) : [...top, ...body.map((l) => pad + style(l))];
    });
  }
  function box(title, list) {
    const max = columns() - 6; const lines = ['', ...rows(list, max), ''];
    const inner = Math.max(widthOf(title) + 2, ...lines.map(widthOf)) + 2; const h = g('─', '-');
    put(bar);
    put(`${c.green(g('◇', 'o'))}  ${title} ${c.gray(h.repeat(Math.max(1, inner - widthOf(title) - 1)) + g('╮', '+'))}`);
    for (const l of lines) put(`${bar}  ${l}${' '.repeat(Math.max(0, inner - widthOf(l)))}${bar}`);
    put(c.gray(`${g('├', '+')}${h.repeat(inner + 2)}${g('╯', '+')}`));
  }

  // Shows a moving mark until the work is done. The work must not block Node for the mark to move.
  async function spin(message, work, done = message) {
    if (!fancy) return work;
    const frames = uni ? ['◒', '◐', '◓', '◑'] : ['-', '\\', '|', '/']; let i = 0; const start = Date.now();
    const text = wrap(message, columns() - 8)[0];
    const draw = () => out.write(`\x1b[1G\x1b[J${c.magenta(frames[i++ % 4])}  ${text}${'.'.repeat(Math.floor((Date.now() - start) / 600) % 4)}`);
    const show = () => out.write('\x1b[?25h'); const stop = () => { show(); out.write('\n'); process.exit(130); };
    put(bar); out.write('\x1b[?25l'); process.once('SIGINT', stop); process.once('exit', show); draw(); const timer = setInterval(draw, 80);
    let ok = false;
    try { const r = await work; ok = true; return r; } finally {
      clearInterval(timer); process.off('SIGINT', stop); process.off('exit', show); out.write('\x1b[1G\x1b[J'); show();
      say(ok ? c.green(g('◇', 'o')) : c.red(g('■', 'x')), ok && typeof done === 'function' ? done(await work) : ok ? done : message);
    }
  }

  // Yes or No with the arrow keys. No is the default, and Esc or Ctrl+C means No.
  function confirm(message) {
    return new Promise((resolve) => {
      let yes = false; const on = c.green(g('●', '>')); const off = c.dim(g('○', ' '));
      const lines = wrap(message, columns() - 4); const height = lines.length + 2;
      const draw = (again) => {
        if (again) out.write(`\x1b[${height}A\x1b[1G\x1b[J`);
        lines.forEach((l, i) => put(`${i ? c.cyan(g('│', '|')) : c.cyan(g('◆', '*'))}  ${l}`));
        put(`${c.cyan(g('│', '|'))}  ${yes ? `${on} Yes` : `${off} ${c.dim('Yes')}`} ${c.dim('/')} ${yes ? `${off} ${c.dim('No')}` : `${on} No`}`);
        put(c.cyan(g('└', '-')));
      };
      const finish = (answer) => {
        input.off('keypress', key); input.setRawMode?.(false); input.pause(); out.write(`\x1b[?25h\x1b[${height}A\x1b[1G\x1b[J`);
        say(c.green(g('◇', 'o')), message); put(`${bar}  ${c.dim(answer ? 'Yes' : 'No')}`); resolve(answer);
      };
      const key = (s, k = {}) => {
        if (k.name === 'escape' || (k.ctrl && k.name === 'c')) return finish(false);
        if (/^y$/i.test(s || '')) return finish(true);
        if (/^n$/i.test(s || '')) return finish(false);
        if (k.name === 'return' || k.name === 'enter') return finish(yes);
        if (['left', 'right', 'up', 'down', 'tab', 'h', 'l'].includes(k.name)) { yes = !yes; draw(true); }
      };
      put(bar); out.write('\x1b[?25l'); readline.emitKeypressEvents(input); input.setRawMode?.(true); input.resume(); input.on('keypress', key); draw(false);
    });
  }

  return {
    fancy, c, box, spin, confirm, put, tick, warnMark, mark: g,
    logo() {
      put(); if (!uni || columns() < widthOf(LOGO[0])) return;
      LOGO.forEach((l, i) => put(color ? `\x1b[38;5;${GREYS[i]}m${l}\x1b[0m` : l)); put();
    },
    intro: (title, note = '') => put(`${c.gray(g('┌', '+'))}  ${c.badge(title)}${note ? ` ${c.dim(note)}` : ''}`),
    step: (text) => line(c.green(g('◇', 'o')), text),
    info: (text) => line(c.blue(g('●', '*')), text),
    warn: (text) => line(warnMark, text),
    error: (text) => line(c.red(g('■', 'x')), text, c.red),
    outro(head, text = '', good = true) {
      put(bar); const lines = wrap(`${head}${text ? `  ${text}` : ''}`, columns() - 4);
      lines.forEach((l, i) => put(i ? `   ${c.dim(l)}` : `${c.gray(g('└', '-'))}  ${l.startsWith(head) ? (good ? c.green : c.yellow)(head) + c.dim(l.slice(head.length)) : l}`)); put();
    },
  };
}

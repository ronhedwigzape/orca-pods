#!/usr/bin/env node
// Orca Pods run report. Reads .pods/report.json, refuses claims without proof, and writes
// .pods/REPORT.md and .pods/report.html (one self-contained page).
//
//   node report.mjs --dir <repo>
//
// report.json:
// {
//   "objective": "", "mode": "", "branch": "pods/…", "singleFamily": false, "summary": ["…"],
//   "verify": { "status": "pass|fail", "output": "VERIFY.md result on the final HEAD" },
//   "pipeline": [{ "step": "", "source": "AGENTS.md:12", "who": "verifier",
//                  "status": "done|not-applicable|not-done", "proof": "when done", "reason": "otherwise" }],
//   "items": [{ "id": "", "title": "", "gravity": "", "door": "two-way|one-way", "approved": false,
//               "verdict": "ACCEPT|REVISE|REJECT", "rounds": 1, "evidence": "", "artifacts": [".pods/artifacts/…"],
//               "maker": { "agent": "", "family": "", "model": "", "effort": "", "confirmed": true }, "checker": { … } }],
//   "sample": ["what to look at first"], "skills": [{ "name": "", "helped": true, "note": "" }],
//   "olderBugs": ["bugs from before this run, not fixed: what the user sees, file:line"],
//   "missingSkills": [], "learning": ["slips ready for a guardrail or rule"], "risks": []
// }
// "maker" is a list when several agents built the item, or when the work came from outside pods.
// "approved" is true only after the user said yes to a one-way door. An empty pipeline means the
// project has no instructions.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2); const i = args.indexOf('--dir');
const REPO = path.resolve(i >= 0 ? args[i + 1] : '.'); const PODS = path.join(REPO, '.pods');
const stop = (lines) => { console.error([].concat(lines).join('\n')); process.exit(1); };

let d; try { d = JSON.parse(fs.readFileSync(path.join(PODS, 'report.json'), 'utf8')); } catch (e) { stop(`${path.join(PODS, 'report.json')} is missing or isn't valid JSON: ${e.message}`); }

const bad = []; const need = (ok, message) => { if (!ok) bad.push(`- ${message}`); };
const list = (name) => { const v = d[name]; if (v === undefined) return []; need(Array.isArray(v), `${name} must be a list`); return Array.isArray(v) ? v : []; };
for (const k of ['objective', 'mode', 'branch']) need(d[k], `${k} is missing`);
need(Array.isArray(d.pipeline), 'pipeline is missing; use [] only if the project has no instructions');
need(Array.isArray(d.items) && d.items.length, 'items is missing or empty');
need(['pass', 'fail'].includes(d.verify?.status), 'verify.status must be pass or fail');
need(d.verify?.output, 'verify needs its output');
const pipeline = list('pipeline'); const items = list('items');
for (const p of pipeline) {
  const name = `pipeline step "${p.step}"`;
  need(['done', 'not-applicable', 'not-done'].includes(p.status), `${name} has no valid status`);
  if (p.status === 'done') need(p.proof, `${name} needs proof`); else need(p.reason, `${name} needs a reason`);
}
for (const t of items) {
  need(['ACCEPT', 'REVISE', 'REJECT'].includes(t.verdict), `${t.id}: verdict must be ACCEPT, REVISE or REJECT`);
  need(['one-way', 'two-way'].includes(t.door), `${t.id}: door must be one-way or two-way`);
  const makers = [].concat(t.maker || []);
  need(makers.length && makers.every((m) => m.agent) && t.checker?.agent, `${t.id}: needs a maker and a checker`);
  need(t.evidence, `${t.id}: the verdict needs evidence`);
  const c = t.checker?.family;
  if (!d.singleFamily && t.checker) need(c && c !== 'unknown' && makers.every((m) => m.family && m.family !== 'unknown' && m.family !== c), `${t.id}: maker and checker are the same family or unknown; check again or set singleFamily`);
  for (const a of t.artifacts || []) {
    const f = path.resolve(REPO, a);
    if (f !== REPO && !f.startsWith(REPO + path.sep)) need(false, `${t.id}: ${a} is outside the project`);
    else need(fs.existsSync(f), `${t.id}: ${a} doesn't exist`);
  }
}
if (bad.length) stop(['The report has claims without proof. Fix report.json, or do the missing work:', ...bad]);

const open = [
  ...(d.verify.status === 'fail' ? ['The final checks failed'] : []),
  ...items.filter((t) => t.verdict !== 'ACCEPT').map((t) => `${t.id} is ${t.verdict}`),
  ...items.filter((t) => t.door === 'one-way' && t.approved !== true).map((t) => `${t.id} needs your decision (can't be undone)`),
  ...pipeline.filter((p) => p.status === 'not-done').map((p) => `Project step not done: ${p.step} (${p.reason})`),
];
const headline = open.length ? 'Not ready' : 'Ready for you to merge';
const who = (v) => [].concat(v).map(one).join(', then ');
const one = (a) => `${a.agent} (${[a.family, `${a.model || 'default model'}${a.confirmed ? '' : ', requested, not confirmed'}`, a.effort].filter(Boolean).join(', ')})`;
const sections = [
  ['Look at these first', list('sample')], ['Open risks', list('risks')], ['Older bugs found, not fixed', list('olderBugs')],
  ['Skills', [...list('skills').map((s) => `${s.name}: ${s.helped ? 'helped' : "didn't help"}${s.note ? ` (${s.note})` : ''}`), ...list('missingSkills').map((s) => `Missing: ${s}`)]],
  ['Ready for a guardrail or rule', list('learning')],
].filter(([, v]) => v.length);

// Markdown
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const md = [`# ${headline}`, '', `**${cell(d.objective)}** · ${d.mode} · \`${d.branch}\``, '',
  ...(d.singleFamily ? ['**Only one model family was available**, so the checks were less independent.', ''] : []),
  ...(open.length ? ["## What's left", '', ...open.map((o) => `- ${o}`), ''] : []),
  ...(list('summary').length ? ['## What changed', '', ...list('summary').map((s) => `- ${s}`), ''] : []),
  '## Items', '', '| Item | Verdict | Built by | Checked by | Rounds | Evidence |', '|---|---|---|---|---|---|',
  ...items.map((t) => `| ${cell(t.id)}: ${cell(t.title)}${t.door === 'one-way' ? ' (one-way door)' : ''} | ${t.verdict} | ${cell(who(t.maker))} | ${cell(who(t.checker))} | ${t.rounds ?? 1} | ${[cell(t.evidence), ...(t.artifacts || []).map((a) => `\`${a}\``)].join('<br>')} |`), '',
  ...(pipeline.length ? ['## Project pipeline', '', '| Step | From | Who | Status | Proof or reason |', '|---|---|---|---|---|', ...pipeline.map((p) => `| ${[p.step, p.source, p.who, p.status, p.proof || p.reason].map(cell).join(' | ')} |`), ''] : []),
  '## Final checks', '', `**${d.verify.status}**`, '', '```', String(d.verify.output).replace(/```/g, "'''"), '```', '',
  ...sections.flatMap(([t, v]) => [`## ${t}`, '', ...v.map((x) => `- ${x}`), ''])].join('\n');

// HTML
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const artifact = (a) => {
  const f = path.resolve(REPO, a); const mime = MIME[path.extname(a).toLowerCase()];
  if (mime && fs.statSync(f).size < 4e6) return `<figure><img loading="lazy" alt="${e(path.basename(a))}" src="data:${mime};base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${e(a)}</figcaption></figure>`;
  return `<p><code>${e(a)}</code></p>`;
};
const tone = { ACCEPT: 'ok', done: 'ok', pass: 'ok', 'not-applicable': 'mute' };
const pill = (s) => `<span class="pill ${tone[s] || 'warn'}">${e(String(s).replace('-', ' '))}</span>`;
const ul = (v) => `<ul>${v.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`;
const attention = (t) => t.verdict !== 'ACCEPT' || (t.door === 'one-way' && t.approved !== true);
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(headline)}: ${e(d.objective)}</title>
<style>:root{color-scheme:light dark;--bg:#fff;--fg:#16202a;--mute:#5b6875;--line:#dbe1e7;--soft:#f4f6f8;--ok:#116a3c;--warn:#a13b00}@media(prefers-color-scheme:dark){:root{--bg:#10161c;--fg:#e6ebf0;--mute:#9aa7b4;--line:#2a343e;--soft:#182029;--ok:#6fd39b;--warn:#ffa26b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,sans-serif}main{max-width:60rem;margin:auto;padding:2rem 1rem 4rem}h1{margin:.2rem 0;font-size:1.9rem;line-height:1.2}h2{margin:2.2rem 0 .7rem;font-size:1.2rem}.meta,figcaption{color:var(--mute)}.warn{color:var(--warn)}.ok{color:var(--ok)}.mute{color:var(--mute)}
.pill{border:1px solid currentColor;border-radius:1rem;padding:.05rem .6rem;font-size:.8rem;white-space:nowrap}details{border:1px solid var(--line);border-radius:.5rem;margin:.5rem 0;padding:.7rem .9rem}summary{cursor:pointer}summary .pill{margin-left:.5rem}pre{overflow:auto;background:var(--soft);padding:.8rem;border-radius:.4rem;white-space:pre-wrap;overflow-wrap:anywhere}code{overflow-wrap:anywhere}figure{margin:1rem 0}img{max-width:100%;max-height:36rem;border:1px solid var(--line)}.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:.5rem .6rem;border-bottom:1px solid var(--line)}label{display:inline-block;margin:.3rem 0}</style>
<main><p class="meta">${e(d.mode)} · <code>${e(d.branch)}</code></p><h1 class="${open.length ? 'warn' : 'ok'}">${headline}</h1><p>${e(d.objective)}</p>
${d.singleFamily ? '<p class="warn">Only one model family was available, so the checks were less independent.</p>' : ''}${open.length ? `<h2>What's left</h2>${ul(open)}` : ''}${list('summary').length ? `<h2>What changed</h2>${ul(list('summary'))}` : ''}
<h2>Items</h2><label><input type="checkbox" id="only"> Only what needs attention</label>
${items.map((t) => `<details class="item" data-open="${attention(t)}"${attention(t) ? ' open' : ''}><summary><b>${e(t.id)}</b> ${e(t.title)} ${pill(t.verdict)}${t.door === 'one-way' ? `<span class="pill ${t.approved === true ? 'ok' : 'warn'}">one-way door${t.approved === true ? ', approved' : ''}</span>` : ''}</summary><p>Built by ${e(who(t.maker))}<br>Checked by ${e(who(t.checker))}, ${e(t.rounds ?? 1)} round(s)</p><pre>${e(t.evidence)}</pre>${(t.artifacts || []).map(artifact).join('')}</details>`).join('\n')}
${pipeline.length ? `<h2>Project pipeline</h2><div class="wrap"><table><tr><th>Step<th>From<th>Who<th>Status<th>Proof or reason</tr>${pipeline.map((p) => `<tr class="item" data-open="${p.status === 'not-done'}"><td>${e(p.step)}<td>${e(p.source)}<td>${e(p.who)}<td>${pill(p.status)}<td>${e(p.proof || p.reason)}</tr>`).join('')}</table></div>` : ''}
<h2>Final checks ${pill(d.verify.status)}</h2><pre>${e(d.verify.output)}</pre>
${sections.map(([t, v]) => `<h2>${e(t)}</h2>${ul(v)}`).join('')}</main>
<script>document.getElementById('only').onchange=(ev)=>document.querySelectorAll('.item').forEach((x)=>{x.hidden=ev.target.checked&&x.dataset.open!=='true'})</script></html>`;

fs.writeFileSync(path.join(PODS, 'REPORT.md'), md); fs.writeFileSync(path.join(PODS, 'report.html'), html);
console.log([headline, ...open.map((o) => `- ${o}`), path.join(PODS, 'REPORT.md'), path.join(PODS, 'report.html')].join('\n'));

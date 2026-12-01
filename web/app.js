import { analyzeCrashLog } from '/dist/analyzer.js';

const $ = (id) => document.getElementById(id);
const log = $('log'), drop = $('drop'), error = $('error');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function render(result) {
  const meta = $('meta'); meta.replaceChildren();
  const m = result.metadata;
  for (const [label, value] of [['Minecraft', m.minecraftVersion], ['Loader', [m.loader, m.loaderVersion].filter(Boolean).join(' ')], ['Java', m.javaVersion], ['Lines', String(result.lineCount)]]) {
    const box = element('div'); box.append(element('dt', label), element('dd', value || 'Unknown')); meta.append(box);
  }
  const list = $('issues'); list.replaceChildren();
  for (const issue of result.issues) {
    const card = element('article', undefined, `issue ${issue.severity}`);
    const title = element('h2', issue.title); title.append(' ', element('small', `${issue.severity}, ${issue.confidence} confidence`));
    const actions = element('ul'); issue.actions.forEach((action) => actions.append(element('li', action)));
    card.append(title, element('p', issue.summary), actions);
    if (issue.evidence.length) card.append(element('pre', issue.evidence.join('\n')));
    list.append(card);
  }
  $('result').hidden = false;
}

function run() {
  error.textContent = '';
  try { render(analyzeCrashLog(log.value)); } catch (problem) { $('result').hidden = true; error.textContent = problem.message; }
}

async function load(file) {
  if (!file) return;
  log.value = await file.text();
  run();
}

$('run').addEventListener('click', run);
$('file').addEventListener('change', (event) => load(event.target.files?.[0]));
drop.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList.add('active'); });
drop.addEventListener('dragleave', () => drop.classList.remove('active'));
drop.addEventListener('drop', (event) => { event.preventDefault(); drop.classList.remove('active'); load(event.dataTransfer.files?.[0]); });

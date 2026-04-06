import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CATEGORIES = [
  'Groceries',
  'Takeout',
  'Entertainment',
  'Fuel',
  'Tolls',
  'Misc',
];

const POLL_MS = 5000;
const DESC_MAX = 200;

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function currentMonthStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function todayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lastDayOfMonth(yyyyMm) {
  const [y, m] = yyyyMm.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function monthEndStr(yyyyMm) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const last = lastDayOfMonth(yyyyMm);
  return `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

function readConfig() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = {
    url: params.get('supabase_url') || params.get('url'),
    key: params.get('supabase_key') || params.get('key'),
  };
  const url =
    fromQuery.url ||
    window.__SUPABASE_URL__ ||
    '';
  const key =
    fromQuery.key ||
    window.__SUPABASE_ANON_KEY__ ||
    '';
  return { url: url.trim(), key: key.trim() };
}

function fillCategorySelect(selectEl) {
  selectEl.innerHTML = '';
  for (const c of CATEGORIES) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    selectEl.appendChild(opt);
  }
}

function barClass(pct, limit) {
  if (limit <= 0) return 'neutral';
  if (pct >= 100) return 'red';
  if (pct >= 80) return 'amber';
  return 'green';
}

function formatMoney(n) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(n);
}

const statusEl = document.getElementById('status');
const monthInput = document.getElementById('month-input');
const readonlyHint = document.getElementById('readonly-hint');
const limitsGrid = document.getElementById('limits-grid');
const saveLimitsBtn = document.getElementById('save-limits');
const summaryEl = document.getElementById('summary');
const addSection = document.getElementById('add-section');
const addForm = document.getElementById('add-form');
const addAmount = document.getElementById('add-amount');
const addDescription = document.getElementById('add-description');
const addCategory = document.getElementById('add-category');
const addDate = document.getElementById('add-date');
const entriesList = document.getElementById('entries-list');
const editDialog = document.getElementById('edit-dialog');
const editForm = document.getElementById('edit-form');
const editId = document.getElementById('edit-id');
const editAmount = document.getElementById('edit-amount');
const editDescription = document.getElementById('edit-description');
const editCategory = document.getElementById('edit-category');
const editDate = document.getElementById('edit-date');
const editCancel = document.getElementById('edit-cancel');

fillCategorySelect(addCategory);
fillCategorySelect(editCategory);

const { url: supabaseUrl, key: supabaseKey } = readConfig();

if (!supabaseUrl || !supabaseKey) {
  statusEl.textContent =
    'Missing Supabase config. Set SUPABASE_URL and SUPABASE_ANON_KEY on the server, or open with ?supabase_url=…&supabase_key=… for local testing.';
} else {
  statusEl.textContent = '';
}

const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

let selectedMonth = currentMonthStr();
let entries = [];
let limitsMap = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
let pollTimer = null;

function setStatus(msg) {
  statusEl.textContent = msg || '';
}

function isPastMonth() {
  return selectedMonth < currentMonthStr();
}

function updateReadOnlyUi() {
  const ro = isPastMonth();
  readonlyHint.classList.toggle('hidden', !ro);
  addSection.classList.toggle('hidden', ro);
  const inputs = addForm.querySelectorAll('input, select, button');
  inputs.forEach((el) => {
    el.disabled = ro;
  });
}

async function loadLimits() {
  if (!supabase) return;
  const { data, error } = await supabase.from('category_limits').select('category, limit_amount');
  if (error) {
    setStatus(error.message);
    return;
  }
  limitsMap = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const row of data || []) {
    if (CATEGORIES.includes(row.category)) {
      limitsMap[row.category] = num(row.limit_amount);
    }
  }
  renderLimitsForm();
  renderSummary();
}

function renderLimitsForm() {
  limitsGrid.innerHTML = '';
  for (const c of CATEGORIES) {
    const row = document.createElement('div');
    row.className = 'limit-row';
    const label = document.createElement('span');
    label.textContent = c;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = '0.01';
    input.dataset.category = c;
    input.value = String(limitsMap[c] ?? 0);
    row.appendChild(label);
    row.appendChild(input);
    limitsGrid.appendChild(row);
  }
}

function totalsByCategory() {
  const t = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const e of entries) {
    if (CATEGORIES.includes(e.category)) {
      t[e.category] += num(e.amount);
    }
  }
  return t;
}

function renderSummary() {
  const totals = totalsByCategory();
  summaryEl.innerHTML = '';
  for (const c of CATEGORIES) {
    const spent = totals[c];
    const limit = limitsMap[c] ?? 0;
    const row = document.createElement('div');
    row.className = 'summary-row';

    const labelRow = document.createElement('div');
    labelRow.className = 'summary-label';
    const strong = document.createElement('strong');
    strong.textContent = c;
    const meta = document.createElement('span');
    meta.className = 'summary-meta';
    if (limit > 0) {
      const pct = (spent / limit) * 100;
      meta.textContent = `${formatMoney(spent)} / ${formatMoney(limit)} (${Math.round(pct)}%)`;
    } else {
      meta.textContent = `${formatMoney(spent)} · no limit`;
    }
    labelRow.appendChild(strong);
    labelRow.appendChild(meta);

    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    if (limit > 0) {
      const pct = Math.min(100, (spent / limit) * 100);
      fill.style.width = `${pct}%`;
      fill.classList.add(barClass((spent / limit) * 100, limit));
    } else {
      fill.style.width = spent > 0 ? '100%' : '0%';
      fill.classList.add('neutral');
    }
    track.appendChild(fill);

    row.appendChild(labelRow);
    row.appendChild(track);
    summaryEl.appendChild(row);
  }
}

function sortEntries(list) {
  return [...list].sort((a, b) => {
    const da = String(a.spent_on);
    const db = String(b.spent_on);
    if (da !== db) return db.localeCompare(da);
    return num(b.id) - num(a.id);
  });
}

function renderEntries() {
  entriesList.innerHTML = '';
  const sorted = sortEntries(entries);
  const ro = isPastMonth();

  if (sorted.length === 0) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'No entries this month.';
    entriesList.appendChild(p);
    return;
  }

  for (const e of sorted) {
    const card = document.createElement('div');
    card.className = 'entry';

    const main = document.createElement('div');
    main.className = 'entry-main';
    const amt = document.createElement('div');
    amt.className = 'entry-amount';
    amt.textContent = formatMoney(num(e.amount));
    const desc = document.createElement('div');
    desc.className = 'entry-desc';
    desc.textContent = e.description || '';
    const meta = document.createElement('div');
    meta.className = 'entry-meta';
    meta.textContent = `${e.category} · ${e.spent_on}`;
    main.appendChild(amt);
    main.appendChild(desc);
    main.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'entry-actions';

    if (!ro) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openEdit(e));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => deleteEntry(e.id));

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
    }

    card.appendChild(main);
    card.appendChild(actions);
    entriesList.appendChild(card);
  }
}

async function loadEntries() {
  if (!supabase) return;
  const start = `${selectedMonth}-01`;
  const end = monthEndStr(selectedMonth);
  const { data, error } = await supabase
    .from('entries')
    .select('*')
    .gte('spent_on', start)
    .lte('spent_on', end)
    .order('spent_on', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    setStatus(error.message);
    return;
  }
  setStatus('');
  entries = data || [];
  renderSummary();
  renderEntries();
}

async function refreshAll() {
  await loadLimits();
  await loadEntries();
}

function openEdit(e) {
  editId.value = String(e.id);
  editAmount.value = String(num(e.amount));
  editDescription.value = e.description || '';
  editCategory.value = e.category;
  editDate.value = String(e.spent_on).slice(0, 10);
  editDialog.showModal();
}

function closeEdit() {
  editDialog.close();
}

editCancel.addEventListener('click', closeEdit);

editForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!supabase) return;
  const id = num(editId.value);
  const amount = num(editAmount.value);
  const description = (editDescription.value || '').trim().slice(0, DESC_MAX);
  const category = editCategory.value;
  const spent_on = editDate.value;

  if (!CATEGORIES.includes(category) || amount <= 0 || !spent_on || !description) {
    setStatus('Check all fields.');
    return;
  }

  const { error } = await supabase
    .from('entries')
    .update({
      amount,
      description,
      category,
      spent_on,
    })
    .eq('id', id);

  if (error) {
    setStatus(error.message);
    return;
  }
  closeEdit();
  await refreshAll();
});

async function deleteEntry(id) {
  if (!supabase) return;
  if (!window.confirm('Delete this entry?')) return;
  const { error } = await supabase.from('entries').delete().eq('id', id);
  if (error) {
    setStatus(error.message);
    return;
  }
  await refreshAll();
}

addForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!supabase || isPastMonth()) return;

  const amount = num(addAmount.value);
  const description = (addDescription.value || '').trim().slice(0, DESC_MAX);
  const category = addCategory.value;
  const spent_on = addDate.value;

  if (!CATEGORIES.includes(category) || amount <= 0 || !spent_on || !description) {
    setStatus('Check all fields.');
    return;
  }

  const { error } = await supabase.from('entries').insert({
    amount,
    description,
    category,
    spent_on,
  });

  if (error) {
    setStatus(error.message);
    return;
  }

  addDescription.value = '';
  addAmount.value = '';
  addDate.value = todayDateStr();
  await refreshAll();
});

saveLimitsBtn.addEventListener('click', async () => {
  if (!supabase) return;
  const inputs = limitsGrid.querySelectorAll('input[data-category]');
  const updates = [];
  for (const input of inputs) {
    const category = input.dataset.category;
    const limit_amount = Math.max(0, num(input.value));
    if (!CATEGORIES.includes(category)) continue;
    updates.push(
      supabase.from('category_limits').update({ limit_amount }).eq('category', category)
    );
  }
  const results = await Promise.all(updates);
  const err = results.find((r) => r.error)?.error;
  if (err) {
    setStatus(err.message);
    return;
  }
  await loadLimits();
  renderSummary();
});

monthInput.addEventListener('change', async () => {
  selectedMonth = monthInput.value || currentMonthStr();
  updateReadOnlyUi();
  await refreshAll();
});

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    refreshAll();
  }, POLL_MS);
}

function init() {
  monthInput.value = selectedMonth;
  addDate.value = todayDateStr();
  updateReadOnlyUi();

  if (!supabase) {
    saveLimitsBtn.disabled = true;
    return;
  }

  refreshAll().then(() => startPolling());
}

init();

window.addEventListener('pagehide', () => {
  if (pollTimer) clearInterval(pollTimer);
});

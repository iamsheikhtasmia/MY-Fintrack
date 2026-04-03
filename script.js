/* ══════════════════════════════════════════
   FinTrack — script.js
   All logic: state, storage, rendering, AI
   ══════════════════════════════════════════ */

// ── CONSTANTS ─────────────────────────────

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTH_FULL = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const CAT_LABEL = {
  food:      'Food & Drinks',
  transport: 'Transport',
  rent:      'Rent / House',
  education: 'Education',
  health:    'Health',
  shopping:  'Shopping',
  other:     'Other',
};

const CAT_COLOR = {
  food:      '#f5a623',
  transport: '#5b9cf6',
  rent:      '#b48aff',
  education: '#34d1d1',
  health:    '#ff6b6b',
  shopping:  '#f472b6',
  other:     '#8f8e87',
};

// ── STATE ─────────────────────────────────

let state = { expenses: [], income: [], goals: [] };
let selectedMonthIdx = null;
let chartInstance = null;

// ── STORAGE ───────────────────────────────

function loadState() {
  try {
    const raw = localStorage.getItem('fintrack_v1');
    if (raw) state = JSON.parse(raw);
  } catch (e) { console.warn('Load state error', e); }
}

function saveState() {
  try {
    localStorage.setItem('fintrack_v1', JSON.stringify(state));
  } catch (e) { console.warn('Save state error', e); }
}

// ── HELPERS ───────────────────────────────

function today() { return new Date().toISOString().split('T')[0]; }

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function fmt(n) {
  return '৳' + Math.round(n).toLocaleString('en-IN');
}

function getMonthExpenses(ym) {
  return state.expenses.filter(e => e.date.startsWith(ym));
}

function getMonthIncome(ym) {
  return state.income.filter(i => (i.date ? i.date.startsWith(ym) : i.month === ym));
}

function sumArr(arr, key = 'amount') {
  return arr.reduce((s, x) => s + x[key], 0);
}

function catsByAmount(exps) {
  const cats = {};
  exps.forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + e.amount; });
  return Object.entries(cats).sort((a, b) => b[1] - a[1]);
}

// ── NAV ───────────────────────────────────

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  expenses:  'Expenses',
  income:    'Income',
  yearly:    'Yearly Overview',
  goals:     'Goals & Wishlist',
  ai:        'AI Advisor',
};

function initNav() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      item.classList.add('active');
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.getElementById('page-' + page).classList.add('active');
      document.getElementById('page-title').textContent = PAGE_TITLES[page];
      renderPage(page);
    });
  });
}

function renderPage(page) {
  if (page === 'dashboard') renderDashboard();
  if (page === 'expenses')  renderExpenses();
  if (page === 'income')    renderIncome();
  if (page === 'yearly')    renderYearly();
  if (page === 'goals')     renderGoals();
  if (page === 'ai')        renderAIPage();
}

// ── DASHBOARD ─────────────────────────────

function renderDashboard() {
  const ym = thisMonth();
  const exps = getMonthExpenses(ym);
  const incs = getMonthIncome(ym);
  const totalExp = sumArr(exps);
  const totalInc = sumArr(incs);
  const saved = totalInc - totalExp;
  const rate  = totalInc > 0 ? Math.round(saved / totalInc * 100) : 0;

  // Metrics
  document.getElementById('dash-metrics').innerHTML = `
    <div class="metric-card">
      <div class="metric-label">Total income</div>
      <div class="metric-value green">${fmt(totalInc)}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total expenses</div>
      <div class="metric-value red">${fmt(totalExp)}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Cash remaining</div>
      <div class="metric-value blue">${fmt(saved)}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Savings rate</div>
      <div class="metric-value ${saved >= 0 ? 'green' : 'red'}">${rate}%</div>
    </div>`;

  // Category breakdown
  const cats = catsByAmount(exps);
  const cbEl = document.getElementById('cat-breakdown');
  if (!cats.length) {
    cbEl.innerHTML = '<div class="empty-state">No expenses this month yet</div>';
  } else {
    cbEl.innerHTML = cats.map(([c, v]) => `
      <div class="cat-row">
        <span class="badge badge-${c}">${CAT_LABEL[c]}</span>
        <div class="cat-bar-wrap">
          <div class="cat-bar-fill" style="width:${Math.round(v/totalExp*100)}%;background:${CAT_COLOR[c]}"></div>
        </div>
        <span class="cat-row-amt">${fmt(v)}</span>
      </div>`).join('');
  }

  // Recent transactions
  const recent = [...exps].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const rlEl = document.getElementById('recent-list');
  if (!recent.length) {
    rlEl.innerHTML = '<div class="empty-state">No recent transactions</div>';
  } else {
    rlEl.innerHTML = recent.map(e => `
      <div class="recent-item">
        <div class="recent-left">
          <div class="recent-name">${e.desc}</div>
          <div class="recent-meta">${e.date} &middot; <span class="badge badge-${e.cat}" style="padding:1px 7px;font-size:10px">${CAT_LABEL[e.cat]}</span></div>
        </div>
        <div class="recent-right">
          <div class="recent-amt">${fmt(e.amount)}</div>
        </div>
      </div>`).join('');
  }
}

function quickAddExpense() {
  const desc = document.getElementById('q-desc').value.trim();
  const amt  = parseFloat(document.getElementById('q-amt').value);
  const cat  = document.getElementById('q-cat').value;
  const date = document.getElementById('q-date').value;
  if (!desc || !amt || !date) return alert('Please fill all fields');
  state.expenses.push({ id: Date.now(), desc, cat, amount: amt, date });
  saveState();
  document.getElementById('q-desc').value = '';
  document.getElementById('q-amt').value  = '';
  renderDashboard();
}

// ── EXPENSES ──────────────────────────────

function addExpense() {
  const desc = document.getElementById('e-desc').value.trim();
  const amt  = parseFloat(document.getElementById('e-amt').value);
  const cat  = document.getElementById('e-cat').value;
  const date = document.getElementById('e-date').value;
  if (!desc || !amt || !date) return alert('Please fill all fields');
  state.expenses.push({ id: Date.now(), desc, cat, amount: amt, date });
  saveState();
  document.getElementById('e-desc').value = '';
  document.getElementById('e-amt').value  = '';
  renderExpenses();
}

function deleteExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  saveState();
  renderExpenses();
  renderDashboard();
}

function renderExpenses() {
  const ym   = thisMonth();
  const exps = getMonthExpenses(ym).sort((a, b) => b.date.localeCompare(a.date));
  const el   = document.getElementById('expense-list');

  if (!exps.length) {
    el.innerHTML = '<div class="empty-state">No expenses this month yet</div>';
    return;
  }

  const byDate = {};
  exps.forEach(e => { (byDate[e.date] = byDate[e.date] || []).push(e); });

  el.innerHTML = Object.entries(byDate)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => {
      const dayTotal = sumArr(items);
      const label    = new Date(date + 'T00:00:00').toLocaleDateString('en-BD', { weekday: 'short', day: 'numeric', month: 'short' });
      return `
        <div class="day-group">
          <div class="day-header">
            <span>${label}</span>
            <span class="day-header-total">${fmt(dayTotal)}</span>
          </div>
          ${items.map(e => `
            <div class="tx-row">
              <span class="tx-desc">${e.desc}</span>
              <span class="tx-cat"><span class="badge badge-${e.cat}">${CAT_LABEL[e.cat]}</span></span>
              <span class="tx-amt">${fmt(e.amount)}</span>
              <span class="tx-del"><button class="btn btn-sm btn-danger" onclick="deleteExpense(${e.id})">✕</button></span>
            </div>`).join('')}
        </div>`;
    }).join('');
}

// ── INCOME ────────────────────────────────

function addIncome() {
  const src  = document.getElementById('i-src').value.trim();
  const amt  = parseFloat(document.getElementById('i-amt').value);
  const date = document.getElementById('i-date').value;
  if (!src || !amt || !date) return alert('Please fill all fields');
  state.income.push({ id: Date.now(), src, amount: amt, date });
  saveState();
  document.getElementById('i-src').value  = '';
  document.getElementById('i-amt').value  = '';
  renderIncome();
}

function deleteIncome(id) {
  state.income = state.income.filter(i => i.id !== id);
  saveState();
  renderIncome();
}

function renderIncome() {
  const ym   = thisMonth();
  const incs = getMonthIncome(ym).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const el   = document.getElementById('income-list');
  const total = sumArr(incs);

  if (!incs.length) {
    el.innerHTML = '<div class="empty-state">No income recorded this month</div>';
    return;
  }

  // Group by date
  const byDate = {};
  incs.forEach(i => { (byDate[i.date] = byDate[i.date] || []).push(i); });

  el.innerHTML = Object.entries(byDate)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => {
      const dayTotal = sumArr(items);
      const label = new Date(date + 'T00:00:00').toLocaleDateString('en-BD', { weekday: 'short', day: 'numeric', month: 'short' });
      return `
        <div class="day-group">
          <div class="day-header">
            <span>${label}</span>
            <span style="font-family:var(--mono);font-size:12px;color:var(--green);font-weight:500">${fmt(dayTotal)}</span>
          </div>
          ${items.map(i => `
            <div class="income-row">
              <span class="income-src">${i.src}</span>
              <div style="display:flex;align-items:center;gap:12px">
                <span class="income-amt">${fmt(i.amount)}</span>
                <button class="btn btn-sm btn-danger" onclick="deleteIncome(${i.id})">✕</button>
              </div>
            </div>`).join('')}
        </div>`;
    }).join('') + `
    <div class="income-total-row">
      <span>Total this month</span>
      <span class="income-total-amt">${fmt(total)}</span>
    </div>`;
}

// ── YEARLY ────────────────────────────────

function renderYearly() {
  const year = new Date().getFullYear();
  document.getElementById('yearly-year').textContent = year;

  const grid = document.getElementById('yearly-grid');
  grid.innerHTML = MONTHS.map((m, i) => {
    const ym  = `${year}-${String(i + 1).padStart(2, '0')}`;
    const exp = sumArr(getMonthExpenses(ym));
    const inc = sumArr(getMonthIncome(ym));
    const sel = selectedMonthIdx === i;
    return `
      <div class="month-cell ${sel ? 'selected' : ''}" onclick="selectMonth(${i})">
        <div class="mc-name">${m}</div>
        <div class="mc-exp">${exp > 0 ? fmt(exp) : '—'}</div>
        ${inc > 0 ? `<div class="mc-inc">+${fmt(inc)}</div>` : ''}
      </div>`;
  }).join('');
}

function selectMonth(idx) {
  selectedMonthIdx = idx;
  renderYearly();

  const year  = new Date().getFullYear();
  const ym    = `${year}-${String(idx + 1).padStart(2, '0')}`;
  const exps  = getMonthExpenses(ym);
  const incs  = getMonthIncome(ym);
  const totalExp = sumArr(exps);
  const totalInc = sumArr(incs);
  const saved    = totalInc - totalExp;
  const cats     = catsByAmount(exps);

  const panel = document.getElementById('month-detail-panel');
  panel.style.display = 'block';
  document.getElementById('month-detail-title').textContent = `${MONTH_FULL[idx]} ${year}`;

  document.getElementById('month-detail-content').innerHTML = `
    <div class="month-metrics">
      <div class="metric-card">
        <div class="metric-label">Income</div>
        <div class="metric-value green">${fmt(totalInc)}</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Expenses</div>
        <div class="metric-value red">${fmt(totalExp)}</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Saved</div>
        <div class="metric-value ${saved >= 0 ? 'blue' : 'red'}">${fmt(saved)}</div>
      </div>
    </div>
    ${cats.length ? cats.map(([c, v]) => `
      <div class="month-cat-row">
        <span class="badge badge-${c}">${CAT_LABEL[c]}</span>
        <div class="cat-bar-wrap">
          <div class="cat-bar-fill" style="width:${totalExp > 0 ? Math.round(v/totalExp*100) : 0}%;background:${CAT_COLOR[c]}"></div>
        </div>
        <span class="cat-row-amt">${fmt(v)}</span>
      </div>`).join('') : '<div class="empty-state">No expense data for this month</div>'}`;
}

// ── GOALS ─────────────────────────────────

function addGoal() {
  const name   = document.getElementById('g-name').value.trim();
  const target = parseFloat(document.getElementById('g-target').value);
  const date   = document.getElementById('g-date').value;
  if (!name || !target) return alert('Please enter goal name and target amount');
  state.goals.push({ id: Date.now(), name, target, saved: 0, date });
  saveState();
  document.getElementById('g-name').value   = '';
  document.getElementById('g-target').value = '';
  document.getElementById('g-date').value   = '';
  renderGoals();
}

function addToGoal(id) {
  const raw = prompt('How much have you saved for this goal? (৳)');
  const amt = parseFloat(raw);
  if (!amt || amt <= 0) return;
  const g = state.goals.find(g => g.id === id);
  if (g) { g.saved = Math.min(g.saved + amt, g.target); saveState(); renderGoals(); }
}

function deleteGoal(id) {
  if (!confirm('Remove this goal?')) return;
  state.goals = state.goals.filter(g => g.id !== id);
  saveState();
  renderGoals();
}

function renderGoals() {
  const el = document.getElementById('goals-list');
  if (!state.goals.length) {
    el.innerHTML = '<div class="empty-state" style="padding:40px">No goals yet — add your wishlist items above!</div>';
    return;
  }

  el.innerHTML = state.goals.map(g => {
    const pct       = Math.round(g.saved / g.target * 100);
    const remaining = g.target - g.saved;
    let perDay = '', perWeek = '';
    if (g.date) {
      const daysLeft  = Math.max(1, Math.ceil((new Date(g.date) - new Date()) / 86400000));
      const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
      perDay  = `${fmt(Math.ceil(remaining / daysLeft))}/day`;
      perWeek = `${fmt(Math.ceil(remaining / weeksLeft))}/week`;
    }

    return `
      <div class="goal-card">
        <div class="goal-top">
          <div>
            <div class="goal-name">${g.name}</div>
            ${g.date ? `<div style="font-size:12px;color:var(--text2);margin-top:2px">Target: ${g.date}</div>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <span class="goal-pct">${pct}%</span>
            <div class="goal-actions">
              <button class="btn btn-sm btn-primary" onclick="addToGoal(${g.id})">+ Save</button>
              <button class="btn btn-sm btn-danger" onclick="deleteGoal(${g.id})">✕</button>
            </div>
          </div>
        </div>
        <div class="goal-bar-bg">
          <div class="goal-bar-fill" style="width:${pct}%"></div>
        </div>
        <div class="goal-meta">
          <span>Saved: ${fmt(g.saved)} / ${fmt(g.target)}</span>
          ${perDay ? `<span>${perDay} &middot; ${perWeek} needed</span>` : ''}
        </div>
      </div>`;
  }).join('');
}

// ── AI ADVISOR ────────────────────────────

function renderAIPage() {
  const ym   = thisMonth();
  const exps = getMonthExpenses(ym);
  const cats = catsByAmount(exps);

  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

  if (cats.length) {
    const labels = cats.map(([c]) => CAT_LABEL[c]);
    const data   = cats.map(([, v]) => v);
    const colors = cats.map(([c]) => CAT_COLOR[c]);

    chartInstance = new Chart(document.getElementById('catChart'), {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#141618', hoverOffset: 6 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#9a9994', font: { size: 12, family: "'DM Sans', sans-serif" }, padding: 16 }
          },
          tooltip: {
            callbacks: {
              label: ctx => ` ${fmt(ctx.parsed)}`
            }
          }
        }
      }
    });
  } else {
    document.getElementById('catChart').closest('div').innerHTML =
      '<div class="empty-state">No expense data to chart this month</div>';
  }
}

async function callAI(prompt) {
  const el = document.getElementById('ai-text');
  el.className = 'ai-body ai-loading';
  el.textContent = 'Analyzing...';

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await res.json();
    el.className = 'ai-body';
    el.textContent = data.content[0].text;
  } catch (e) {
    el.className = 'ai-body';
    el.textContent = 'Could not connect to AI. Please try again.';
  }
}

function getAIInsights() {
  const ym = thisMonth();
  const exps = getMonthExpenses(ym);
  const incs = getMonthIncome(ym);
  const totalExp = sumArr(exps);
  const totalInc = sumArr(incs);
  const cats = {};
  exps.forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + e.amount; });

  callAI(`You are a personal finance advisor. My financial data this month:
- Total income: ৳${totalInc}
- Total expenses: ৳${totalExp}
- Savings: ৳${totalInc - totalExp}
- Spending by category: ${JSON.stringify(cats)}
- Financial goals: ${JSON.stringify(state.goals)}

Give me 3–4 specific, actionable insights about my spending. Be direct and practical. Mention which category I overspend in. Suggest how I can save more next month. Under 150 words.`);
}

function getAISavingsTips() {
  const ym = thisMonth();
  const cats = {};
  getMonthExpenses(ym).forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + e.amount; });

  callAI(`My monthly spending breakdown: ${JSON.stringify(cats)}.
Give me 4 practical, specific tips to reduce expenses and increase savings next month. Focus on my biggest spending categories. Under 150 words.`);
}

function getAIGoalAdvice() {
  const ym = thisMonth();
  const totalInc = sumArr(getMonthIncome(ym));
  const totalExp = sumArr(getMonthExpenses(ym));

  callAI(`My financial goals: ${JSON.stringify(state.goals)}.
My monthly income: ৳${totalInc}, monthly expenses: ৳${totalExp}.
For each goal, tell me if I'm on track and what I need to do differently. Be specific with numbers. Under 150 words.`);
}

// ── EXPORT / PDF ──────────────────────────

function downloadWeeklyPDF() {
  const ym    = thisMonth();
  const exps  = getMonthExpenses(ym);
  const limit = new Date(); limit.setDate(limit.getDate() - 7);
  const week  = exps.filter(e => new Date(e.date) >= limit).sort((a, b) => a.date.localeCompare(b.date));
  const total = sumArr(week);

  const lines = [
    'WEEKLY EXPENSE REPORT',
    `Generated: ${new Date().toLocaleDateString()}`,
    `Period: Last 7 days`,
    '',
    'DATE           DESCRIPTION                    CATEGORY         AMOUNT',
    '-'.repeat(75),
    ...week.map(e => `${e.date}   ${e.desc.padEnd(30).slice(0,30)}   ${CAT_LABEL[e.cat].padEnd(15).slice(0,15)}   ৳${e.amount}`),
    '-'.repeat(75),
    `                                                       TOTAL   ৳${total}`,
  ];

  downloadTxt(lines.join('\n'), `weekly-expenses-${today()}.txt`);
}

function downloadMonthlyPDF() {
  if (selectedMonthIdx === null) return;
  const year  = new Date().getFullYear();
  const ym    = `${year}-${String(selectedMonthIdx + 1).padStart(2, '0')}`;
  const exps  = getMonthExpenses(ym).sort((a, b) => a.date.localeCompare(b.date));
  const incs  = getMonthIncome(ym);
  const totalExp = sumArr(exps);
  const totalInc = sumArr(incs);
  const cats  = catsByAmount(exps);

  const lines = [
    `MONTHLY FINANCIAL REPORT — ${MONTH_FULL[selectedMonthIdx]} ${year}`,
    `Generated: ${new Date().toLocaleDateString()}`,
    '',
    'SUMMARY',
    '─'.repeat(40),
    `Total Income:    ৳${totalInc}`,
    `Total Expenses:  ৳${totalExp}`,
    `Net Savings:     ৳${totalInc - totalExp}`,
    '',
    'SPENDING BY CATEGORY',
    '─'.repeat(40),
    ...cats.map(([c, v]) => `${CAT_LABEL[c].padEnd(20)}   ৳${v}`),
    '',
    'EXPENSE DETAILS',
    '─'.repeat(75),
    'DATE           DESCRIPTION                    CATEGORY         AMOUNT',
    '─'.repeat(75),
    ...exps.map(e => `${e.date}   ${e.desc.padEnd(30).slice(0,30)}   ${CAT_LABEL[e.cat].padEnd(15).slice(0,15)}   ৳${e.amount}`),
    '─'.repeat(75),
    `TOTAL EXPENSES: ৳${totalExp}`,
  ];

  downloadTxt(lines.join('\n'), `report-${MONTHS[selectedMonthIdx]}-${year}.txt`);
}

function downloadTxt(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function clearWeeklyData() {
  if (!confirm('Remove this week\'s expense entries? Monthly totals will still be counted.')) return;
  const limit = new Date(); limit.setDate(limit.getDate() - 7);
  const cutoff = limit.toISOString().split('T')[0];
  state.expenses = state.expenses.filter(e => e.date < cutoff);
  saveState();
  renderExpenses();
}

// ── INIT ──────────────────────────────────

function init() {
  loadState();

  // Set today's date on date inputs
  const t = today();
  ['q-date', 'e-date', 'i-date'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = t;
  });

  // Sidebar month label
  const d = new Date();
  document.getElementById('sidebar-month').textContent =
    d.toLocaleDateString('en-BD', { month: 'long', year: 'numeric' });

  // Page subtitle
  document.getElementById('page-sub').textContent =
    d.toLocaleDateString('en-BD', { month: 'long', year: 'numeric' });

  initNav();
  renderDashboard();
}

document.addEventListener('DOMContentLoaded', init);
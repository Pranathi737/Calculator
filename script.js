const expressionEl = document.querySelector('#expression');
const resultEl = document.querySelector('#result');
const errorEl = document.querySelector('#error-message');
const historyList = document.querySelector('#history-list');
const historyCount = document.querySelector('#history-count');
const scientificPanel = document.querySelector('#scientific-panel');
const memoryIndicator = document.querySelector('#memory-indicator');
const toastEl = document.querySelector('#toast');

let expression = '';
let lastResult = 0;
let justCalculated = false;
let angleMode = localStorage.getItem('nova-angle') || 'DEG';
let memory = Number(localStorage.getItem('nova-memory') || 0);
let history = JSON.parse(localStorage.getItem('nova-history') || '[]');
let ignoreNextKeyboardClick = false;

const operators = ['+', '−', '×', '÷', '^'];
const prettyNumber = value => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(10)));

function updateDisplay() {
  expressionEl.textContent = expression || '0';
  resultEl.textContent = expression ? previewResult() : '0';
  memoryIndicator.classList.toggle('hidden', !memory);
  historyCount.textContent = `${history.length} calculation${history.length === 1 ? '' : 's'}`;
}

function previewResult() {
  if (!expression || /[+−×÷^.(]$/.test(expression)) return '0';
  try { return prettyNumber(parseExpression(expression)); } catch { return '0'; }
}

function showError(message) {
  errorEl.textContent = message;
  resultEl.textContent = 'Error';
}
function clearError() { errorEl.textContent = ''; }
function appendValue(value) {
  clearError();
  if (justCalculated && !operators.includes(value) && value !== '%' && value !== '!') expression = '';
  if (justCalculated && operators.includes(value)) expression = prettyNumber(lastResult);
  justCalculated = false;
  expression += value;
  updateDisplay();
}
function handleNumber(value) { appendValue(value); }
function handleOperator(value) {
  clearError();
  if (!expression && value !== '−') expression = prettyNumber(lastResult);
  if (!expression && value === '−') expression = '−';
  const last = expression.slice(-1);
  if (operators.includes(last)) expression = expression.slice(0, -1) + value;
  else expression += value;
  justCalculated = false;
  updateDisplay();
}
function deleteLast() { clearError(); expression = expression.slice(0, -1); justCalculated = false; updateDisplay(); }
function clearCalculator() { expression = ''; lastResult = 0; justCalculated = false; clearError(); updateDisplay(); }
function calculateResult() {
  if (!expression) return;
  try {
    const value = parseExpression(expression);
    if (!Number.isFinite(value)) throw new Error('Result is not finite');
    const displayExpression = expression;
    lastResult = value;
    expression = prettyNumber(value);
    justCalculated = true;
    clearError();
    addToHistory(displayExpression, value);
    updateDisplay();
  } catch (error) { showError(error.message || 'Invalid expression'); }
}

function tokenize(input) {
  return input.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('√', 'sqrt').replaceAll('π', 'pi').match(/(?:\d*\.\d+|\d+\.?\d*|[A-Za-z]+|[()+\-*/^%!])/g) || [];
}
function parseExpression(input) {
  const tokens = tokenize(input); let position = 0;
  const peek = () => tokens[position];
  const consume = token => { if (token && peek() !== token) throw new Error('Invalid expression'); return tokens[position++]; };
  function primary() {
    const token = peek();
    if (token === '(') { consume('('); const value = additive(); consume(')'); return { value, percent: false }; }
    if (token === '-') { consume('-'); return { value: -postfix().value, percent: false }; }
    if (token === '+') { consume('+'); return postfix(); }
    if (!token) throw new Error('Incomplete expression');
    if (/^\d/.test(token) || token === '.') { position++; return { value: Number(token), percent: false }; }
    if (token === 'pi' || token === 'e') { position++; return { value: token === 'pi' ? Math.PI : Math.E, percent: false }; }
    if (/^[A-Za-z]+$/.test(token)) {
      position++; const functionName = token; consume('('); const argument = additive(); consume(')'); return { value: applyFunction(functionName, argument), percent: false };
    }
    throw new Error('Invalid expression');
  }
  function postfix() {
    let result = primary();
    while (peek() === '!' || peek() === '%') {
      const suffix = tokens[position++];
      if (suffix === '!') result = { value: factorial(result.value), percent: false };
      else result = { value: result.value, percent: true };
    }
    return result;
  }
  function power() {
    const left = postfix();
    if (peek() === '^') { consume('^'); return { value: Math.pow(left.value, power().value), percent: false }; }
    return left;
  }
  function multiplicative() {
    let left = power();
    while (peek() === '*' || peek() === '/') { const operator = tokens[position++]; const right = power(); const rightValue = right.percent ? right.value / 100 : right.value; if (operator === '/' && rightValue === 0) throw new Error('Cannot divide by zero'); left = { value: operator === '*' ? left.value * rightValue : left.value / rightValue, percent: false }; }
    return left;
  }
  function additive() {
    let left = multiplicative();
    while (peek() === '+' || peek() === '-') { const operator = tokens[position++]; const right = multiplicative(); const rightValue = right.percent ? left.value * right.value / 100 : right.value; left = { value: operator === '+' ? left.value + rightValue : left.value - rightValue, percent: false }; }
    return left.value;
  }
  const value = additive();
  if (position < tokens.length) throw new Error('Check your parentheses');
  return value;
}
function applyFunction(name, argument) {
  let value = argument; if (name === 'sqrt') value = Math.sqrt(argument); if (name === 'log') value = Math.log10(argument); if (name === 'ln') value = Math.log(argument);
  if (name === 'sin') value = Math.sin(angleMode === 'DEG' ? argument * Math.PI / 180 : argument); if (name === 'cos') value = Math.cos(angleMode === 'DEG' ? argument * Math.PI / 180 : argument); if (name === 'tan') value = Math.tan(angleMode === 'DEG' ? argument * Math.PI / 180 : argument);
  if (name === 'asin') value = Math.asin(argument) * (angleMode === 'DEG' ? 180 / Math.PI : 1); if (name === 'acos') value = Math.acos(argument) * (angleMode === 'DEG' ? 180 / Math.PI : 1); if (name === 'atan') value = Math.atan(argument) * (angleMode === 'DEG' ? 180 / Math.PI : 1);
  if (!Number.isFinite(value)) throw new Error(name === 'sqrt' ? 'Cannot use a negative square root' : 'Invalid scientific calculation'); return value;
}
function factorial(value) { if (!Number.isInteger(value) || value < 0 || value > 170) throw new Error('Factorial needs a whole number'); let answer = 1; for (let index = 2; index <= value; index++) answer *= index; return answer; }

function addToHistory(expressionValue, value) { history.unshift({ expression: expressionValue, result: prettyNumber(value), id: Date.now() }); history = history.slice(0, 30); localStorage.setItem('nova-history', JSON.stringify(history)); renderHistory(); }
function renderHistory() { historyList.innerHTML = history.length ? history.map(item => `<article class="history-item" data-expression="${item.expression.replaceAll('"', '&quot;')}"><button class="history-delete" data-history-id="${item.id}" aria-label="Delete history item" type="button">×</button><div class="history-expression">${item.expression}</div><div class="history-result">= ${item.result}</div></article>`).join('') : '<div class="empty-history"><span>◌</span><p>No calculations yet</p><small>Your solved expressions will appear here.</small></div>'; historyCount.textContent = `${history.length} calculation${history.length === 1 ? '' : 's'}`; }
function clearHistory() { history = []; localStorage.removeItem('nova-history'); renderHistory(); showToast('History cleared'); }
function getCurrentValue() { try { return expression ? parseExpression(expression) : lastResult; } catch { return lastResult; } }
function saveMemory() { localStorage.setItem('nova-memory', String(memory)); updateDisplay(); }
function memoryAdd() { memory += getCurrentValue(); saveMemory(); showToast('Added to memory'); }
function memorySubtract() { memory -= getCurrentValue(); saveMemory(); showToast('Subtracted from memory'); }
function memoryRecall() { appendValue(prettyNumber(memory)); }
function memoryClear() { memory = 0; saveMemory(); showToast('Memory cleared'); }
function showToast(message) { toastEl.textContent = message; toastEl.classList.add('show'); clearTimeout(showToast.timeout); showToast.timeout = setTimeout(() => toastEl.classList.remove('show'), 1800); }
async function copyResult() { try { await navigator.clipboard.writeText(resultEl.textContent); showToast('✓ Result copied!'); } catch { showToast('Clipboard unavailable'); } }

function toggleScientificMode() { const open = scientificPanel.classList.toggle('open'); scientificPanel.setAttribute('aria-hidden', String(!open)); document.querySelector('#mode-toggle').setAttribute('aria-pressed', String(open)); document.querySelector('#mode-toggle span').textContent = open ? 'Scientific' : 'Basic'; document.querySelector('#mode-toggle b').textContent = open ? 'Basic' : 'Scientific'; document.querySelector('#display-mode').textContent = open ? 'SCIENTIFIC MODE' : 'BASIC MODE'; }
function toggleTheme() { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('nova-theme', dark ? 'dark' : 'light'); document.querySelector('#theme-toggle').textContent = dark ? '☾' : '☀'; }

document.querySelectorAll('[data-value]').forEach(button => button.addEventListener('click', () => operators.includes(button.dataset.value) ? handleOperator(button.dataset.value) : handleNumber(button.dataset.value)));
document.querySelector('[data-action="equals"]').addEventListener('click', calculateResult); document.querySelector('[data-action="clear"]').addEventListener('click', clearCalculator); document.querySelector('[data-action="delete"]').addEventListener('click', deleteLast); document.querySelector('#copy-result').addEventListener('click', copyResult); document.querySelector('#clear-history').addEventListener('click', clearHistory); document.querySelector('#mode-toggle').addEventListener('click', toggleScientificMode); document.querySelector('#theme-toggle').addEventListener('click', toggleTheme);
document.querySelector('#angle-toggle').addEventListener('click', event => { angleMode = angleMode === 'DEG' ? 'RAD' : 'DEG'; event.currentTarget.classList.toggle('rad', angleMode === 'RAD'); localStorage.setItem('nova-angle', angleMode); });
document.querySelectorAll('[data-action^="memory"]').forEach(button => button.addEventListener('click', () => ({ 'memory-clear': memoryClear, 'memory-recall': memoryRecall, 'memory-add': memoryAdd, 'memory-subtract': memorySubtract }[button.dataset.action])()));
historyList.addEventListener('click', event => { const deleteButton = event.target.closest('[data-history-id]'); if (deleteButton) { history = history.filter(item => String(item.id) !== deleteButton.dataset.historyId); localStorage.setItem('nova-history', JSON.stringify(history)); renderHistory(); return; } const item = event.target.closest('.history-item'); if (item) { expression = item.dataset.expression; justCalculated = false; updateDisplay(); } });
document.addEventListener('keydown', event => { if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); if (/^[0-9.]$/.test(event.key)) handleNumber(event.key); else if (event.key === '+') handleOperator('+'); else if (event.key === '-') handleOperator('−'); else if (event.key === '*') handleOperator('×'); else if (event.key === '/') { event.preventDefault(); handleOperator('÷'); } else if (event.key === '%') handleNumber('%'); else if (event.key === '(' || event.key === ')') handleNumber(event.key); else if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); event.stopImmediatePropagation(); ignoreNextKeyboardClick = true; calculateResult(); setTimeout(() => { ignoreNextKeyboardClick = false; }, 250); } else if (event.key === 'Backspace') { event.preventDefault(); deleteLast(); } else if (event.key === 'Escape') { event.preventDefault(); clearCalculator(); } }, true);
document.addEventListener('click', event => { const button = event.target.closest('button'); if (button) button.blur(); if (ignoreNextKeyboardClick && button) { event.preventDefault(); event.stopImmediatePropagation(); ignoreNextKeyboardClick = false; } }, true);

const savedTheme = localStorage.getItem('nova-theme') || 'light'; document.documentElement.dataset.theme = savedTheme; document.querySelector('#theme-toggle').textContent = savedTheme === 'dark' ? '☾' : '☀'; if (angleMode === 'RAD') document.querySelector('#angle-toggle').classList.add('rad'); renderHistory(); updateDisplay();

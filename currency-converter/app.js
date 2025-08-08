const API_BASE = 'https://api.frankfurter.app';

const fromAmountInput = document.getElementById('from-amount');
const fromCurrencySelect = document.getElementById('from-currency');
const toCurrencySelect = document.getElementById('to-currency');
const resultAmountEl = document.getElementById('result-amount');
const rateInfoEl = document.getElementById('rate-info');
const errorEl = document.getElementById('error');
const swapBtn = document.getElementById('swap');

let availableCurrencies = {};
let lastRequestController = null;

function formatNumber(value, currencyCode) {
  // Use Intl.NumberFormat for better readability; fallback to plain number if it throws
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 4,
    }).format(value);
  } catch {
    return value.toFixed(4);
  }
}

function setError(message) {
  errorEl.textContent = message || '';
}

function setRateInfo(text) {
  rateInfoEl.textContent = text || '';
}

function setResult(text) {
  resultAmountEl.textContent = text;
}

async function fetchCurrencies() {
  const response = await fetch(`${API_BASE}/currencies`);
  if (!response.ok) throw new Error('Failed to load currencies');
  return response.json();
}

function populateCurrencySelects(currencies) {
  const entries = Object.entries(currencies).sort(([a], [b]) => a.localeCompare(b));

  for (const select of [fromCurrencySelect, toCurrencySelect]) {
    select.innerHTML = '';
    for (const [code, name] of entries) {
      const option = document.createElement('option');
      option.value = code;
      option.textContent = `${code} — ${name}`;
      select.appendChild(option);
    }
  }

  // Sensible defaults
  if (currencies['USD']) fromCurrencySelect.value = 'USD';
  if (currencies['EUR']) toCurrencySelect.value = 'EUR';
}

function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

async function convert() {
  setError('');

  const amount = parseFloat(fromAmountInput.value || '0');
  const from = fromCurrencySelect.value;
  const to = toCurrencySelect.value;

  if (!from || !to) return;

  if (!Number.isFinite(amount)) {
    setError('Enter a valid number');
    setResult('—');
    setRateInfo('');
    return;
  }

  if (amount < 0) {
    setError('Amount cannot be negative');
    setResult('—');
    setRateInfo('');
    return;
  }

  if (from === to) {
    setResult(formatNumber(amount, to));
    setRateInfo('Same currency');
    return;
  }

  // Abort any in-flight request to avoid race conditions
  if (lastRequestController) lastRequestController.abort();
  lastRequestController = new AbortController();

  try {
    const url = new URL(`${API_BASE}/latest`);
    url.searchParams.set('amount', amount.toString());
    url.searchParams.set('from', from);
    url.searchParams.set('to', to);

    const response = await fetch(url, { signal: lastRequestController.signal });
    if (!response.ok) throw new Error('Failed to fetch rate');

    const data = await response.json();
    const rate = data.rates?.[to];
    if (typeof rate !== 'number') throw new Error('Rate unavailable');

    setResult(formatNumber(rate, to));

    if (data.date && data.base) {
      const perUnit = rate / amount;
      setRateInfo(`1 ${from} = ${perUnit.toFixed(6)} ${to} · ${data.date}`);
    } else {
      setRateInfo('');
    }
  } catch (err) {
    if (err?.name === 'AbortError') return; // ignored; a newer request superseded it
    setError('Could not fetch live rates. Please try again.');
    setRateInfo('');
  }
}

function swapCurrencies() {
  const temp = fromCurrencySelect.value;
  fromCurrencySelect.value = toCurrencySelect.value;
  toCurrencySelect.value = temp;
  convert();
}

async function init() {
  try {
    availableCurrencies = await fetchCurrencies();
    populateCurrencySelects(availableCurrencies);

    // Pre-fill amount with 1 for convenience
    fromAmountInput.value = '1';

    // Event listeners
    const onInputDebounced = debounce(convert, 180);
    fromAmountInput.addEventListener('input', onInputDebounced);
    fromCurrencySelect.addEventListener('change', convert);
    toCurrencySelect.addEventListener('change', convert);
    swapBtn.addEventListener('click', (e) => { e.preventDefault(); swapCurrencies(); });

    // Initial conversion
    convert();
  } catch (err) {
    setError('Failed to initialize app.');
  }
}

init();
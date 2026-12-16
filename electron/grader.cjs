'use strict';

const { parse } = require('mathjs');

const ALLOWED_FUNCTIONS = new Set([
  'sqrt',
  'cbrt',
  'abs',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'log',
  'log10',
  'log2',
  'ln',
  'floor',
  'ceil',
  'round',
  'sign',
  'pow',
  'min',
  'max',
]);

const ALLOWED_CONSTANTS = new Set(['pi', 'e', 'tau', 'phi', 'LN2', 'LN10', 'LOG2E', 'LOG10E', 'SQRT1_2', 'SQRT2']);
const BLOCKED_NODE_TYPES = new Set([
  'AssignmentNode',
  'FunctionAssignmentNode',
  'BlockNode',
  'ArrayNode',
  'IndexNode',
  'ObjectNode',
  'AccessorNode',
  'RangeNode',
  'ConditionalNode',
  'ConstantNode',
]);
const SAMPLE_ROWS = [
  [1.37, 2.11, 0.43],
  [0.62, 1.53, 2.71],
  [2.29, 0.37, 1.17],
  [3.13, 1.79, 0.59],
  [0.83, 2.63, 1.91],
  [-1.27, 0.47, 2.31],
  [4.41, 0.71, 1.03],
];

const SUPERSCRIPT_DIGITS = {
  '\u2070': '0',
  '\u00B9': '1',
  '\u00B2': '2',
  '\u00B3': '3',
  '\u2074': '4',
  '\u2075': '5',
  '\u2076': '6',
  '\u2077': '7',
  '\u2078': '8',
  '\u2079': '9',
};

function normalizeText(value) {
  let s = String(value ?? '');
  // Convert superscripts such as x² or 10⁻³ before NFKC flattens them to plain digits.
  s = s
    .replace(/[\u207B\u207A]?[\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079]+/g, (run) => {
      const negative = run[0] === '\u207B';
      const digits = run
        .replace(/[\u207B\u207A]/g, '')
        .split('')
        .map((ch) => SUPERSCRIPT_DIGITS[ch] || '')
        .join('');
      return `^(${negative ? '-' : ''}${digits})`;
    })
    .normalize('NFKC')
    .trim()
    .toLowerCase();

  s = s
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00D7\u00B7\u2219\u22C5]/g, '*')
    .replace(/[\u00F7]/g, '/')
    .replace(/\u03C0/g, 'pi')
    .replace(/\u221A/g, 'sqrt')
    .replace(/\u221E/g, 'infinity')
    .replace(/\u00B0|\u00BA/g, 'deg');

  // Common LaTeX forms, converted before punctuation cleanup.
  s = s
    .replace(/\\left|\\right/g, '')
    .replace(/\\(?:,|;|!|quad|qquad)/g, ' ')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi/g, 'pi')
    .replace(/\\circ/g, 'deg');

  for (let i = 0; i < 3; i += 1) {
    s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)');
  }
  s = s
    .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\[a-z]+/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/[$`]/g, '');

  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/[.;:]+$/g, '').trim();
  return s;
}

function compact(value) {
  return normalizeText(value).replace(/\s+/g, '');
}

function answerForms(value) {
  const normalized = normalizeText(value);
  const forms = new Set([normalized]);
  const assignment = /^([a-z]|theta|alpha|beta)\s*=\s*(.+)$/i.exec(normalized);
  if (assignment) forms.add(assignment[2].trim());
  return [...forms].filter(Boolean);
}

function prepareExpression(raw) {
  let s = normalizeText(raw).replace(/\s+/g, '');
  if (!s || s.length > 140) return null;
  if (s.endsWith('%')) {
    const inner = s.slice(0, -1);
    if (!inner) return null;
    s = `((${inner})/100)`;
  }
  if (!/^[0-9a-z_+\-*/^().,]+$/.test(s)) return null;
  // Commas are allowed only as thousands separators such as 1,200.
  if (s.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return null;
    s = s.replace(/,/g, '');
  }
  return s;
}

function analyze(raw) {
  const source = prepareExpression(raw);
  if (!source) return null;
  let node;
  try {
    node = parse(source);
  } catch {
    return null;
  }
  const symbols = new Set();
  let valid = true;

  node.traverse((n, _path, parent) => {
    if (BLOCKED_NODE_TYPES.has(n.type)) {
      // ConstantNode is normal; only block the structural node types below.
      if (n.type !== 'ConstantNode') valid = false;
      return;
    }
    if (n.type === 'SymbolNode') {
      if (ALLOWED_CONSTANTS.has(n.name)) return;
      if (parent && parent.type === 'FunctionNode' && parent.fn === n) {
        if (!ALLOWED_FUNCTIONS.has(n.name)) valid = false;
        return;
      }
      if (ALLOWED_FUNCTIONS.has(n.name)) {
        valid = false;
        return;
      }
      symbols.add(n.name);
    }
    if (n.type === 'FunctionNode') {
      const fnName = n.fn?.name;
      if (!ALLOWED_FUNCTIONS.has(fnName)) valid = false;
    }
  });

  if (!valid) return null;
  try {
    return { code: node.compile(), symbols: [...symbols].sort() };
  } catch {
    return null;
  }
}

function makeScope(symbols, row) {
  const scope = {};
  symbols.forEach((name, index) => {
    scope[name] = row[index % row.length];
  });
  return scope;
}

function closeEnough(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
}

function evaluatePair(left, right, symbols) {
  const pairs = [];
  for (const row of SAMPLE_ROWS) {
    const scope = makeScope(symbols, row);
    try {
      const a = left.code.evaluate(scope);
      const b = right.code.evaluate(scope);
      if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
        pairs.push([a, b]);
      }
    } catch {
      // Skip points outside the domain, such as division by zero.
    }
  }
  return pairs;
}

function expressionsEquivalent(a, b) {
  const left = analyze(a);
  const right = analyze(b);
  if (!left || !right) return false;
  if (left.symbols.join(',') !== right.symbols.join(',')) return false;
  if (left.symbols.length > 4) return false;
  const pairs = evaluatePair(left, right, left.symbols);
  if (pairs.length < 3) return false;
  return pairs.every(([x, y]) => closeEnough(x, y));
}

function equationDiff(equation) {
  const parts = equation.split('=');
  if (parts.length !== 2) return null;
  const left = analyze(parts[0]);
  const right = analyze(parts[1]);
  if (!left || !right) return null;
  const symbols = [...new Set([...left.symbols, ...right.symbols])].sort();
  if (symbols.length > 4) return null;

  const values = [];
  for (const row of SAMPLE_ROWS) {
    const scope = makeScope(symbols, row);
    try {
      const a = left.code.evaluate(scope);
      const b = right.code.evaluate(scope);
      if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
        values.push(a - b);
      }
    } catch {
      // Skip invalid sample points.
    }
  }
  if (values.length < 3) return null;
  return { values, symbols };
}

function equationsEquivalent(a, b) {
  if (!a.includes('=') || !b.includes('=')) return false;
  if ((a.match(/=/g) || []).length !== 1 || (b.match(/=/g) || []).length !== 1) return false;
  const left = equationDiff(a);
  const right = equationDiff(b);
  if (!left || !right) return false;
  if (left.symbols.join(',') !== right.symbols.join(',')) return false;

  let ratio = null;
  let nonzero = false;
  for (let i = 0; i < Math.min(left.values.length, right.values.length); i += 1) {
    const x = left.values[i];
    const y = right.values[i];
    const xZero = Math.abs(x) <= 1e-9;
    const yZero = Math.abs(y) <= 1e-9;
    if (xZero || yZero) {
      if (xZero !== yZero) return false;
      continue;
    }
    const r = x / y;
    if (ratio === null) ratio = r;
    else if (!closeEnough(r, ratio)) return false;
    nonzero = true;
  }
  return nonzero && ratio !== null && Number.isFinite(ratio) && Math.abs(ratio) > 1e-9;
}

function mathEquivalent(user, expected) {
  const userEq = user.includes('=') || expected.includes('=');
  if (userEq) {
    if (user.includes('=') !== expected.includes('=')) return false;
    return equationsEquivalent(user, expected);
  }
  return expressionsEquivalent(user, expected);
}

function textMatches(userNorm, acceptedNorm) {
  if (!userNorm || !acceptedNorm) return false;
  if (userNorm === acceptedNorm) return true;
  if (userNorm.replace(/\s+/g, '') === acceptedNorm.replace(/\s+/g, '')) return true;
  if (acceptedNorm.length >= 2) {
    const escaped = acceptedNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (pattern.test(userNorm)) return true;
  }
  return false;
}

function checkAnswer({ answer, acceptedAnswers, answerKind = 'expression' }) {
  const userRaw = String(answer ?? '').trim();
  if (!userRaw) return false;
  if (!Array.isArray(acceptedAnswers) || acceptedAnswers.length === 0) return false;

  const userNorm = normalizeText(userRaw);
  const accepted = acceptedAnswers.map((a) => normalizeText(a)).filter(Boolean);

  if (answerKind === 'text') {
    const userCompact = userNorm.replace(/\s+/g, '');
    return accepted.some((item) => textMatches(userNorm, item) || userCompact === item.replace(/\s+/g, ''));
  }

  const exactForms = new Set(answerForms(userRaw).map((s) => s.replace(/\s+/g, '')));
  for (const item of accepted) {
    const forms = answerForms(item);
    for (const form of forms) {
      if (exactForms.has(form.replace(/\s+/g, ''))) return true;
    }
  }

  if (answerKind === 'choice') return false;

  for (const candidate of accepted) {
    for (const userForm of answerForms(userRaw)) {
      for (const expectedForm of answerForms(candidate)) {
        if (mathEquivalent(userForm, expectedForm)) return true;
      }
    }
  }
  return false;
}

module.exports = {
  normalizeText,
  compact,
  checkAnswer,
  expressionsEquivalent,
  equationsEquivalent,
};

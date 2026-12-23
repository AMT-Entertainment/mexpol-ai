module.exports = {
  rpmFormula: {
    symbol: 'n',
    expression: '1000 * vc / (pi * d)',
    unit: 'rpm',
    inputs: { vc: 'm/min', d: 'mm' },
  },
  speedFormula: {
    symbol: 'vc',
    expression: 'pi * d * n / 1000',
    unit: 'm/min',
    inputs: { d: 'mm', n: 'rpm' },
  },
  diameterFormula: {
    symbol: 'd',
    expression: '1000 * vc / (pi * n)',
    unit: 'mm',
    inputs: { vc: 'm/min', n: 'rpm' },
  },
  feedFormula: { symbol: 'vf', expression: 'f * n', unit: 'mm/min', inputs: { f: 'mm/rev', n: 'rpm' } },
  millFormula: {
    symbol: 'vf',
    expression: 'fz * z * n',
    unit: 'mm/min',
    inputs: { fz: 'mm/tooth', z: '', n: 'rpm' },
  },
  timeFormula: { symbol: 't', expression: 'L / vf', unit: 'min', inputs: { L: 'mm', vf: 'mm/min' } },
  revFormula: { symbol: 'f', expression: 'vf / n', unit: 'mm/rev', inputs: { vf: 'mm/min', n: 'rpm' } },
  toothFormula: {
    symbol: 'fz',
    expression: 'vf / (n * z)',
    unit: 'mm/tooth',
    inputs: { vf: 'mm/min', n: 'rpm', z: '' },
  },
}

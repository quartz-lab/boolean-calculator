import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate, expressionOutline, expressionTex, parseExpression } from '../src/expression.ts'
import type { Bit, Size } from '../src/expression.ts'
import { bitString, cubeKey, equivalent, groupCells, indicesOf, karnaugh, karnaughGrid, minimumCover, quine, readFunction, splitSpan, targetFor, termTex } from '../src/logic.ts'
import type { Cube, Form } from '../src/logic.ts'
import { examples, solve } from '../src/problem.ts'

const bits = (text: string) => [...text].map(bit => Number(bit) as Bit)
const vector = (rows: number[], size: Size, target: Bit = 1): Bit[] =>
  Array.from({ length: 2 ** size }, (_, i) => (rows.includes(i) ? target : 1 - target) as Bit)

function assertMinimal(values: Bit[], size: Size, form: Form) {
  const rows = indicesOf(values, targetFor(form))
  const q = quine(rows)
  const km = karnaugh(values, size, form)
  const cubes = km.groups.map(group => group.cube)
  assert.deepEqual(cubes.map(cubeKey), q.primes.map(cubeKey))
  const optimum = minimumCover(q.primes, rows, size)
  for (const option of optimum.options) assert.ok(equivalent(option.map(i => q.primes[i]), form, values))
  return { optimum, primes: q.primes }
}

// Build cubes directly from ternary patterns, then independently enumerate subsets
// of the maximal cubes. The reference does not use either minimization method.
function reference(values: Bit[], size: Size, form: Form) {
  const target = targetFor(form)
  const full = values.reduce<number>((mask, value, row) => value === target ? mask | (1 << row) : mask, 0)
  const valid = Array.from({ length: 3 ** size }, (_, pattern) => {
    const digits = pattern.toString(3).padStart(size, '0')
    const mask = values.reduce<number>((set, _, row) => [...bitString(row, size)].every((bit, i) => digits[i] === '2' || bit === digits[i])
      ? set | (1 << row) : set, 0)
    if (mask & ~full) return []
    return [{ mask, cost: digits.replaceAll('2', '').length }]
  }).flat()
  const maximal = valid.filter(cube => !valid.some(other => other.mask !== cube.mask && (other.mask & cube.mask) === cube.mask))
  let best = Infinity
  let ties = 0
  let cheapestMembers = Infinity
  let memberTies = 0
  for (let selection = 0; selection < 2 ** maximal.length; selection++) {
    let mask = 0
    let cost = 0
    let members = 0
    maximal.forEach((cube, i) => {
      if (!(selection & (1 << i))) return
      mask |= cube.mask
      cost += 100 + cube.cost
      members++
    })
    if (mask !== full) continue
    if (members < cheapestMembers) {
      cheapestMembers = members
      memberTies = 0
    }
    if (members === cheapestMembers) memberTies++
    if (cost < best) {
      best = cost
      ties = 0
    }
    if (cost === best) ties++
  }
  return { members: Math.floor(best / 100), literals: best % 100, ties, memberTies }
}

test('all six input formats agree, with the most significant bit first', () => {
  const expected = bits('01101001')
  const fixtures = {
    ones: ' 1, 2; 4 7 7 ', zeros: '0,3,5,6', number: '105',
    vector: '0 1 1 0\n1 0 0 1', table: '', expression: 'x₁⊕x₂⊕x₃',
  } as const
  for (const format of Object.keys(fixtures) as (keyof typeof fixtures)[]) {
    assert.deepEqual(readFunction(3, format, fixtures[format], expected).values, expected)
  }
  assert.deepEqual(readFunction(4, 'number', '32768', []).values, vector([0], 4))
  assert.deepEqual(readFunction(4, 'number', '1', []).values, vector([15], 4))
  assert.deepEqual(readFunction(4, 'number', '65535', []).values, bits('1111111111111111'))
  assert.throws(() => readFunction(4, 'number', '65536', []))
  assert.throws(() => readFunction(3, 'number', '0x69', []))
  assert.throws(() => readFunction(2, 'ones', '1,4', []))
  assert.throws(() => readFunction(2, 'zeros', '1,-2', []))
  assert.throws(() => readFunction(3, 'vector', '1010', []))
  assert.throws(() => readFunction(3, 'table', '', []))
})

test('the parser supports every operator, aliases, precedence and grouping', () => {
  const fixtures: [string, string][] = [
    ['x₁∧x₂', '0001'], ['x₁∨x₂', '0111'], ['x₁→x₂', '1101'], ['x₁↔x₂', '1001'],
    ['x₁⊕x₂', '0110'], ['x₁↑x₂', '1110'], ['x₁↓x₂', '1000'], ['¬(x₁ ∨ x₂)', '1000'],
    ['x_1(x2)\u0305', '0010'], ['(Х1 || X2)\'', '1000'], ['!0 * 1', '1111'],
    ['0 ∧ 1 ∨ 1', '1111'], ['1 ∨ 1 ⊕ 1', '1111'], ['0 → 1 → 0', '1111'],
    ['(0 → 1) → 0', '0000'], ['0 ↔ 0 → 1', '0000'],
  ]
  for (const [source, expected] of fixtures) {
    const parsed = parseExpression(source, 2)
    assert.equal(Array.from({ length: 4 }, (_, row) => evaluate(parsed, row, 2)).join(''), expected, source)
    assert.ok(expressionTex(parsed))
  }
  for (const invalid of ['', 'x0', 'x3', 'x1)', '(x1', 'x1 ∧', '0 1', 'Math.random()', 'x1; x2']) {
    assert.throws(() => parseExpression(invalid, 2), Error, invalid)
  }
  const nested = parseExpression('¬(' + Array(18).fill('(x1 ∧ x2)').join(' ∨ ') + ')', 2)
  const { aliases, steps } = expressionOutline(nested)
  assert.equal(steps.filter(({ tex }) => tex === 'x_{1} \\land x_{2}').length, 1)
  assert.match(expressionTex(nested, aliases), /^\\overline\{A_\{\d+\}\}$/)
  assert.equal(evaluate(nested, 3, 2), 0)
})

test('task 1 yields the four expected Karnaugh groups', () => {
  const { dnf } = solve(examples[0])
  const groups = dnf.kCover!.options[0].map(index => dnf.k!.groups[index])
  assert.deepEqual(groups.map(group => groupCells(dnf.k!.grid, group).sort((a, b) => a - b)), [
    [0, 2, 4, 6], [2, 10], [4, 12], [7, 15],
  ])
  assert.equal(dnf.kCover!.literals, 11)
  assert.deepEqual(groups.map(group => termTex(group.cube, 4, 'dnf')), [
    '\\overline{x_{1}}\\overline{x_{4}}',
    '\\overline{x_{2}}x_{3}\\overline{x_{4}}',
    'x_{2}\\overline{x_{3}}\\overline{x_{4}}',
    'x_{2}x_{3}x_{4}',
  ])
})

test('task 2 gives the same four maxterms by both methods', () => {
  const { cnf, values } = solve(examples[1])
  const map = cnf.kCover!.options[0].map(i => cnf.k!.groups[i].cube)
  const matrix = cnf.qCover!.options[0].map(i => cnf.q!.primes[i])
  assert.deepEqual(map, matrix)
  assert.equal(matrix.length, 4)
  assert.equal(cnf.qCover!.literals, 11)
  assert.ok(equivalent(map, 'cnf', values))
})

test('task 3 yields the expected canonical rows and both minimum forms', () => {
  const { dnf, cnf, values } = solve(examples[2])
  assert.equal(values.join(''), '01110011')
  assert.deepEqual(dnf.rows, [1, 2, 3, 6, 7])
  assert.deepEqual(cnf.rows, [0, 4, 5])
  assert.deepEqual(dnf.kCover!.options[0].map(i => dnf.k!.groups[i].cube), [{ bits: 1, free: 2 }, { bits: 2, free: 5 }])
  assert.deepEqual(cnf.kCover!.options[0].map(i => cnf.k!.groups[i].cube), [{ bits: 0, free: 4 }, { bits: 4, free: 1 }])
})

test('constants, isolated cells and empty sets remain correct in both classes', () => {
  assert.deepEqual(readFunction(3, 'ones', '∅', []).values, vector([], 3))
  assert.deepEqual(readFunction(3, 'zeros', '', []).values, vector([], 3, 0))
  for (const form of ['dnf', 'cnf'] as const) {
    for (const target of [0, 1] as const) {
      const { optimum, primes } = assertMinimal(vector([], 4, target), 4, form)
      assert.equal(optimum.literals, 0)
      assert.deepEqual(primes, target === targetFor(form) ? [] : [{ bits: 0, free: 15 }])
    }
    const { optimum, primes } = assertMinimal(vector([0, 3, 5, 6], 3, targetFor(form)), 3, form)
    assert.equal(optimum.literals, 12)
    assert.equal(primes.length, 4)
  }
})

test('Gray coordinates, crossings on both axes and the four-corner group', () => {
  assert.deepEqual(karnaughGrid(4).columnCodes, [0, 1, 3, 2])
  assert.deepEqual(karnaughGrid(4).rowCodes, [0, 1, 3, 2])
  for (const form of ['dnf', 'cnf'] as const) {
    const { grid, groups } = karnaugh(vector([0, 2, 8, 10], 4, targetFor(form)), 4, form)
    assert.equal(groups.length, 1)
    const [group] = groups
    assert.equal(splitSpan(group.row, group.height, grid.rowCodes.length).length, 2)
    assert.equal(splitSpan(group.column, group.width, grid.columnCodes.length).length, 2)
    assert.deepEqual(groupCells(grid, group).sort((a, b) => a - b), [0, 2, 8, 10])
  }
  const { dnf } = solve(examples[0])
  const groups = dnf.kCover!.options[0].map(i => groupCells(dnf.k!.grid, dnf.k!.groups[i]))
  assert.ok(groups[0].some(row => groups[1].includes(row)))
  assert.ok(groups[0].some(row => groups[2].includes(row)))
})

test('repeated gluing carries forward uncombined primes', () => {
  const { rounds, primes } = quine([0, 1, 2, 3, 12])
  assert.equal(rounds.length, 3)
  assert.ok(rounds[0].pairs.filter(pair => pair.left.bits === 0 || pair.right.bits === 0).length > 1)
  assert.deepEqual(rounds[0].retained, [{ bits: 12, free: 0 }])
  assert.deepEqual(rounds[2].carried, [{ bits: 12, free: 0 }])
  assert.deepEqual(primes, [{ bits: 0, free: 3 }, { bits: 12, free: 0 }])
  assert.equal(rounds.at(-1)?.pairs.length, 0)
})

test('exact search retains every equally minimal cover', () => {
  const { optimum } = assertMinimal(vector([0, 2, 3, 4, 5], 3), 3, 'dnf')
  assert.deepEqual(optimum.options, [[0, 2, 3], [1, 2, 3]])
  assert.deepEqual(optimum.essentials, [2, 3])
  assert.deepEqual(optimum.remaining, [0])
})

test('among covers of equal size a shorter sum of literals wins', () => {
  const cubes: Cube[] = [{ bits: 0, free: 3 }, { bits: 0, free: 1 }, { bits: 4, free: 0 }]
  const { options, terms, literals } = minimumCover(cubes, [0, 1, 4], 3)
  assert.deepEqual(options, [[0, 2]])
  assert.equal(terms, 2)
  assert.equal(literals, 4)
})

test('exhaustive 2/3-variable cross-check against independent optimal covers', () => {
  for (const size of [2, 3] as const) {
    for (let i = 0; i < 2 ** (2 ** size); i++) {
      const values = bits(bitString(i, 2 ** size))
      for (const form of ['dnf', 'cnf'] as const) {
        const { optimum } = assertMinimal(values, size, form)
        const ref = reference(values, size, form)
        assert.deepEqual([optimum.terms, optimum.literals, optimum.options.length], [ref.members, ref.literals, ref.ties])
      }
    }
  }
})

test('256 reproducible four-variable functions match independent optimal covers', () => {
  let seed = 0x2a87
  let foundShorterCover = false
  for (let i = 0; i < 256; i++) {
    seed = (Math.imul(seed, 25173) + 13849) & 0xffff
    const values = bits(bitString(seed, 16))
    for (const form of ['dnf', 'cnf'] as const) {
      const { optimum } = assertMinimal(values, 4, form)
      const ref = reference(values, 4, form)
      assert.deepEqual([optimum.terms, optimum.literals, optimum.options.length], [ref.members, ref.literals, ref.ties], form + ':' + seed)
      foundShorterCover ||= ref.memberTies > ref.ties
    }
  }
  assert.ok(foundShorterCover)
})

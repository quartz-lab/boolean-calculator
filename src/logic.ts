import { evaluate, parseExpression, variable } from './expression.ts'
import type { Bit, Expression, Size } from './expression.ts'

export type Form = 'dnf' | 'cnf'
export type Format = 'ones' | 'zeros' | 'number' | 'vector' | 'table' | 'expression'
export type Cube = { bits: number; free: number }
export type Pair = { left: Cube; right: Cube; result: Cube }
export type Round = { active: Cube[]; pairs: Pair[]; retained: Cube[]; next: Cube[]; carried: Cube[] }
export type Grid = {
  rowCodes: number[]
  columnCodes: number[]
  columnBits: number
  indices: number[][]
}
export type Group = { cube: Cube; row: number; column: number; height: number; width: number }
export type Cover = {
  options: number[][]
  essentials: number[]
  remaining: number[]
  columns: number[][]
  terms: number
  literals: number
}

export const bitString = (value: number, length: number) => value.toString(2).padStart(length, '0')
export const cubeKey = ({ bits, free }: Cube) => bits + '/' + free
export const indicesOf = (values: Bit[], target: Bit) => values.flatMap((bit, i) => bit === target ? [i] : [])
export const matches = (cube: Cube, row: number) => (row & ~cube.free) === cube.bits
export const cubeForRow = (bits: number): Cube => ({ bits, free: 0 })
export const targetFor = (form: Form): Bit => form === 'dnf' ? 1 : 0

export function readFunction(size: Size, format: Format, input: string, table: Bit[]) {
  const length = 2 ** size
  let tree: Expression | undefined
  let values: Bit[]
  switch (format) {
    case 'table':
      if (table.length !== length || table.some(bit => bit !== 0 && bit !== 1)) throw new Error('Заполните все строки таблицы.')
      values = [...table]
      break
    case 'expression':
      tree = parseExpression(input, size)
      values = Array.from({ length }, (_, row) => evaluate(tree!, row, size))
      break
    case 'number': {
      const number = Number(input.trim())
      if (!/^\d+$/.test(input.trim()) || number >= 2 ** length) {
        throw new Error('Введите целое десятичное число от 0 до ' + (2 ** length - 1) + '.')
      }
      values = [...bitString(number, length)].map(bit => Number(bit) as Bit)
      break
    }
    case 'vector': {
      const vector = input.replace(/[\s,;]+/g, '')
      if (vector.length !== length || !/^[01]+$/.test(vector)) throw new Error('Вектор должен содержать ровно ' + length + ' значений 0 или 1.')
      values = [...vector].map(bit => Number(bit) as Bit)
      break
    }
    case 'ones':
    case 'zeros': {
      const source = input.trim()
      const numbers = source === '' || source === '∅' || source === '{}' ? [] : source.split(/[\s,;]+/).map(piece => {
        if (!/^\d+$/.test(piece) || Number(piece) >= length) throw new Error('Номера наборов должны быть целыми числами от 0 до ' + (length - 1) + '.')
        return Number(piece)
      })
      const selected = new Set(numbers)
      const target = format === 'ones' ? 1 : 0
      values = Array.from({ length }, (_, row) => (selected.has(row) ? target : 1 - target) as Bit)
    }
  }
  return { values, tree }
}

function unique(cubes: Cube[]) {
  return [...new Map(cubes.map(cube => [cubeKey(cube), cube])).values()]
    .sort((a, b) => a.bits - b.bits || a.free - b.free)
}

function popcount(value: number) {
  let count = 0
  while (value) {
    value &= value - 1
    count++
  }
  return count
}

export const literalCount = (cube: Cube, size: Size) => size - popcount(cube.free)

export function quine(indices: number[]) {
  let active = unique(indices.map(cubeForRow))
  const rounds: Round[] = []
  const primes: Cube[] = []
  while (active.length) {
    const marked = new Set<string>()
    const pairs: Pair[] = []
    active.forEach((left, i) => {
      for (const right of active.slice(i + 1)) {
        const difference = left.bits ^ right.bits
        if (left.free !== right.free || difference === 0 || (difference & (difference - 1))) continue
        const result = { bits: left.bits & right.bits, free: left.free | difference }
        pairs.push({ left, right, result })
        marked.add(cubeKey(left))
        marked.add(cubeKey(right))
      }
    })
    const retained = active.filter(cube => !marked.has(cubeKey(cube)))
    const next = unique(pairs.map(pair => pair.result))
    rounds.push({ active, pairs, retained, next, carried: [...primes] })
    primes.push(...retained)
    active = next
  }
  return { primes: unique(primes), rounds }
}

function gray(bits: number) {
  return Array.from({ length: 2 ** bits }, (_, i) => i ^ (i >> 1))
}

export function karnaughGrid(size: Size): Grid {
  const columnBits = size === 2 ? 1 : 2
  const rowCodes = gray(size - columnBits)
  const columnCodes = gray(columnBits)
  const indices = rowCodes.map(row => columnCodes.map(column => (row << columnBits) | column))
  return { rowCodes, columnCodes, columnBits, indices }
}

function spans(length: number) {
  return Array.from({ length }, (_, start) => [1, 2, 4]
    .filter(count => count < length || (count === length && start === 0))
    .map(count => ({ start, count }))).flat()
}

export function groupCells(grid: Grid, group: Omit<Group, 'cube'>) {
  return Array.from({ length: group.height }, (_, row) => Array.from({ length: group.width }, (_, column) =>
    grid.indices[(group.row + row) % grid.rowCodes.length][(group.column + column) % grid.columnCodes.length],
  )).flat()
}

export function splitSpan(start: number, count: number, length: number) {
  const first = Math.min(count, length - start)
  return first === count ? [{ start, count }] : [{ start, count: first }, { start: 0, count: count - first }]
}

export function karnaugh(values: Bit[], size: Size, form: Form) {
  const grid = karnaughGrid(size)
  const groups = new Map<string, Group>()
  for (const rows of spans(grid.rowCodes.length)) {
    for (const columns of spans(grid.columnCodes.length)) {
      const group = { row: rows.start, column: columns.start, height: rows.count, width: columns.count }
      const cells = groupCells(grid, group)
      if (!cells.every(row => values[row] === targetFor(form))) continue
      const bits = cells.reduce((common, row) => common & row)
      const free = bits ^ cells.reduce((either, row) => either | row)
      const cube = { bits, free }
      groups.set(cubeKey(cube), { ...group, cube })
    }
  }
  const candidates = [...groups.values()]
  const maximal = candidates.filter(({ cube }) => !candidates.some(({ cube: other }) =>
    cube.free !== other.free && (cube.free & other.free) === cube.free && matches(other, cube.bits),
  ))
  return { grid, groups: maximal.sort((a, b) => a.cube.bits - b.cube.bits || a.cube.free - b.cube.free) }
}

export function minimumCover(primes: Cube[], target: number[], size: Size): Cover {
  const columns = target.map(row => primes.flatMap((cube, i) => matches(cube, row) ? [i] : []))
  if (columns.some(column => column.length === 0)) throw new Error('Не удалось покрыть все исходные наборы.')
  const masks = primes.map(cube => target.reduce((mask, row, i) => matches(cube, row) ? mask | (1 << i) : mask, 0))
  const essentials = [...new Set(columns.filter(column => column.length === 1).map(column => column[0]))].sort((a, b) => a - b)
  const initial = essentials.reduce((mask, index) => mask | masks[index], 0)
  const remaining = target.filter((_, i) => !(initial & (1 << i)))
  const full = (1 << target.length) - 1
  const order = columns.map((_, i) => i).sort((a, b) => columns[a].length - columns[b].length)
  const cost = primes.map(cube => literalCount(cube, size))
  const answers: number[][] = []
  const visited = new Set<string>()
  let terms = Infinity
  let literals = Infinity
  function search(selected: number[], covered: number, total: number) {
    if (selected.length > terms || (selected.length === terms && total > literals)) return
    const sorted = [...selected].sort((a, b) => a - b)
    const key = sorted.join(',')
    if (visited.has(key)) return
    visited.add(key)
    if (covered === full) {
      if (selected.length < terms || total < literals) answers.length = 0
      terms = selected.length
      literals = total
      answers.push(sorted)
      return
    }
    if (selected.length === terms) return
    const first = order.find(column => !(covered & (1 << column)))!
    for (const next of columns[first]) search([...selected, next], covered | masks[next], total + cost[next])
  }
  search(essentials, initial, essentials.reduce((sum, i) => sum + cost[i], 0))
  const options = answers.sort((a, b) => {
    const different = a.findIndex((value, i) => value !== b[i])
    return different === -1 ? 0 : a[different] - b[different]
  })
  return { options, essentials, remaining, columns, terms, literals }
}

export function equivalent(cubes: Cube[], form: Form, values: Bit[]) {
  const target = targetFor(form)
  return values.every((bit, row) => cubes.some(cube => matches(cube, row)) === (bit === target))
}

export function verifyForms(forms: Cube[][], form: Form, values: Bit[]) {
  if (!forms.length || forms.some(cubes => !equivalent(cubes, form, values))) {
    throw new Error('Внутренняя проверка эквивалентности не пройдена.')
  }
}

export function cubeLiterals(cube: Cube, size: Size, form: Form) {
  return Array.from({ length: size }, (_, i) => {
    const mask = 1 << (size - i - 1)
    if (cube.free & mask) return []
    const name = variable(i + 1)
    return (cube.bits & mask) === (form === 'dnf' ? 0 : mask) ? ['\\overline{' + name + '}'] : [name]
  }).flat()
}

export function termTex(cube: Cube, size: Size, form: Form, wrap = true) {
  const literals = cubeLiterals(cube, size, form)
  if (literals.length === 0) return form === 'dnf' ? '1' : '0'
  if (form === 'dnf') return literals.join('')
  const body = literals.join(' \\lor ')
  return wrap && literals.length > 1 ? '(' + body + ')' : body
}

export function glueTex(pair: Pair, size: Size, form: Form) {
  const difference = pair.left.bits ^ pair.right.bits
  const index = size - Math.log2(difference)
  const name = variable(index)
  const negative = '\\overline{' + name + '}'
  const common = cubeLiterals(pair.result, size, form)
  const first = termTex(pair.left, size, form)
  const second = termTex(pair.right, size, form)
  const output = termTex(pair.result, size, form)
  if (!common.length) return first + (form === 'dnf' ? ' \\lor ' : ' ') + second + ' = ' + output
  if (form === 'dnf') return first + ' \\lor ' + second + ' = ' + common.join('') + '(' + negative + ' \\lor ' + name + ') = ' + output
  return first + second + ' = (' + common.join(' \\lor ') + ' \\lor ' + name + negative + ') = ' + output
}

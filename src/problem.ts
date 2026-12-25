import { bitString, indicesOf, karnaugh, minimumCover, quine, readFunction, targetFor, verifyForms } from './logic.ts'
import type { Format, Form } from './logic.ts'
import { expressionOutline, expressionTex, variable } from './expression.ts'
import type { Bit, Size } from './expression.ts'

export const resultNames = {
  table: 'Таблица истинности',
  dnf: 'ДНФ',
  cnf: 'КНФ',
  sdnf: 'СДНФ',
  scnf: 'СКНФ',
  'k-dnf': 'МДНФ по карте Карно',
  'k-cnf': 'МКНФ по карте Карно',
  'q-dnf': 'МДНФ методом Квайна',
  'q-cnf': 'МКНФ методом Квайна',
} as const

export type ResultId = keyof typeof resultNames
export type Draft = { size: Size; format: Format; input: string; table: Bit[]; results: ResultId[] }

export const formatNames: Record<Format, string> = {
  ones: 'Номера единичных наборов',
  zeros: 'Номера нулевых наборов',
  number: 'Порядковый номер',
  vector: 'Вектор значений',
  table: 'Таблица истинности',
  expression: 'Логическое выражение',
}

export const blankTable = (size: Size): Bit[] => Array.from({ length: 2 ** size }, () => 0)

const exampleData: { size: Size; format: Format; input: string; results: ResultId[]; label: string }[] = [
  { size: 4, format: 'ones', input: '0, 2, 4, 6, 7, 10, 12, 15', results: ['k-dnf'], label: 'МДНФ по карте Карно' },
  { size: 4, format: 'zeros', input: '1, 3, 5, 7, 9, 10, 11, 12', results: ['k-cnf', 'q-cnf'], label: 'МКНФ двумя методами' },
  { size: 3, format: 'expression', input: '(x₁ → x₂) ∧ (x₂ ∨ x₃)', results: ['sdnf', 'scnf', 'k-dnf', 'k-cnf'], label: 'Четыре формы выражения' },
]

export const examples = exampleData.map(example => ({ ...example, table: blankTable(example.size) }))
export const argsTex = (size: Size) => Array.from({ length: size }, (_, i) => variable(i + 1)).join(',')

function forForm(values: Bit[], size: Size, form: Form, map: boolean, combine: boolean) {
  const rows = indicesOf(values, targetFor(form))
  const q = combine ? quine(rows) : undefined
  const k = map ? karnaugh(values, size, form) : undefined
  const qCover = q ? minimumCover(q.primes, rows, size) : undefined
  const kCover = k ? minimumCover(k.groups.map(group => group.cube), rows, size) : undefined
  verifyForms([rows.map(bits => ({ bits, free: 0 }))], form, values)
  if (q && qCover) verifyForms([q.primes, ...qCover.options.map(option => option.map(i => q.primes[i]))], form, values)
  if (k && kCover) verifyForms(kCover.options.map(option => option.map(i => k.groups[i].cube)), form, values)
  return { rows, q, k, qCover, kCover }
}

export function solve(draft: Draft) {
  const { size, results, format, input, table } = draft
  if (!results.length) throw new Error('Выберите хотя бы один результат.')
  const { values, tree } = readFunction(size, format, input, table)
  const dnf = forForm(values, size, 'dnf', results.includes('k-dnf'), results.includes('q-dnf') || results.includes('dnf'))
  const cnf = forForm(values, size, 'cnf', results.includes('k-cnf'), results.includes('q-cnf') || results.includes('cnf'))
  const signature = 'f(' + argsTex(size) + ')'
  const vector = values.join('')
  const outline = tree ? expressionOutline(tree) : undefined
  let condition: string
  switch (format) {
    case 'ones': condition = signature + '\\big|_{1} = ' + (dnf.rows.length ? '(' + dnf.rows.join(', ') + ')' : '\\varnothing'); break
    case 'zeros': condition = signature + '\\big|_{0} = ' + (cnf.rows.length ? '(' + cnf.rows.join(', ') + ')' : '\\varnothing'); break
    case 'number': condition = 'f_{' + Number(input) + '}^{(' + size + ')}'; break
    case 'expression': condition = signature + ' = ' + expressionTex(tree!, outline?.aliases); break
    default: condition = signature + '\\;\\colon\\; (' + vector + ')'
  }
  const conversion = format === 'number' ? '(' + Number(input) + ')_{10} = (' + bitString(Number(input), values.length) + ')_{2}' : ''
  return { ...draft, values, tree, outline, dnf, cnf, condition, conversion }
}

export type Solution = ReturnType<typeof solve>

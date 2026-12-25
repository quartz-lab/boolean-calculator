export type Bit = 0 | 1
export type Size = 2 | 3 | 4
type Binary = 'and' | 'or' | 'xor' | 'imp' | 'eq' | 'nand' | 'nor'
export type Expression =
  | { kind: 'value'; value: Bit }
  | { kind: 'variable'; index: number }
  | { kind: 'not'; operand: Expression }
  | { kind: Binary; left: Expression; right: Expression }

const operators: Record<string, Binary | 'not' | '(' | ')' | 'post'> = {
  '¬': 'not', '!': 'not', '~': 'not', '′': 'post', "'": 'post', '̅': 'post',
  '∧': 'and', '&': 'and', '&&': 'and', '·': 'and', '*': 'and',
  '∨': 'or', '|': 'or', '||': 'or', '+': 'or',
  '⊕': 'xor', '^': 'xor',
  '→': 'imp', '⇒': 'imp', '->': 'imp', '=>': 'imp',
  '↔': 'eq', '⇔': 'eq', '≡': 'eq', '<->': 'eq', '<=>': 'eq', '=': 'eq', '==': 'eq',
  '↑': 'nand', '⊼': 'nand', '↓': 'nor', '⊽': 'nor',
  '(': '(', ')': ')',
}

const precedence: Record<Binary, number> = {
  eq: 1, imp: 2, or: 3, nor: 3, xor: 4, and: 5, nand: 5,
}

const symbols: Record<Binary, string> = {
  and: '\\land', or: '\\lor', xor: '\\oplus', imp: '\\to',
  eq: '\\leftrightarrow', nand: '\\uparrow', nor: '\\downarrow',
}

type Token = { kind: Binary | 'not' | '(' | ')' | 'post' | 'var' | 'bit' | 'end'; value: number; pos: number }

export function parseExpression(raw: string, size: Size): Expression {
  if (!raw.trim()) throw new Error('Введите логическое выражение.')
  if (raw.length > 512) throw new Error('Выражение должно содержать не более 512 символов.')
  const source = raw.replace(/[₀-₉]/g, digit => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(digit)))
  const pattern = /\s+|[xх]\s*_{0,1}\s*\d+|\d+|<->|<=>|->|=>|&&|\|\||==|./giy
  const tokens: Token[] = []
  for (const match of source.matchAll(pattern)) {
    const word = match[0]
    const pos = match.index
    if (/^\s/.test(word)) continue
    if (/^[xх]/i.test(word) && /\d/.test(word)) {
      const index = Number(word.match(/\d+/)?.[0])
      if (index < 1 || index > size) throw new Error('Переменная ' + word + ' вне диапазона выбранной задачи.')
      tokens.push({ kind: 'var', value: index, pos })
    } else if (word === '0' || word === '1') {
      tokens.push({ kind: 'bit', value: Number(word), pos })
    } else if (operators[word]) {
      tokens.push({ kind: operators[word], value: 0, pos })
    } else {
      throw new Error('Неизвестный символ или операнд «' + word + '» в позиции ' + (pos + 1) + '.')
    }
  }
  tokens.push({ kind: 'end', value: 0, pos: source.length })
  let cursor = 0
  const peek = () => tokens[cursor]

  function read(minimum: number): Expression {
    const token = peek()
    cursor++
    let node: Expression
    switch (token.kind) {
      case 'not':
        node = { kind: 'not', operand: read(6) }
        break
      case 'var':
        node = { kind: 'variable', index: token.value }
        break
      case 'bit':
        node = { kind: 'value', value: token.value as Bit }
        break
      case '(':
        node = read(1)
        if (peek().kind !== ')') throw new Error('Добавьте закрывающую скобку для позиции ' + (token.pos + 1) + '.')
        cursor++
        break
      default:
        throw new Error('Ожидалась переменная, константа или скобка в позиции ' + (token.pos + 1) + '.')
    }
    for (;;) {
      const next = peek()
      if (next.kind === 'post') {
        cursor++
        node = { kind: 'not', operand: node }
        continue
      }
      const adjacent = next.kind === 'var' || next.kind === '(' || next.kind === 'not'
      const operator = adjacent ? 'and' : next.kind as Binary
      const power = precedence[operator]
      if (!power || power < minimum) break
      if (!adjacent) cursor++
      const right = read(power + (operator === 'imp' ? 0 : 1))
      node = { kind: operator, left: node, right }
    }
    return node
  }

  const tree = read(1)
  if (peek().kind !== 'end') throw new Error('Лишний символ в позиции ' + (peek().pos + 1) + '.')
  return tree
}

export function evaluate(tree: Expression, row: number, size: Size): Bit {
  if (tree.kind === 'value') return tree.value
  if (tree.kind === 'variable') return ((row >> (size - tree.index)) & 1) as Bit
  if (tree.kind === 'not') return (1 - evaluate(tree.operand, row, size)) as Bit
  const a = evaluate(tree.left, row, size)
  const b = evaluate(tree.right, row, size)
  switch (tree.kind) {
    case 'and': return (a & b) as Bit
    case 'or': return (a | b) as Bit
    case 'xor': return (a ^ b) as Bit
    case 'imp': return ((1 - a) | b) as Bit
    case 'eq': return (1 - (a ^ b)) as Bit
    case 'nand': return (1 - (a & b)) as Bit
    case 'nor': return (1 - (a | b)) as Bit
  }
}

export const variable = (index: number) => 'x_{' + index + '}'

export function expressionTex(tree: Expression, aliases?: ReadonlyMap<Expression, string>): string {
  const alias = aliases?.get(tree)
  if (alias) return alias
  if (tree.kind === 'value') return String(tree.value)
  if (tree.kind === 'variable') return variable(tree.index)
  if (tree.kind === 'not') return '\\overline{' + expressionTex(tree.operand, aliases) + '}'
  function child(node: Expression, side: 'left' | 'right') {
    const inner = expressionTex(node, aliases)
    if (aliases?.has(node) || !(node.kind in precedence)) return inner
    const op = node.kind as Binary
    const parent = tree.kind as Binary
    const needsParens = precedence[op] < precedence[parent]
      || (precedence[op] === precedence[parent] && (op !== parent || side === (parent === 'imp' ? 'left' : 'right')))
    return needsParens ? '\\bigl(' + inner + '\\bigr)' : inner
  }
  return child(tree.left, 'left') + ' ' + symbols[tree.kind] + ' ' + child(tree.right, 'right')
}

export function expressionOutline(tree: Expression) {
  const aliases = new Map<Expression, string>()
  const steps: { label: string; tex: string; node: Expression }[] = []
  if (expressionTex(tree).length <= 112) return { aliases, steps }
  const seen = new Map<string, string>()
  function visit(node: Expression) {
    if (node.kind === 'variable' || node.kind === 'value') return
    const expanded = expressionTex(node)
    const known = seen.get(expanded)
    if (known) {
      aliases.set(node, known)
      return
    }
    if (node.kind === 'not') visit(node.operand)
    else {
      visit(node.left)
      visit(node.right)
    }
    if (node === tree) return
    const label = 'A_{' + (steps.length + 1) + '}'
    steps.push({ label, tex: expressionTex(node, aliases), node })
    aliases.set(node, label)
    seen.set(expanded, label)
  }
  visit(tree)
  return { aliases, steps }
}

export function intermediateExpressions(tree: Expression): Expression[] {
  const expressions = new Map<string, Expression>()
  function visit(node: Expression) {
    if (node.kind === 'variable' || node.kind === 'value') return
    if (node.kind === 'not') visit(node.operand)
    else {
      visit(node.left)
      visit(node.right)
    }
    if (node !== tree) expressions.set(expressionTex(node), node)
  }
  visit(tree)
  return [...expressions.values()]
}

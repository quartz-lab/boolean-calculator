import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { blankTable, examples, formatNames, resultNames, solve } from './problem.ts'
import type { Draft, ResultId, Solution } from './problem.ts'
import type { Format } from './logic.ts'
import { bitString } from './logic.ts'
import type { Bit, Size } from './expression.ts'
import { variable } from './expression.ts'
import { Icon } from './Icon.tsx'
import { MathText } from './Math.tsx'
import { SolutionContent } from './Solution.tsx'

const sizes = [2, 3, 4] as const
const subscripts = ['₁', '₂', '₃', '₄']
const keys = [
  ['∧', 'Конъюнкция'], ['∨', 'Дизъюнкция'], ['¬', 'Отрицание'], ['→', 'Импликация'],
  ['↔', 'Эквивалентность'], ['⊕', 'Сложение по модулю два'], ['↑', 'Штрих Шеффера'],
  ['↓', 'Стрелка Пирса'], ['(', 'Открывающая скобка'], [')', 'Закрывающая скобка'],
]

function serialized(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (!(node instanceof Element) || node.hasAttribute('data-copy-skip') || node.classList.contains('sr-only')) return ''
  const copy = node.getAttribute('data-copy')
  if (copy !== null) return copy + ' '
  if (node instanceof SVGElement) return ''
  if (node.tagName === 'TABLE') return '\n' + Array.from(node.querySelectorAll('tr'), row =>
    Array.from(row.cells, cell => serialized(cell).trim()).join('\t')).join('\n') + '\n'
  const content = [...node.childNodes].map(serialized).join('').trimEnd()
  if (!content.trim()) return ''
  if (/^(H[1-6]|DIV|SECTION|FIGURE|P|FIGCAPTION|ARTICLE)$/.test(node.tagName)) return content.trim() + '\n'
  return content + ' '
}

function multilineInput(draft: Draft) {
  switch (draft.format) {
    case 'ones':
    case 'zeros': return { label: 'Номера наборов', hint: 'От 0 до ' + (2 ** draft.size - 1) + ', через запятую или пробел', placeholder: 'Например, 0, 2, 4' }
    case 'number': return { label: 'Номер функции', hint: 'Целое число от 0 до ' + (2 ** (2 ** draft.size) - 1), placeholder: 'Например, 6' }
    case 'vector': return { label: 'Вектор функции', hint: 'Ровно ' + (2 ** draft.size) + ' значений 0 или 1', placeholder: draft.size === 2 ? '0110' : draft.size === 3 ? '01101001' : '1010101100101001' }
    case 'expression': return { label: 'Выражение', hint: '', placeholder: '(x₁ → x₂) ∧ (x₂ ∨ x₃)' }
    case 'table': return { label: 'Значения функции', hint: 'Нажмите на значение в последнем столбце, чтобы изменить его.', placeholder: '' }
  }
}

export default function App() {
  const [draft, setDraft] = useState<Draft>(examples[0])
  const [output, setOutput] = useState<{ solution: Solution; revision: number } | null>(() => ({ solution: solve(examples[0]), revision: 0 }))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [teaching, setTeaching] = useState(false)
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('boolean-calculator-theme') === 'dark' } catch { return false }
  })
  const [example, setExample] = useState<number | null>(0)
  const field = useRef<HTMLTextAreaElement>(null)
  const documentRef = useRef<HTMLDivElement>(null)
  const solutionRef = useRef<HTMLElement>(null)
  const input = multilineInput(draft)

  function update(patch: Partial<Draft>) {
    setDraft(current => ({ ...current, ...patch }))
    setExample(null)
    setError('')
  }

  function calculate(current: Draft, scroll: boolean) {
    try {
      const solution = solve(current)
      setOutput(prev => ({ solution, revision: (prev?.revision ?? 0) + 1 }))
      setError('')
      setNotice('')
      if (scroll && window.matchMedia('(max-width: 860px)').matches) {
        requestAnimationFrame(() => solutionRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось решить задачу.')
    }
  }

  function openExample(index: number) {
    const next = examples[index]
    setExample(index)
    setDraft(next)
    calculate(next, false)
  }

  function random() {
    let vector: string
    do {
      vector = Array.from({ length: 2 ** draft.size }, () => Math.random() < 0.5 ? '0' : '1').join('')
    } while (vector === output?.solution.values.join(''))
    const next: Draft = { ...draft, format: 'vector', input: vector, results: draft.results.length ? draft.results : ['k-dnf'] }
    setExample(null)
    setDraft(next)
    calculate(next, true)
  }

  function clear() {
    update({ input: '', table: blankTable(draft.size) })
    setOutput(null)
    setNotice('')
    field.current?.focus()
  }

  function toggleTheme() {
    try { localStorage.setItem('boolean-calculator-theme', dark ? 'light' : 'dark') } catch { /* Storage is optional. */ }
    setDark(!dark)
  }

  function insert(text: string) {
    const area = field.current
    const start = area?.selectionStart ?? draft.input.length
    const end = area?.selectionEnd ?? start
    update({ input: draft.input.slice(0, start) + text + draft.input.slice(end) })
    requestAnimationFrame(() => {
      area?.focus()
      area?.setSelectionRange(start + text.length, start + text.length)
    })
  }

  async function copy() {
    if (!documentRef.current) return
    const text = serialized(documentRef.current).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Решение скопировано')
    } catch {
      const helper = document.createElement('textarea')
      helper.value = text
      helper.style.cssText = 'position:fixed;left:-9999px'
      document.body.append(helper)
      helper.select()
      const copied = document.execCommand('copy')
      helper.remove()
      setNotice(copied ? 'Решение скопировано' : 'Браузер заблокировал доступ к буферу обмена')
    }
  }

  function pick(id: ResultId, label: string = resultNames[id]) {
    return <label className="check-option" key={id}>
      <input type="checkbox" aria-label={resultNames[id]} checked={draft.results.includes(id)} onChange={event => update({
        results: event.target.checked ? [...draft.results, id] : draft.results.filter(item => item !== id),
      })} />
      <span>{label}</span>
    </label>
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    calculate(draft, true)
  }

  return <div className="app" data-theme={dark ? 'dark' : 'light'}>
    <header className="topbar no-print">
      <div className="topbar-inner">
        <div className="brand"><span className="brand-mark"><Icon name="grid" size={22} /></span> Булева логика</div>
        <button type="button" className="icon-btn theme-toggle" onClick={toggleTheme}
          aria-label={dark ? 'Светлая тема' : 'Тёмная тема'} title={dark ? 'Светлая тема' : 'Тёмная тема'}>
          <Icon name={dark ? 'sun' : 'moon'} size={19} />
        </button>
      </div>
    </header>
    <main className="shell">
      <div className="hero no-print">
        <div>
          <h1>Калькулятор булевых функций</h1>
          <p>Таблицы истинности, карты Карно и метод Квайна с пошаговым решением.</p>
        </div>
        <nav className="examples" aria-label="Готовые примеры">
          <span><Icon name="book" size={16} /> Примеры</span>
          {examples.map((item, i) => <button key={i} type="button" onClick={() => openExample(i)}
            aria-label={'Задача ' + (i + 1) + '. ' + item.label} title={item.label} aria-pressed={example === i}>{i + 1}</button>)}
        </nav>
      </div>
      <div className="workspace">
        <form className="panel settings no-print" onSubmit={submit}>
          <div className="panel-heading"><span className="heading-icon"><Icon name="sliders" size={19} /></span><h2>Параметры задачи</h2></div>
          <div className="settings-body">
            <fieldset className="field">
              <legend>Количество переменных</legend>
              <div className="segment size-options">{sizes.map(size => <button key={size} type="button" aria-pressed={draft.size === size}
                onClick={() => { if (draft.size !== size) update({ size, table: blankTable(size) }) }}>{size}</button>)}</div>
            </fieldset>
            <label className="field">
              <span className="label-text">Формат ввода</span>
              <span className="select-shell">
                <select value={draft.format} onChange={event => update({ format: event.target.value as Format, input: '' })}>
                  {Object.entries(formatNames).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                </select>
                <Icon name="chevron" size={16} />
              </span>
            </label>
            <div className="field function-field">
              <label className="label-text" htmlFor={draft.format === 'table' ? undefined : 'function-input'}>{input.label}</label>
              {draft.format === 'table' ? <div className="editor-table-wrap">
                <table className="editor-table">
                  <thead><tr><th>№</th>{subscripts.slice(0, draft.size).map((_, i) =>
                    <th key={i}><MathText tex={variable(i + 1)} /></th>)}<th><MathText tex="f" /></th></tr></thead>
                  <tbody>{draft.table.map((bit, row) => <tr key={row}><th scope="row">{row}</th>
                    {[...bitString(row, draft.size)].map((value, i) => <td key={i}>{value}</td>)}
                    <td><button type="button" className={bit ? 'bit-on' : ''} aria-label={'Набор ' + row + ', значение ' + bit}
                      onClick={() => update({ table: draft.table.map((value, i) => (i === row ? 1 - value : value) as Bit) })}>{bit}</button></td>
                  </tr>)}</tbody>
                </table>
              </div> : <textarea key={draft.format} id="function-input" ref={field} value={draft.input} placeholder={input.placeholder}
                aria-describedby={input.hint ? 'input-hint' : undefined} onChange={event => update({ input: event.target.value })}
                inputMode={['ones', 'zeros', 'expression'].includes(draft.format) ? 'text' : 'numeric'}
                rows={draft.format === 'expression' ? 3 : 1} spellCheck={false}
                onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); calculate(draft, true) } }} />}
              {input.hint && <small id="input-hint" className="field-hint">{input.hint}</small>}
              {draft.format === 'expression' && <>
                <div className="keypad" role="group" aria-label="Панель операций">
                  {subscripts.slice(0, draft.size).map(digit => <button type="button" key={digit} onClick={() => insert('x' + digit)}>x{digit}</button>)}
                  {keys.map(([symbol, label]) => <button type="button" key={symbol} title={label} aria-label={label} onClick={() =>
                    insert(['(', ')', '¬'].includes(symbol) ? symbol : ' ' + symbol + ' ')}>{symbol}</button>)}
                </div>
                <details className="operator-help">
                  <summary>Приоритет операций</summary>
                  <p>От высокого к низкому: отрицание, ∧ и ↑, ⊕, ∨ и ↓, →, ↔. Импликация группируется справа. Соседние выражения без знака соединяются конъюнкцией.</p>
                </details>
              </>}
            </div>
            <fieldset className="field output-field">
              <legend>Что найти</legend>
              <div className="result-checks">
                <div className="truth-option">{pick('table')}</div>
                <div className="normal-options">{(['dnf', 'cnf', 'sdnf', 'scnf'] as const).map(id => pick(id))}</div>
                <div className="method-options" role="group" aria-label="Метод минимизации">
                  <div className="method-row"><span>Карно</span>{pick('k-dnf', 'МДНФ')}{pick('k-cnf', 'МКНФ')}</div>
                  <div className="method-row"><span>Квайн</span>{pick('q-dnf', 'МДНФ')}{pick('q-cnf', 'МКНФ')}</div>
                </div>
              </div>
            </fieldset>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="solve-btn">Решить <Icon name="arrow" size={19} /></button>
            <div className="secondary-actions">
              <button type="button" onClick={random}><Icon name="shuffle" size={16} /> Случайная задача</button>
              <button type="button" onClick={clear}><Icon name="reset" size={17} /> Очистить</button>
            </div>
          </div>
        </form>
        <article className="panel solution" ref={solutionRef} aria-labelledby="solution-title">
          <div className="panel-heading solution-heading no-print">
            <span className="heading-icon"><Icon name="doc" size={19} /></span><h2 id="solution-title">Решение</h2>
            <div className="solution-actions">
              <button type="button" className="icon-btn" onClick={copy} disabled={!output} aria-label="Копировать решение" title="Копировать решение"><Icon name="copy" size={18} /></button>
              <button type="button" className="icon-btn" onClick={() => window.print()} disabled={!output} aria-label="Печать или сохранение в PDF" title="Печать или сохранение в PDF"><Icon name="print" size={19} /></button>
            </div>
          </div>
          <div className="modebar no-print">
            <div className="segment mode-options" role="group" aria-label="Режим отображения">
              <button type="button" aria-pressed={!teaching} onClick={() => setTeaching(false)}><Icon name="pen" size={15} /> Как в тетради</button>
              <button type="button" aria-pressed={teaching} onClick={() => setTeaching(true)}><Icon name="book" size={15} /> Обучающий</button>
            </div>
            <span role="status" className="notice">{notice}</span>
          </div>
          {output ? <div ref={documentRef}><SolutionContent key={output.revision} solution={output.solution} teaching={teaching} /></div>
            : <div className="empty">
              <span className="empty-icon"><Icon name="doc" size={32} /></span>
              <h3>Здесь появится решение</h3>
              <p>Задайте функцию, выберите результаты и нажмите «Решить».</p>
            </div>}
        </article>
      </div>
    </main>
  </div>
}

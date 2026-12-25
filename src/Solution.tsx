import { useState } from 'react'
import type { ReactNode } from 'react'
import { evaluate, expressionTex, intermediateExpressions, variable } from './expression.ts'
import { bitString, cubeForRow, cubeKey, glueTex, groupCells, targetFor, termTex } from './logic.ts'
import type { Cover, Cube, Form, Round } from './logic.ts'
import type { Size } from './expression.ts'
import { resultNames } from './problem.ts'
import type { ResultId, Solution } from './problem.ts'
import { Formula, MathText } from './Math.tsx'
import { KarnaughMap } from './Karnaugh.tsx'
import { Icon } from './Icon.tsx'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const normalName = (form: Form) => form === 'dnf' ? 'ДНФ' : 'КНФ'
const canonName = (form: Form) => 'С' + normalName(form)
const identifier = (prefix: string, index: number) => prefix + '_{' + (index + 1) + '}'

function Step({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="calculation-step"><h4>{title}</h4>{children}</div>
}

function Answer({ name, cubes, size, form }: { name: string; cubes: Cube[]; size: Size; form: Form }) {
  return <div className="answer">
    <span className="answer-label">{name}</span>
    <Formula cubes={cubes} form={form} size={size} prefix="f =" />
  </div>
}

function TruthTable({ solution, teaching }: { solution: Solution; teaching: boolean }) {
  const { values, tree, size, outline } = solution
  const intermediate = tree && teaching ? outline?.steps.length
    ? outline.steps.map(({ node, label }) => ({ node, label }))
    : intermediateExpressions(tree).map(node => ({ node, label: expressionTex(node) })) : []
  const chunks = range(Math.max(1, Math.ceil(intermediate.length / 4))).map(i => intermediate.slice(i * 4, i * 4 + 4))
  return <>
    {teaching && <p className="explain">{tree
      ? 'Переберём все наборы в порядке возрастания двоичного номера. В каждой строке подставим значения переменных и вычислим выражение по операциям.'
      : 'Нумеруем наборы от нуля. Первая переменная соответствует старшему разряду номера набора.'}</p>}
    {chunks.map((chunk, index) => <div className="table-scroll truth-scroll" key={index} tabIndex={0} role="region" aria-label="Таблица вычислений">
      <table className="math-table truth-table">
        <caption className="sr-only">{chunks.length === 1 ? 'Таблица истинности' : 'Вычисления, часть ' + (index + 1)}</caption>
        <thead><tr>
          <th scope="col">№</th>
          {range(size).map(i => <th key={i} scope="col"><MathText tex={variable(i + 1)} /></th>)}
          {chunk.map(({ label }) => <th key={label} scope="col"><MathText tex={label} /></th>)}
          <th scope="col"><MathText tex="f" /></th>
        </tr></thead>
        <tbody>{values.map((bit, row) => <tr key={row}>
          <th scope="row">{row}</th>
          {[...bitString(row, size)].map((value, i) => <td key={i}>{value}</td>)}
          {chunk.map(({ label, node }) => <td key={label}>{evaluate(node, row, size)}</td>)}
          <td className={bit ? 'value-one' : ''}>{bit}</td>
        </tr>)}</tbody>
      </table>
    </div>)}
  </>
}

function Canonical({ solution, form, teaching, answer = false }: { solution: Solution; form: Form; teaching: boolean; answer?: boolean }) {
  const rows = solution[form].rows
  const target = targetFor(form)
  const cubes = rows.map(cubeForRow)
  return <>
    {teaching && <p className="explain">{form === 'dnf'
      ? 'Берём строки со значением 1. В конъюнкции для каждой строки записываем переменную с чертой, если в наборе на её месте стоит 0. Соединяем конъюнкции дизъюнкцией.'
      : 'Берём строки со значением 0. В дизъюнкции для каждой строки записываем переменную с чертой, если в наборе на её месте стоит 1. Соединяем дизъюнкции конъюнкцией.'}</p>}
    <p className="set-line">Наборы со значением {target} <MathText tex={rows.length ? '\\{' + rows.join(', ') + '\\}' : '\\varnothing'} /></p>
    {answer
      ? <Answer name={canonName(form)} cubes={cubes} size={solution.size} form={form} />
      : <Formula cubes={cubes} form={form} size={solution.size} prefix="f =" />}
  </>
}

function Choice({ cover, value, onChange }: { cover: Cover; value: number; onChange: (choice: number) => void }) {
  if (cover.options.length < 2) return null
  return <>
    <label className="cover-choice no-print" data-copy-skip="true">
      <span>Минимальное покрытие</span>
      <select value={value} onChange={event => onChange(Number(event.target.value))}>
        {cover.options.map((_, i) => <option key={i} value={i}>Вариант {i + 1} из {cover.options.length}</option>)}
      </select>
    </label>
    <p className="print-only">Покрытие {value + 1} из {cover.options.length}</p>
  </>
}

function MapSolution({ solution, form, teaching }: { solution: Solution; form: Form; teaching: boolean }) {
  const { k, kCover, rows } = solution[form]
  const [choice, setChoice] = useState(0)
  if (!k || !kCover) return null
  const groups = kCover.options[choice].map(i => k.groups[i])
  const { size, values } = solution
  return <>
    <div className="set-conversion">
      <span>Наборы со значением {targetFor(form)}</span>
      <div className="set-codes">{rows.length ? rows.map(row => <MathText key={row}
        tex={row + '_{10} = ' + bitString(row, size) + '_{2}'} />) : <MathText tex="\varnothing" />}</div>
    </div>
    {teaching && <p className="explain">Расположим наборы в коде Грея. Соседние клетки отличаются одним разрядом, в том числе по обе стороны каждой границы. Выбираем минимальное покрытие прямоугольниками из 1, 2, 4, 8 или 16 одинаковых значений.</p>}
    <Choice cover={kCover} value={choice} onChange={setChoice} />
    <figure className="karnaugh-figure">
      <KarnaughMap size={size} values={values} form={form} grid={k.grid} groups={groups} />
      <figcaption>{groups.length
        ? <>Карта Карно. Области со значением {targetFor(form)}.</>
        : <>Карта Карно. Наборов со значением {targetFor(form)} нет.</>}</figcaption>
    </figure>
    {groups.length > 0 && <div className="region-list">
      {groups.map((group, i) => <div className={'region ink-' + (i % 6)} key={cubeKey(group.cube)}>
        <span className="region-name"><MathText tex={identifier('S', i)} /></span>
        <MathText tex={'\\{' + groupCells(k.grid, group).sort((a, b) => a - b).join(', ') + '\\}'} />
        <span className="region-arrow" aria-hidden="true">→</span>
        <MathText tex={termTex(group.cube, size, form)} />
      </div>)}
    </div>}
    {teaching && <><p className="explain">{form === 'dnf'
      ? 'Для каждой области выписываем конъюнкцию тех переменных, которые сохраняют значение во всех её клетках. Переменную со значением 0 записываем с чертой.'
      : 'Для каждой области выписываем дизъюнкцию тех переменных, которые сохраняют значение во всех её клетках. Переменную со значением 1 записываем с чертой.'}</p>
      {groups.length > 0 && <div className="region-list derived-regions">{groups.map(({ cube }, i) => {
        const fixed = range(size).flatMap(j => {
          const bit = 1 << (size - j - 1)
          return cube.free & bit ? [] : [variable(j + 1) + '=' + Number(Boolean(cube.bits & bit))]
        })
        return <p key={i}><MathText tex={identifier('S', i)} /> {fixed.length
          ? <MathText tex={'\\colon\\; ' + fixed.join(',\\; ')} />
          : '— все переменные меняются'}</p>
      })}</div>}
      <p className="explain">Покрытие содержит {kCover.terms} членов и {kCover.literals} литералов.</p>
    </>}
    <Answer name={'М' + normalName(form)} cubes={groups.map(group => group.cube)} size={size} form={form} />
  </>
}

const dash = [undefined, undefined, '5 3', '1 3', undefined, '6 3 1 3']
function Underline({ pair }: { pair: number }) {
  const style = pair % 6
  return <span className={'mark-row ink-' + style}>
    <svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none">
      {style === 4
        ? <path d="M0 5 Q6.25 0 12.5 5T25 5T37.5 5T50 5T62.5 5T75 5T87.5 5T100 5" />
        : <path d={style === 1 ? 'M0 2H100M0 6H100' : 'M0 4H100'} strokeDasharray={dash[style]} />}
    </svg>
    <small>{pair + 1}</small>
  </span>
}

function MarkedTerms({ round, size, form }: { round: Round; size: Size; form: Form }) {
  const pairIds = new Map<string, number[]>()
  round.pairs.forEach((pair, index) => {
    for (const cube of [pair.left, pair.right]) {
      const key = cubeKey(cube)
      pairIds.set(key, [...(pairIds.get(key) ?? []), index])
    }
  })
  return <div className="formula marked-formula">
    <MathText tex="f =" className="formula-prefix" />
    {[...round.carried, ...round.active].map((cube, i) => <span className="formula-term" key={cubeKey(cube)}>
      {form === 'dnf' && i > 0 && <MathText tex="\lor" className="formula-join" />}
      <span className="marked-term">
        <MathText tex={termTex(cube, size, form)} />
        {pairIds.get(cubeKey(cube))?.map(id => <Underline key={id} pair={id} />)}
      </span>
    </span>)}
  </div>
}

function Gluing({ rounds, form, size, teaching }: { rounds: Round[]; form: Form; size: Size; teaching: boolean }) {
  const hasPairs = rounds.some(round => round.pairs.length > 0)
  return <>
    {teaching && hasPairs && <p className="explain">
      Члены с одинаковой линией и номером отличаются знаком ровно одного литерала. Склеиваем их и поглощаем исходные члены. Несклеенные члены переносим в сокращённую форму.
    </p>}
    {hasPairs && <div className="formula gluing-rules">{(form === 'dnf'
      ? ['ab \\lor a\\overline{b}=a', 'a \\lor ab=a']
      : ['(a\\lor b)(a\\lor\\overline{b})=a', 'a(a\\lor b)=a']).map(rule => <MathText key={rule} tex={rule} />)}</div>}
    {rounds.filter(round => round.pairs.length > 0).map((round, i) => <Step title={'Склеивание ' + (i + 1)} key={i}>
      <MarkedTerms round={round} size={size} form={form} />
      <div className="pair-list">{round.pairs.map((pair, j) => <div className="pair-equation" key={j}>
        <span className={'pair-number ink-' + (j % 6)}>{j + 1}</span><MathText tex={glueTex(pair, size, form)} />
      </div>)}</div>
      <div className="absorption">
        <h5>После поглощения</h5>
        <Formula cubes={[...round.carried, ...round.retained, ...round.next]} size={size} form={form} prefix="f =" />
      </div>
    </Step>)}
    <p className="set-line">{hasPairs ? 'Дальнейшие склеивания невозможны.' : 'Склеиваемых пар нет.'}</p>
  </>
}

function Matrix({ size, form, primes, rows, cover, selected }: {
  size: Size; form: Form; primes: Cube[]; rows: number[]; cover: Cover; selected: number[]
}) {
  const columns = rows.map((row, i) => ({ row, hits: cover.columns[i] }))
  const tables = range(Math.ceil(columns.length / 6)).map(i => columns.slice(i * 6, i * 6 + 6))
  return <>{tables.map((table, i) => <div className="table-scroll matrix-scroll" key={i} tabIndex={0} role="region" aria-label={'Импликантная матрица, часть ' + (i + 1)}>
    <table className="math-table matrix-table">
      <caption className="sr-only">Импликантная матрица{tables.length > 1 ? ', часть ' + (i + 1) : ''}</caption>
      <thead><tr>
        <th className="diagonal" scope="col">
          <svg aria-hidden="true" viewBox="0 0 100 54" preserveAspectRatio="none"><path d="M0 0L100 54" /></svg>
          <span>{form === 'dnf' ? 'Конъюнкции' : 'Дизъюнкции'}</span><span>Импликанты</span>
        </th>
        {table.map(({ row, hits }) => <th key={row} scope="col" className={hits.length === 1 ? 'essential-column' : ''}>
          <MathText tex={termTex(cubeForRow(row), size, form)} />
          <small>№ {row}</small>
        </th>)}
      </tr></thead>
      <tbody>{primes.map((cube, index) => {
        const essential = cover.essentials.includes(index)
        const used = selected.includes(index)
        return <tr key={cubeKey(cube)} className={essential ? 'essential-row' : used ? 'used-row' : ''}>
          <th scope="row"><MathText tex={identifier('I', index) + ' = ' + termTex(cube, size, form)} />
            {essential && <span className="sr-only">, существенная</span>}</th>
          {table.map(({ row, hits }) => <td className={hits.length === 1 && hits[0] === index ? 'sole-star' : ''} key={row}>
            {hits.includes(index) ? '*' : ''}
          </td>)}
        </tr>
      })}</tbody>
    </table>
  </div>)}</>
}

function QuineSolution({ solution, form, teaching, reduced }: { solution: Solution; form: Form; teaching: boolean; reduced: boolean }) {
  const { q, qCover, rows } = solution[form]
  const [choice, setChoice] = useState(0)
  if (!q || !qCover) return null
  const { size } = solution
  const selected = qCover.options[choice]
  const names = (indices: number[]) => indices.length ? indices.map(index => identifier('I', index)).join(',\\; ') : '\\varnothing'
  return <>
    <Step title={canonName(form)}><Canonical solution={solution} form={form} teaching={teaching} /></Step>
    <Gluing rounds={q.rounds} size={size} form={form} teaching={teaching} />
    {reduced ? <Answer name={normalName(form)} cubes={q.primes} size={size} form={form} /> : <>
      <Step title={'Сокращённая ' + normalName(form)}>
        <Formula cubes={q.primes} size={size} form={form} prefix="f =" />
      </Step>
      <Step title="Импликантная матрица">
        {teaching && <p className="explain">Звёздочка означает, что простая импликанта строки покрывает исходный член столбца. Строка с единственной звёздочкой в некотором столбце обязательна для любого покрытия.</p>}
        {rows.length ? <Matrix size={size} form={form} primes={q.primes} rows={rows} cover={qCover} selected={selected} />
          : <p className="set-line">Исходных членов нет, матрица пуста.</p>}
        <div className="coverage-facts">
          <p>Существенные импликанты <MathText tex={names(qCover.essentials)} /></p>
          <p>Оставшиеся столбцы <MathText tex={qCover.remaining.length ? '\\{' + qCover.remaining.join(', ') + '\\}' : '\\varnothing'} /></p>
        </div>
      </Step>
      <Step title="Минимальное покрытие">
        {qCover.remaining.length > 0 && <>
          {teaching && <p className="explain">Для каждого оставшегося столбца нужно взять хотя бы одну из указанных импликант. Сравним покрытия по числу членов, затем по суммарному числу литералов.</p>}
          <div className="formula coverage-expression">
            {qCover.remaining.map((row, i) => <MathText key={row}
              tex={(i > 0 ? '\\cdot\\;' : '') + '(' + qCover.columns[rows.indexOf(row)].map(index => identifier('I', index)).join(' \\lor ') + ')'} />)}
          </div>
        </>}
        <Choice cover={qCover} value={choice} onChange={setChoice} />
        <div className="coverage-facts"><p>Выбранные импликанты <MathText tex={names(selected)} /></p>
          <p>{qCover.terms} членов · {qCover.literals} литералов</p></div>
      </Step>
      <Answer name={'М' + normalName(form)} cubes={selected.map(index => q.primes[index])} size={size} form={form} />
    </>}
  </>
}

function Result({ id, solution, teaching }: { id: ResultId; solution: Solution; teaching: boolean }) {
  const form: Form = id.endsWith('cnf') ? 'cnf' : 'dnf'
  if (id === 'table') return <TruthTable solution={solution} teaching={teaching} />
  if (id.startsWith('k-')) return <MapSolution solution={solution} form={form} teaching={teaching} />
  if (id.startsWith('s')) return <Canonical solution={solution} form={form} teaching={teaching} answer />
  return <QuineSolution solution={solution} form={form} teaching={teaching} reduced={!id.startsWith('q-')} />
}

export function SolutionContent({ solution, teaching }: { solution: Solution; teaching: boolean }) {
  const ordered = (Object.keys(resultNames) as ResultId[]).filter(id => solution.results.includes(id))
  return <div className="solution-content">
    <div className="condition">
      <div className="condition-label">Условие задачи</div>
      <MathText tex={solution.condition} />
      {Boolean(solution.outline?.steps.length) && <div className="formula expression-definitions">
        {solution.outline?.steps.map(({ label, tex }) => <MathText key={label} tex={label + ' = ' + tex} />)}
      </div>}
      <p className="print-only">Найти {ordered.map(id => resultNames[id]).join(', ')}.</p>
    </div>
    {solution.conversion && <Step title="Переход к вектору значений">
      <MathText tex={solution.conversion} />
      {teaching && <p className="explain">Дополняем двоичную запись ведущими нулями до длины таблицы. Старший разряд соответствует первой строке.</p>}
    </Step>}
    {solution.tree && !ordered.includes('table') && <Step title="Вычисление значений функции">
      <TruthTable solution={solution} teaching={teaching} />
    </Step>}
    {ordered.map(id => <section className="result-section" key={id} aria-label={resultNames[id]}>
      <h3>{resultNames[id]}</h3>
      <Result id={id} solution={solution} teaching={teaching} />
    </section>)}
    <div className="verification"><Icon name="check" size={16} /> {ordered.some(id => id !== 'table')
      ? 'Эквивалентность проверена на всех ' + solution.values.length + ' наборах'
      : 'Вычислены все ' + solution.values.length + ' наборов'}</div>
  </div>
}

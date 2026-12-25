import katex from 'katex'
import { memo } from 'react'
import type { Cube, Form } from './logic.ts'
import type { Size } from './expression.ts'
import { termTex } from './logic.ts'

const subs = '₀₁₂₃₄₅₆₇₈₉'
const operators: Record<string, string> = {
  land: '∧', lor: '∨', oplus: '⊕', to: '→', leftrightarrow: '↔',
  uparrow: '↑', downarrow: '↓', varnothing: '∅', colon: ':', cdot: '·',
  ldots: '…', quad: ' ', bigl: '', bigr: '', big: '',
}

export function plainMath(tex: string): string {
  let text = tex
    .replace(/_\{(\d+)\}/g, (_, digits: string) => [...digits].map(digit => subs[Number(digit)]).join(''))
    .replace(/_\d/g, match => subs[Number(match[1])])
    .replace(/\\overline\{(x)([₀-₉]+)\}/g, '$1\u0305$2')
  while (/\\overline\{[^{}]+\}/.test(text)) text = text.replace(/\\overline\{([^{}]+)\}/g, '¬($1)')
  return text.replace(/\\([a-z]+)\s*/g, (_, command: string) => operators[command] ?? command)
    .replace(/\\[;,!]/g, ' ')
    .replace(/[{}]/g, '')
}

export const MathText = memo(function MathText({ tex, className = '' }: { tex: string; className?: string }) {
  return <span className={'math ' + className} data-copy={plainMath(tex)}
    dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: true, trust: false }) }} />
})

export function Formula({ cubes, form, size, prefix }: { cubes: Cube[]; form: Form; size: Size; prefix?: string }) {
  const constant = cubes.some(cube => cube.free === (1 << size) - 1) ? (form === 'dnf' ? '1' : '0') : undefined
  const terms = constant ? [constant] : cubes.length ? cubes.map(cube => termTex(cube, size, form)) : [form === 'dnf' ? '0' : '1']
  return <div className="formula">
    {prefix && <MathText tex={prefix} className="formula-prefix" />}
    {terms.map((tex, i) => <span className="formula-term" key={i}>
      {form === 'dnf' && i > 0 && <MathText tex="\lor" className="formula-join" />}
      <MathText tex={tex} />
    </span>)}
  </div>
}

import { describe, expect, it } from 'vitest'
import type { Schema } from '../../src/core/types.js'
import { parse } from '../../src/read/parse.js'
import { build } from '../../src/write/build.js'
import type { BuildResult } from '../../src/write/types.js'

/** build の Result から成功時のバイト列を取り出す（失敗は即 throw してテストを落とす） */
async function buildOk(result: Promise<BuildResult>): Promise<Uint8Array> {
  const r = await result
  if (!r.ok) throw new Error(`build 失敗: ${r.error.code} ${r.error.message}`)
  return r.data
}

describe('build → parse ラウンドトリップ（スキーマ無し）', () => {
  it('文字列・数値・真偽・日付を書いて読み戻せる', async () => {
    const rows = [
      { 名前: '田中太郎', 年齢: 30, 在籍: true, 入社日: new Date(2020, 0, 15) },
      { 名前: '鈴木花子', 年齢: 25, 在籍: false, 入社日: new Date(2021, 5, 1) },
    ]
    const bytes = await buildOk(build(rows))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.data).toHaveLength(2)
    expect(result.data[0]).toMatchObject({ 名前: '田中太郎', 年齢: 30, 在籍: true })
    const hire = result.data[0]?.入社日
    expect(hire).toBeInstanceOf(Date)
    expect((hire as Date).getFullYear()).toBe(2020)
    expect((hire as Date).getMonth()).toBe(0)
    expect((hire as Date).getDate()).toBe(15)
  })

  it('utc:true で UTC 基準の日付を往復できる', async () => {
    const hire = new Date(Date.UTC(2020, 0, 15))
    const bytes = await buildOk(build([{ 入社日: hire }], { options: { utc: true } }))
    const result = await parse(bytes, { options: { utc: true } })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const back = result.data[0]?.入社日
    expect(back).toBeInstanceOf(Date)
    expect((back as Date).getTime()).toBe(hire.getTime())
    expect((back as Date).toISOString()).toBe('2020-01-15T00:00:00.000Z')
  })

  it('列順は最初に現れたキー順になる', async () => {
    const bytes = await buildOk(build([{ b: 1, a: 2 }]))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(Object.keys(result.data[0] ?? {})).toEqual(['b', 'a'])
  })

  it.each(['a\r\nb', 'a\rb', 'a\nb'])('改行を含む文字列%jのとき同じ値を読み戻す', async (text) => {
    const result = await parse(await buildOk(build([{ 値: text }])))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data[0]?.値).toBe(text)
  })

  it.each(['_x0041_', '_x005F_x0041_', '_x000D_', '_x0041_x0042_', '_xZZZZ_'])(
    '特殊文字表記に見える文字列%jのとき同じ値を読み戻す',
    async (text) => {
      const result = await parse(await buildOk(build([{ 値: text }])))
      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.data[0]?.値).toBe(text)
    },
  )

  it('null セルは空として読み戻る', async () => {
    const bytes = await buildOk(build([{ 名前: '佐藤', メモ: null }]))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data[0]?.メモ ?? null).toBeNull()
  })
})

describe('build → parse ラウンドトリップ（スキーマ）', () => {
  const schema = {
    名前: { prop: 'name', type: 'string', required: true },
    年齢: { prop: 'age', type: 'number' },
    入社日: { prop: 'hireDate', type: 'date' },
  } satisfies Schema

  it('スキーマで書いてスキーマで読み戻すと型が保たれる', async () => {
    const bytes = await buildOk(
      build([{ name: '山田', age: 42, hireDate: new Date(2019, 2, 10) }], { schema }),
    )
    const result = await parse(bytes, { schema })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.errors).toHaveLength(0)
    expect(result.data[0]?.name).toBe('山田')
    expect(result.data[0]?.age).toBe(42)
    expect(result.data[0]?.hireDate).toBeInstanceOf(Date)
  })

  it('prop が重複するスキーマは ok:false（invalid-option）を返す（同じソース値の複製を防ぐ）', async () => {
    const dup = {
      氏名: { prop: 'name', type: 'string' },
      名前: { prop: 'name', type: 'string' },
    } satisfies Schema
    const result = await build([{ name: '山田' }], { schema: dup })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('invalid-option')
    expect(result.error.message).toMatch(/Duplicate schema prop/)
  })
})

describe('build オプション', () => {
  it('style:false でも有効な xlsx として読み戻せる', async () => {
    const bytes = await buildOk(build([{ x: 'a' }], { options: { style: false } }))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
  })

  it('sheetName を指定したシートから読める', async () => {
    const bytes = await buildOk(build([{ x: 'a' }], { options: { sheetName: '社員一覧' } }))
    const result = await parse(bytes, { options: { sheet: '社員一覧' } })
    expect(result.ok).toBe(true)
  })

  it('前後の空白を含む文字列が保持される', async () => {
    const bytes = await buildOk(build([{ s: '  spaced  ' }]))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data[0]?.s).toBe('  spaced  ')
  })

  it('Cell 外の値（bigint・オブジェクト）は String 化され crash しない', async () => {
    // 型上は Cell だが、untyped な JS 呼び出しで Cell 外が混じっても落ちないこと
    const rows = [{ id: 90071992547409921n, meta: { a: 1 } }] as unknown as Parameters<
      typeof build
    >[0]
    const bytes = await buildOk(build(rows))
    const result = await parse(bytes)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data[0]?.id).toBe('90071992547409921')
    expect(result.data[0]?.meta).toBe('[object Object]')
  })
})

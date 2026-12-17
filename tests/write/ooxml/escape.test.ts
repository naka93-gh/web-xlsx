import { describe, expect, it } from 'vitest'
import { escapeAttr, escapeCellText, escapeText } from '../../../src/write/ooxml/escape.js'

describe('escapeText（テキストノード用）', () => {
  it('& < > と CR を実体化する', () => {
    expect(escapeText('a & b < c > d')).toBe('a &amp; b &lt; c &gt; d')
    expect(escapeText('x\ry')).toBe('x&#13;y')
  })

  it('& を最初に処理し二重エスケープしない', () => {
    expect(escapeText('&lt;')).toBe('&amp;lt;')
  })

  it('" はテキストでは実体化しない', () => {
    expect(escapeText('say "hi"')).toBe('say "hi"')
  })

  it('対象外の文字のときそのまま残す', () => {
    expect(escapeText('日本語 abc 123')).toBe('日本語 abc 123')
  })

  it('XML 禁止の制御文字を除去する', () => {
    expect(escapeText('a\x00b\x08c\x0bd\x0ce\x1ff')).toBe('abcdef')
    expect(escapeText('\x00\x01\x02')).toBe('')
  })

  it('tab/LF は許可文字なので残す（CR のみ実体化）', () => {
    expect(escapeText('a\tb\nc')).toBe('a\tb\nc')
  })

  it('非文字 U+FFFE / U+FFFF を除去する', () => {
    expect(escapeText('a\uFFFEb\uFFFFc')).toBe('abc')
  })

  it('不対サロゲートを除去し、有効なサロゲートペアは保持する', () => {
    // 単独の上位/下位サロゲート（XML 1.0 違反）は落とす
    expect(escapeText('a\uD800b')).toBe('ab') // 単独上位
    expect(escapeText('a\uDC00b')).toBe('ab') // 単独下位
    // 😀 = U+1F600 = ペア 😀。正規の文字なので残す
    expect(escapeText('x😀y')).toBe('x😀y')
  })
})

describe('escapeCellText', () => {
  it('特殊文字表記に見える並びのとき先頭のアンダースコアを置き換える', () => {
    expect(escapeCellText('a_x0041_b')).toBe('a_x005F_x0041_b')
  })

  it('禁止文字の除去で特殊文字表記に見える並びになるとき先頭のアンダースコアを置き換える', () => {
    expect(escapeCellText('_x00\x0041_')).toBe('_x005F_x0041_')
    expect(escapeCellText('_x00\uD80041_')).toBe('_x005F_x0041_')
  })

  it('特殊文字表記に見えないアンダースコアのとき変換せずに返却する', () => {
    expect(escapeCellText('snake_case _x41_')).toBe('snake_case _x41_')
  })

  it('& < > とCRを含むとき実体参照に変換する', () => {
    expect(escapeCellText('a&b\r')).toBe('a&amp;b&#13;')
  })
})

describe('escapeAttr（属性値用）', () => {
  it('テキスト用に加えて " も実体化する', () => {
    expect(escapeAttr('a "b" <c> & d')).toBe('a &quot;b&quot; &lt;c&gt; &amp; d')
  })
})

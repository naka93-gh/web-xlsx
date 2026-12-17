import { describe, expect, it } from 'vitest'
import { openZip } from '../../../src/read/io/zip.js'
import {
  openWorkbook,
  parseRels,
  parseWorkbookXml,
  selectSheet,
} from '../../../src/read/ooxml/workbook.js'
import { buildXlsx } from '../../helpers/zip.js'

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

describe('parseRels', () => {
  it('Relationship を取り出す', () => {
    const xml = `<Relationships>
      <Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>
      <Relationship Id="rId2" Type="${REL}/hyperlink" Target="http://x" TargetMode="External"/>
    </Relationships>`
    const rels = parseRels(xml)
    expect(rels).toHaveLength(2)
    expect(rels[0]).toEqual({
      id: 'rId1',
      type: `${REL}/officeDocument`,
      target: 'xl/workbook.xml',
    })
    expect(rels[1]?.mode).toBe('External')
  })
})

describe('parseWorkbookXml', () => {
  it('シートと date1904 を読む', () => {
    const xml = `<workbook><workbookPr date1904="1"/><sheets>
      <sheet name="A" sheetId="1" r:id="rId1"/>
      <sheet name="B" sheetId="2" r:id="rId2"/>
    </sheets></workbook>`
    const { sheets, date1904 } = parseWorkbookXml(xml)
    expect(date1904).toBe(true)
    expect(sheets).toEqual([
      { name: 'A', rid: 'rId1' },
      { name: 'B', rid: 'rId2' },
    ])
  })

  it('参照IDの接頭辞がr以外のとき参照IDを読み取る', () => {
    const xml = `<workbook><sheets><sheet name="A" sheetId="1" ns:id="rId3"/></sheets></workbook>`
    expect(parseWorkbookXml(xml).sheets).toEqual([{ name: 'A', rid: 'rId3' }])
  })

  it('r:idと別の:id属性があるときr:idを優先する', () => {
    const xml =
      '<workbook><sheets><sheet name="A" sheetId="1" foo:id="x" r:id="rId1"/></sheets></workbook>'
    expect(parseWorkbookXml(xml).sheets).toEqual([{ name: 'A', rid: 'rId1' }])
  })

  it('参照ID欠落のとき空文字列を返却する', () => {
    const xml = '<workbook><sheets><sheet name="A" sheetId="1"/></sheets></workbook>'
    expect(parseWorkbookXml(xml).sheets).toEqual([{ name: 'A', rid: '' }])
  })

  it('拡張情報にもworkbookPrがあるとき本体のdate1904を維持する', () => {
    const xml = `<workbook><workbookPr date1904="1"/><sheets/><extLst><ext>
      <x14:workbookPr defaultImageDpi="32767"/>
    </ext></extLst></workbook>`
    expect(parseWorkbookXml(xml).date1904).toBe(true)
  })

  it('date1904 が無いとき false を返す', () => {
    expect(parseWorkbookXml('<workbook><sheets/></workbook>').date1904).toBe(false)
  })
})

const files = () => ({
  '_rels/.rels': `<Relationships><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<workbook><workbookPr date1904="0"/><sheets>
    <sheet name="従業員" sheetId="1" r:id="rId1"/>
    <sheet name="部署" sheetId="2" r:id="rId2"/>
  </sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships>
    <Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>
    <Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/>
    <Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/>
    <Relationship Id="rId4" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>
  </Relationships>`,
})

describe('openWorkbook', () => {
  it('シートを実ファイルパスに解決し、共有文字列/スタイルも解決する', async () => {
    const wb = await openWorkbook(await openZip(await buildXlsx(files())))
    expect(wb.date1904).toBe(false)
    expect(wb.sheets).toEqual([
      { name: '従業員', path: 'xl/worksheets/sheet1.xml' },
      { name: '部署', path: 'xl/worksheets/sheet2.xml' },
    ])
    expect(wb.stylesPath).toBe('xl/styles.xml')
    expect(wb.sharedStringsPath).toBe('xl/sharedStrings.xml')
  })

  it('selectSheet: 既定で先頭・index・名前から選ぶ', async () => {
    const wb = await openWorkbook(await openZip(await buildXlsx(files())))
    expect(selectSheet(wb)?.name).toBe('従業員')
    expect(selectSheet(wb, 1)?.name).toBe('部署')
    expect(selectSheet(wb, '部署')?.path).toBe('xl/worksheets/sheet2.xml')
    expect(selectSheet(wb, '無い')).toBeUndefined()
  })
})

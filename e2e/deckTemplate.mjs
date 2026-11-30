// A synthetic PowerPoint template of the PI Review Meeting (PIR-110…PIR-118, PIR-158…PIR-160) for the unit tests and the
// E2E scenario: a master and a "Title Only" layout with a title, a slide-number and a footer placeholder; slide 1 the
// Title ({ScrumMaster} too), slide 2 the person divider (written for the Group divider: {GroupName} ({GroupShort})),
// slide 3 the Feature slide (placeholders, one split over two runs as PowerPoint often saves them, a Struggles box with
// its own fill, a table cell holding {Learnings}), slide 4 an extra slide that is ignored, slide 5 the closing slide
// ({OrgName} and {PI}), a notes slide and a section list. No company content: the real template is kept only in the private Storage repository.
import { zip } from '../src/xlsx.ts'

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = (list) => `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, extra = '']) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"${extra}/>`).join('')}</Relationships>`
const tree = (shapes) => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld>`
let id = 1
const run = (text, extra = '') => `<a:r><a:rPr lang="en-US" sz="1400"${extra}/><a:t>${text}</a:t></a:r>`
const para = (...runs) => `<a:p>${runs.join('')}</a:p>`
const box = (x, y, cx, cy, paragraphs, fill = '<a:noFill/>') => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Box ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.join('')}</p:txBody></p:sp>`
const ph = (type, idx, x, y, cx, cy, text = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="${type} ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${x == null ? '' : `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${para(run(text))}</p:txBody></p:sp>`
const slide = (shapes) => `${head}<p:sld ${NS}>${tree(shapes)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
const table = (cells) => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++id}" name="Table ${id}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="457200" y="5200000"/><a:ext cx="6000000" cy="600000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblGrid>${cells.map(() => '<a:gridCol w="3000000"/>').join('')}</a:tblGrid><a:tr h="300000">${cells.map((text) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(run(text))}</a:txBody><a:tcPr/></a:tc>`).join('')}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`

// options: slides — how many slides (default 5; 4: the extra slide is the closing slide); macro — a vbaProject.bin; chart — a chart on the Feature slide;
// doctype — a DOCTYPE in a part; unsafe — an entry named "../evil.xml"; unknown — an unknown placeholder on the Title.
export function syntheticDeckTemplate(options = {}) {
  id = 1
  const count = options.slides ?? 5
  const master = `${head}<p:sldMaster ${NS}>${tree(ph('title', 0, 457200, 300000, 11277600, 900000) + ph('sldNum', 12, 10000000, 6400000, 1700000, 300000) + ph('ftr', 11, 457200, 6400000, 5000000, 300000))}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`
  const layout = `${head}<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(ph('title', 0) + ph('sldNum', 12) + ph('ftr', 11))}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
  const titleSlide = slide(box(457200, 1500000, 11277600, 1200000, [para(run('{PITitle}', ' b="1"'))]) + box(457200, 2900000, 11277600, 600000, [para(run(`{OrgName} · QMS {QMS}${options.unknown === false ? '' : ' · {Mystery}'}`))]) + box(457200, 3600000, 11277600, 600000, [para(run('Author: {Author} · Dept: {Dept} · {Date}'))]) + box(457200, 4300000, 11277600, 600000, [para(run('Scrum Master {ScrumMaster}'))]))
  const groupSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Group {GroupName} ({GroupShort})'))]) + box(457200, 2600000, 11277600, 600000, [para(run('In the PI {InThePI} · Created {Created} · Closed {Closed} · Carried forward {CarriedForward}'))]) + box(457200, 6300000, 3000000, 300000, [para(run('{SlideNo} of {SlideCount}'))]) + '<p:pic><p:nvPicPr><p:cNvPr id="90" name="Logo"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>')
  const featureSlide = slide(ph('title', 0, null, null, null, null, '#{FeatureId} {FeatureTitle}')
    + box(457200, 1300000, 11277600, 500000, [para(run('{Epic} · {AssignedTo} · {State} · PO {ProductOwner}'))])
    + box(457200, 1900000, 5500000, 2000000, [para(run('{Learn'), run('ings}'))])
    + box(6200000, 1900000, 5500000, 2000000, [para(run('{Struggles}'))], '<a:solidFill><a:srgbClr val="FFEE00"/></a:solidFill>')
    + box(457200, 4000000, 11277600, 500000, [para(run('Move: {MoveToNextPI} · {ReviewMode} · {Remarks} · {Team} · {ReviewedBy} · {GroupName}'))])
    + table(['Learnings', '{Learnings}']))
  const extraSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Ignored extra slide'))]))
  const closingSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Thank you · {OrgName} · {PI}'))]))
  const slides = [titleSlide, groupSlide, featureSlide, extraSlide, closingSlide].slice(0, count)
  const featureRels = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(options.chart ? [['rId3', 'chart', '../charts/chart1.xml']] : [])]
  const slideRels = [[['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId9', 'notesSlide', '../notesSlides/notesSlide1.xml']], [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', '../media/image1.png']], featureRels, [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']], [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]]
  const types = `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation${options.macro ? '.macroEnabled' : ''}.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>${slides.map((_, at) => `<Override PartName="/ppt/slides/slide${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`
  const sections = `<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p14:section name="Default" id="{00000000-0000-0000-0000-000000000001}"><p14:sldIdLst>${slides.map((_, at) => `<p14:sldId id="${256 + at}"/>`).join('')}</p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst>`
  const files = [
    ['[Content_Types].xml', types],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])],
    ['ppt/presentation.xml', `${head}${options.doctype ? '<!DOCTYPE p:presentation [<!ENTITY x "y">]>' : ''}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, at) => `<p:sldId id="${256 + at}" r:id="rId${at + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>${sections}</p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, at) => [`rId${at + 2}`, 'slide', `slides/slide${at + 1}.xml`])])],
    ['ppt/slideMasters/slideMaster1.xml', master],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', layout],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
    ...slides.flatMap((xml, at) => [[`ppt/slides/slide${at + 1}.xml`, xml], [`ppt/slides/_rels/slide${at + 1}.xml.rels`, rels(slideRels[at])]]),
    ['ppt/notesSlides/notesSlide1.xml', `${head}<p:notes ${NS}>${tree('')}</p:notes>`],
    ['ppt/media/image1.png', 'synthetic picture'],
    ['docProps/core.xml', '<cp:coreProperties><dc:creator>Template Author</dc:creator><cp:lastModifiedBy>Someone</cp:lastModifiedBy></cp:coreProperties>'],
    ...(options.macro ? [['ppt/vbaProject.bin', 'macro']] : []),
    ...(options.unsafe ? [['../evil.xml', '<x/>']] : []),
    ...(options.chart ? [['ppt/charts/chart1.xml', '<c:chartSpace/>']] : []),
  ]
  return zip(files)
}

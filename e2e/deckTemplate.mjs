// A synthetic PowerPoint template of the PI Review Meeting (PIR-110…PIR-118, PIR-158…PIR-160) for the unit tests and the
// E2E scenario: a master and a "Title Only" layout with a title, a slide-number and a footer placeholder; slide 1 the
// Title ({ScrumMaster} too), slide 2 the person divider (written for the Group divider: {GroupName} ({GroupShort})),
// slide 3 the Feature slide (placeholders, one split over two runs as PowerPoint often saves them, a Struggles box with
// its own fill, a table cell holding {Learnings}), slide 4 an extra slide that is ignored, slide 5 the closing slide
// ({OrgName} and {PI}), a notes slide and a section list. No company content: the real template is kept only in the private Storage repository.
import { zipBytes } from '../src/xlsx.ts'

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = (list) => `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, extra = '']) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"${extra}/>`).join('')}</Relationships>`
const tree = (shapes, bg = '') => `<p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld>`
let id = 1
const run = (text, extra = '') => `<a:r><a:rPr lang="en-US" sz="1400"${extra}/><a:t>${text}</a:t></a:r>`
const para = (...runs) => `<a:p>${runs.join('')}</a:p>`
const box = (x, y, cx, cy, paragraphs, fill = '<a:noFill/>') => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Box ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.join('')}</p:txBody></p:sp>`
const bodyPh = (idx, xfrm, bodyPr, levels) => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Body ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="${idx}"/></p:nvPr></p:nvSpPr><p:spPr>${xfrm}</p:spPr><p:txBody>${bodyPr}<a:lstStyle>${levels}</a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>Prompt text</a:t></a:r></a:p></p:txBody></p:sp>`
const ph = (type, idx, x, y, cx, cy, text = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="${type} ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${x == null ? '' : `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${para(run(text))}</p:txBody></p:sp>`
const slide = (shapes, bg = '') => `${head}<p:sld ${NS}>${tree(shapes, bg)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
const table = (cells) => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++id}" name="Table ${id}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="457200" y="5200000"/><a:ext cx="6000000" cy="600000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblGrid>${cells.map(() => '<a:gridCol w="3000000"/>').join('')}</a:tblGrid><a:tr h="300000">${cells.map((text) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(run(text))}</a:txBody><a:tcPr/></a:tc>`).join('')}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`

// navy — the team template's Feature slide as drawn in a real deck: navy rectangles in a column on the left, a navy box of
// fixed text in the theme's light colour (bg1, through the colour map), a navy rectangle with a separate text box on top
// that has no fill and no colour of its own ("Next steps"), and a navy table: its first row coloured by the theme
// ("Owner", {AssignedTo}), its second row without a colour of its own, as a dark table style would show it ("Due", {State}).
const navyFill = '<a:solidFill><a:schemeClr val="tx2"/></a:solidFill>'
const lightRun = (text) => `<a:r><a:rPr lang="en-US" sz="1400" b="1" dirty="0"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:rPr><a:t>${text}</a:t></a:r>`
const navyCell = (content) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(content)}</a:txBody><a:tcPr>${navyFill}</a:tcPr></a:tc>`
const navyParts = () => [0, 1, 2].map((at) => box(0, 1300000 + at * 1000000, 300000, 800000, [], navyFill)).join('')
  + box(9000000, 4700000, 2700000, 900000, [para(lightRun('Status board'))], navyFill)
  + box(6600000, 4700000, 2200000, 900000, [], navyFill) + box(6700000, 4800000, 2000000, 600000, [para(run('Next steps'))])
  + `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++id}" name="Table ${id}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="6600000" y="5700000"/><a:ext cx="5000000" cy="600000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid><a:gridCol w="2000000"/><a:gridCol w="3000000"/></a:tblGrid><a:tr h="300000">${navyCell(lightRun('Owner'))}${navyCell(lightRun('{AssignedTo}'))}</a:tr><a:tr h="300000">${navyCell(run('Due'))}${navyCell(run('{State}'))}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`

// options: slides — how many slides (default 5; 4: the extra slide is the closing slide); macro — a vbaProject.bin; chart — a chart on the Feature slide;
// doctype — a DOCTYPE in a part; unsafe — an entry named "../evil.xml"; unknown — an unknown placeholder on the Title;
// navy — see navyParts; look — PIR-167…PIR-170: a theme (colours, Georgia / Verdana), the master's own background colour, accent bar and text
// styles, a picture background on slide 1, a gradient on slide 2 (slide 3 inherits the master's), a solid closing
// background, real PNG pictures and a footer box styled by the master.
// PM-30 (one fault each): macroType — only the macro-enabled content type; vba — only a vbaProject.bin; activeX — an
// ActiveX part; potx — the content type of a template (.potx); ole — an embedded object on the Feature slide; smartArt —
// SmartArt on the Feature slide; webImage — a picture on the web on the Feature slide; manyParts — more than 2,000 parts.
// PM-52: extLinks — a picture linked on the web on the master, a linked (OLE) object on the layout, a linked video on the
// closing slide and a hyperlink in the text of the Feature slide (all to synthetic addresses). PM-17: hidden — the three
// layout slides and the closing slide hidden (show="0"). PM-40: comments — a comment-author list naming a person.
// featureTexts — PIR-196, PIR-197: a box on the Feature slide with {FeatureDescription}, {DefinitionOfDone},
// {ExpectedStatusAtPIClosure} and {ReasonForNotCompletingFeature}, one paragraph each.
// A 1 × 1 PNG and a theme of synthetic colours and fonts (PIR-167…PIR-170).
export const tinyPng = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (char) => char.charCodeAt(0))
const syntheticTheme = `${head}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Synthetic"><a:themeElements><a:clrScheme name="Synthetic"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3864"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="8B1E3F"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Synthetic"><a:majorFont><a:latin typeface="Georgia"/></a:majorFont><a:minorFont><a:latin typeface="Verdana"/></a:minorFont></a:fontScheme><a:fmtScheme name="Synthetic"><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`
export function syntheticDeckTemplate(options = {}) {
  id = 1
  const count = options.slides ?? 5
  const look = Boolean(options.look)
  const lookBar = look ? `<p:sp><p:nvSpPr><p:cNvPr id="80" name="Accent bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="190500" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr></p:sp>` : ''
  const masterBg = look ? '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="F4F1EA"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' : ''
  const txStyles = look ? '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" b="1"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1100"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles>' : ''
  const ext = options.extLinks
  const linkedPicture = ext ? '<p:pic><p:nvPicPr><p:cNvPr id="95" name="Linked logo"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:link="rId7"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>' : ''
  const linkedObject = ext ? '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="96" name="Linked sheet"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole"><p:oleObj r:id="rId5" progId="Excel.Sheet.12"><p:link updateAutomatic="1"/></p:oleObj></a:graphicData></a:graphic></p:graphicFrame>' : ''
  const linkedVideo = ext ? '<p:pic><p:nvPicPr><p:cNvPr id="97" name="Linked video"/><p:cNvPicPr/><p:nvPr><a:videoFile r:link="rId6"/></p:nvPr></p:nvPicPr><p:blipFill><a:blip/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>' : ''
  const hyperlink = ext ? box(457200, 4600000, 11277600, 300000, ['<a:p><a:r><a:rPr lang="en-US" sz="1400"><a:hlinkClick r:id="rId8"/></a:rPr><a:t>Team site</a:t></a:r></a:p>']) : ''
  const master = `${head}<p:sldMaster ${NS}>${tree(lookBar + linkedPicture + ph('title', 0, 457200, 300000, 11277600, 900000) + ph('sldNum', 12, 10000000, 6400000, 1700000, 300000) + ph('ftr', 11, 457200, 6400000, 5000000, 300000), masterBg)}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>${txStyles}</p:sldMaster>`
  // variant: one name or several joined by + (e.g. 'prefix+titleSizes'), applied in that order.
  const variants = (options.variant ?? '').split('+'), is = (name) => variants.includes(name)
  // PIR-190 inherited / titleSizes: body placeholders of the layout that the slides use without a position of their own
  // (titleSizes: idx 10, bottom-anchored, its list style 48 pt — the size a run without its own takes).
  const layoutBodies = (is('inherited') ? bodyPh(13, '<a:xfrm><a:off x="457200" y="4600000"/><a:ext cx="11277600" cy="500000"/></a:xfrm>', '<a:bodyPr/>', '') : '')
    + (is('titleSizes') ? bodyPh(10, '<a:xfrm><a:off x="457200" y="1500000"/><a:ext cx="11277600" cy="1300000"/></a:xfrm>', '<a:bodyPr anchor="b"/>', '<a:lvl1pPr marL="0" indent="0"><a:buNone/><a:defRPr sz="4800"/></a:lvl1pPr>') : '')
  const layout = `${head}<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(ph('title', 0) + ph('sldNum', 12) + ph('ftr', 11) + linkedObject + layoutBodies)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
  const titleBg = look ? '<p:bg><p:bgPr><a:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>' : ''
  // titleSizes (KB-233): the Title's PI line as a body placeholder without a position (the layout's idx 10), ONE paragraph of
  // a 20 pt run "Program Increment {PITitle}", a line break and a run without a size of its own (48 pt from the layout).
  const titleSizes = is('titleSizes') ? `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Text Placeholder ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="10"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2000" dirty="0"/><a:t>Program Increment {PITitle}</a:t></a:r><a:br><a:rPr lang="en-US" sz="2000" dirty="0"/></a:br><a:r><a:rPr lang="en-US" dirty="0"/><a:t>Synthetic Review Line</a:t></a:r></a:p></p:txBody></p:sp>` : ''
  const titleSlide = slide(titleSizes + box(457200, 1500000, 11277600, 1200000, [para(run('{PITitle}', ' b="1"'))]) + box(457200, 2900000, 11277600, 600000, [para(run(`{OrgName} · QMS {QMS}${options.unknown === false ? '' : ' · {Mystery}'}`))]) + box(457200, 3600000, 11277600, 600000, [para(run('Author: {Author} · Dept: {Dept} · {Date}'))]) + box(457200, 4300000, 11277600, 600000, [para(run('Scrum Master {ScrumMaster}'))]) + (look ? box(457200, 5000000, 11277600, 500000, [para(run('Quality &amp; Compliance · Fixed subtitle', ' i="1"'))]) : ''), titleBg)
  const groupSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Group {GroupName} ({GroupShort})'))]) + box(457200, 2600000, 11277600, 600000, [para(run('In the PI {InThePI} · Created {Created} · Closed {Closed} · Carried forward {CarriedForward}'))]) + box(457200, 6300000, 3000000, 300000, [para(run('{SlideNo} of {SlideCount}'))]) + '<p:pic><p:nvPicPr><p:cNvPr id="90" name="Logo"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>', look ? '<p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:schemeClr val="tx2"/></a:gs><a:gs pos="100000"><a:schemeClr val="accent1"/></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>' : '')
  // PIR-190 variants of the Feature slide: split — a bold label and {FeatureTitle} split over three runs marked by the spell
  // check (err="1"); groups — the facts line in a group in a group (scaled by the outer group); alternate — the facts line in
  // mc:AlternateContent (a Choice for p14 and the Fallback, both with the text); inherited — {Remarks} in a body
  // placeholder placed by the layout.
  const facts = box(is('groups') ? 228600 : 457200, is('groups') ? 650000 : 1300000, is('groups') ? 5638800 : 11277600, is('groups') ? 250000 : 500000, [para(run('{Epic} · {AssignedTo} · {State} · PO {ProductOwner}'))])
  const group = (inner, scale) => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${++id}" name="Group ${id}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="6858000"/><a:chOff x="0" y="0"/><a:chExt cx="${12192000 / scale}" cy="${6858000 / scale}"/></a:xfrm></p:grpSpPr>${inner}</p:grpSp>`
  const alternate = (inner) => `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p14">${inner}</mc:Choice><mc:Fallback>${inner}</mc:Fallback></mc:AlternateContent>`
  const factsShape = is('groups') ? group(group(facts, 1), 2) : is('alternate') ? alternate(facts) : facts
  const splitTitle = is('split') ? box(457200, 5900000, 11277600, 400000, [para(run('Feature title: ', ' b="1"'), run('{', ' err="1"'), run('FeatureTitle', ' err="1"'), run('}', ' err="1"'))]) : ''
  const inheritedBody = is('inherited') ? `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Body ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="13"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${para(run('Placed by the layout: {ReviewMode}'))}</p:txBody></p:sp>` : ''
  const featureSlide = slide(ph('title', 0, null, null, null, null, '#{FeatureId} {FeatureTitle}')
    + factsShape + splitTitle + inheritedBody
    + box(457200, 1900000, 5500000, 2000000, [para(run('{Learn'), run('ings}'))])
    + box(6200000, 1900000, 5500000, 2000000, [para(run('{Struggles}'))], '<a:solidFill><a:srgbClr val="FFEE00"/></a:solidFill>')
    + box(457200, 4000000, 11277600, 500000, [para(run('Move: {MoveToNextPI} · {ReviewMode} · {Remarks} · {Team} · {ReviewedBy} · {GroupName}'))])
    + table(['Learnings', '{Learnings}'])
    + hyperlink
    + (options.navy ? navyParts() : '')
    + (options.featureTexts ? box(457200, 4600000, 11277600, 500000, [para(run('Description: {FeatureDescription}')), para(run('DoD: {DefinitionOfDone}')), para(run('Expected status: {ExpectedStatusAtPIClosure}')), para(run('Reason: {ReasonForNotCompletingFeature}'))]) : ''))
  const extraSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Ignored extra slide'))]))
  const closingSlide = slide(box(457200, 1500000, 11277600, 900000, [para(run('Thank you · {OrgName} · {PI}'))]) + linkedVideo, look ? '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' : '')
  const hide = (xml, at) => options.hidden && at !== 3 ? xml.replace('<p:sld ', '<p:sld show="0" ') : xml
  const slides = [titleSlide, groupSlide, featureSlide, extraSlide, closingSlide].slice(0, count).map(hide)
  const external = ' TargetMode="External"'
  const featureRels = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(options.chart ? [['rId3', 'chart', '../charts/chart1.xml']] : []),
    ...(options.ole ? [['rId4', 'oleObject', '../embeddings/oleObject1.bin']] : []), ...(options.smartArt ? [['rId5', 'diagramData', '../diagrams/data1.xml']] : []),
    ...(options.webImage ? [['rId6', 'image', 'https://pictures.example.invalid/web.png', external]] : []), ...(ext ? [['rId8', 'hyperlink', 'https://team.example.invalid/site', external]] : [])]
  const slideRels = [[['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId9', 'notesSlide', '../notesSlides/notesSlide1.xml'], ...(look ? [['rId3', 'image', '../media/image2.png']] : [])], [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', '../media/image1.png']], featureRels, [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']], [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(ext ? [['rId6', 'video', 'https://media.example.invalid/clip.mp4', external]] : [])]]
  const types = `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.${options.potx ? 'template' : 'presentation'}${options.macro || options.macroType ? '.macroEnabled' : ''}.main+xml"/>${options.comments ? '<Override PartName="/ppt/commentAuthors.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.commentAuthors+xml"/>' : ''}<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>${slides.map((_, at) => `<Override PartName="/ppt/slides/slide${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`
  const sections = `<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p14:section name="Default" id="{00000000-0000-0000-0000-000000000001}"><p14:sldIdLst>${slides.map((_, at) => `<p14:sldId id="${256 + at}"/>`).join('')}</p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst>`
  const files = [
    ['[Content_Types].xml', types],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])],
    ['ppt/presentation.xml', `${head}${options.doctype ? '<!DOCTYPE p:presentation [<!ENTITY x "y">]>' : ''}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, at) => `<p:sldId id="${256 + at}" r:id="rId${at + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>${sections}</p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, at) => [`rId${at + 2}`, 'slide', `slides/slide${at + 1}.xml`]), ...(options.comments ? [['rId40', 'commentAuthors', 'commentAuthors.xml']] : [])])],
    ['ppt/slideMasters/slideMaster1.xml', master],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(look ? [['rId2', 'theme', '../theme/theme1.xml']] : []), ...(ext ? [['rId7', 'image', 'https://pictures.example.invalid/logo.png', external]] : [])])],
    ...(look ? [['ppt/theme/theme1.xml', syntheticTheme], ['ppt/media/image2.png', tinyPng]] : []),
    ['ppt/slideLayouts/slideLayout1.xml', layout],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml'], ...(ext ? [['rId5', 'oleObject', 'file:///C:/shared/linked.xlsx', external]] : [])])],
    ...slides.flatMap((xml, at) => [[`ppt/slides/slide${at + 1}.xml`, xml], [`ppt/slides/_rels/slide${at + 1}.xml.rels`, rels(slideRels[at])]]),
    ['ppt/notesSlides/notesSlide1.xml', `${head}<p:notes ${NS}>${tree('')}</p:notes>`],
    ['ppt/media/image1.png', look ? tinyPng : 'synthetic picture'],
    ['docProps/core.xml', '<cp:coreProperties><dc:creator>Template Author</dc:creator><cp:lastModifiedBy>Someone</cp:lastModifiedBy></cp:coreProperties>'],
    ...(options.macro || options.vba ? [['ppt/vbaProject.bin', 'macro']] : []),
    ...(options.activeX ? [['ppt/activeX/activeX1.xml', '<ax:ocx/>']] : []),
    ...(options.ole ? [['ppt/embeddings/oleObject1.bin', 'object']] : []),
    ...(options.smartArt ? [['ppt/diagrams/data1.xml', '<dgm:dataModel/>']] : []),
    ...(options.comments ? [['ppt/commentAuthors.xml', `${head}<p:cmAuthorLst ${NS}><p:cmAuthor id="1" name="Template Reviewer" initials="TR" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>`]] : []),
    ...(options.manyParts ? Array.from({ length: 2001 }, (_, at) => [`ppt/media/filler${at}.txt`, 'x']) : []),
    ...(options.unsafe ? [['../evil.xml', '<x/>']] : []),
    ...(options.chart ? [['ppt/charts/chart1.xml', '<c:chartSpace/>']] : []),
  ]
  const encoder = new TextEncoder()
  return zipBytes(variants.reduce((list, name) => spelled(name, list), files).map(([name, value]) => [name, typeof value === 'string' ? encoder.encode(value) : value]))
}
// PIR-190: the same template as other programs save it (the variants of the whole file): prefix — DrawingML as d:,
// PresentationML as pr:, relationships as rel: (and "a:" bound to another namespace); default — the text of every paragraph
// in the default namespace; strict — Strict Open XML (purl.oclc.org namespaces and relationship types, conformance="strict",
// a position in inches); attributes — spaces and new lines in the tags, single quotes, xml:space on a:t, pretty-printed
// slides; shuffled — the slide files named in reverse while presentation.xml keeps the order; emptyFeature — no text on slide 3.
const DML = 'http://schemas.openxmlformats.org/drawingml/2006/main'
function spelled(variant, files) {
  const xmlPart = (name) => /^ppt\/.*\.xml$/.test(name)
  const each = (change, test = xmlPart) => files.map(([name, value]) => [name, typeof value === 'string' && test(name) ? change(value, name) : value])
  if (variant === 'prefix') return each((xml) => xml.replace(/<(\/?)a:/g, '<$1d:').replace(/xmlns:a=/g, 'xmlns:d=').replace(/<(\/?)p:/g, '<$1pr:').replace(/xmlns:p=/g, 'xmlns:pr=').replace(/ r:(id|embed|link)=/g, ' rel:$1=').replace(/xmlns:r=/g, 'xmlns:rel=').replace(/(<pr:(?:sld|sldLayout|sldMaster|presentation) )/, '$1xmlns:a="urn:example:other" '))
  if (variant === 'default') return each((xml) => xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_, inner) => `<p xmlns="${DML}">${inner.replace(/<(\/?)a:/g, '<$1')}</p>`), (name) => /^ppt\/slides\/.*\.xml$/.test(name))
  if (variant === 'strict') return each((xml, name) => {
    const out = xml.replace(/http:\/\/schemas\.openxmlformats\.org\/drawingml\/2006\/main/g, 'http://purl.oclc.org/ooxml/drawingml/main').replace(/http:\/\/schemas\.openxmlformats\.org\/presentationml\/2006\/main/g, 'http://purl.oclc.org/ooxml/presentationml/main').replace(/http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships/g, 'http://purl.oclc.org/ooxml/officeDocument/relationships')
    return name === 'ppt/presentation.xml' ? out.replace('<p:presentation ', '<p:presentation conformance="strict" ') : out.replace(/<a:off x="457200" /g, '<a:off x="0.5in" ')
  }, (name) => /\.(xml|rels)$/.test(name) && name !== '[Content_Types].xml')
  if (variant === 'attributes') return each((xml) => xml.replace(/<a:p>/g, '<a:p\n  >').replace(/<a:r>/g, '<a:r >').replace(/<a:t>/g, '<a:t xml:space="preserve">').replace(/lang="en-US"/g, "lang = 'en-US'").replace(/></g, '>\n  <'), (name) => /^ppt\/slides\/.*\.xml$/.test(name))
  // emptyFeature: the Feature slide's shapes without any text (the Template check's notice).
  if (variant === 'emptyFeature') return each((xml) => xml.replace(/<a:t>[^<]*<\/a:t>/g, '<a:t></a:t>'), (name) => name === 'ppt/slides/slide3.xml')
  if (variant === 'shuffled') {
    const count = files.filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length
    const renamed = (text) => text.replace(/(slides\/(?:_rels\/)?slide)(\d+)\.xml/g, (_, path, at) => `${path}${count + 1 - Number(at)}.xml`)
    return files.map(([name, value]) => [renamed(name), typeof value === 'string' && (name === 'ppt/_rels/presentation.xml.rels' || name === '[Content_Types].xml') ? renamed(value) : value])
  }
  return files
}

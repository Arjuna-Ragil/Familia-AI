package docgen

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"html"
	"regexp"
	"strings"
)

type inlineStyle struct {
	bold   bool
	italic bool
	code   bool
}

type textRun struct {
	text  string
	style inlineStyle
}

var (
	htmlTagRe       = regexp.MustCompile(`(?is)</?(h[1-6]|p|br|hr|ul|ol|li|strong|b|em|i|code|pre|blockquote|table|thead|tbody|tr|th|td|div)[^>]*>`)
	orderedPrefixRe = regexp.MustCompile(`^\d+[.)]\s+`)
	linkRe          = regexp.MustCompile(`\[([^\]]+)\]\(([^)]+)\)`)
)

func xmlEscape(s string) string {
	var buf bytes.Buffer
	_ = xml.EscapeText(&buf, []byte(s))
	return buf.String()
}

// normalizeBasicHTML converts common HTML document snippets to Markdown so both HTML and Markdown inputs render cleanly.
func normalizeBasicHTML(input string) string {
	if !htmlTagRe.MatchString(input) {
		return input
	}

	s := strings.ReplaceAll(input, "\r\n", "\n")

	// Extract simple HTML tables before stripping general tags.
	tableRe := regexp.MustCompile(`(?is)<table[^>]*>(.*?)</table>`)
	trRe := regexp.MustCompile(`(?is)<tr[^>]*>(.*?)</tr>`)
	cellRe := regexp.MustCompile(`(?is)<t[hd][^>]*>(.*?)</t[hd]>`)

	s = tableRe.ReplaceAllStringFunc(s, func(tbl string) string {
		rows := trRe.FindAllStringSubmatch(tbl, -1)
		if len(rows) == 0 {
			return tbl
		}
		var sb strings.Builder
		sb.WriteString("\n")
		for rIdx, rowMatch := range rows {
			cells := cellRe.FindAllStringSubmatch(rowMatch[1], -1)
			if len(cells) == 0 {
				continue
			}
			sb.WriteString("|")
			for _, c := range cells {
				clean := strings.TrimSpace(htmlTagRe.ReplaceAllString(c[1], ""))
				clean = strings.ReplaceAll(clean, "\n", " ")
				sb.WriteString(" " + clean + " |")
			}
			sb.WriteString("\n")
			if rIdx == 0 {
				sb.WriteString("|")
				for range cells {
					sb.WriteString(" --- |")
				}
				sb.WriteString("\n")
			}
		}
		sb.WriteString("\n")
		return sb.String()
	})

	replacements := []struct {
		re  *regexp.Regexp
		rep string
	}{
		{regexp.MustCompile(`(?is)<h1[^>]*>(.*?)</h1>`), "\n# $1\n\n"},
		{regexp.MustCompile(`(?is)<h2[^>]*>(.*?)</h2>`), "\n## $1\n\n"},
		{regexp.MustCompile(`(?is)<h3[^>]*>(.*?)</h3>`), "\n### $1\n\n"},
		{regexp.MustCompile(`(?is)<h[4-6][^>]*>(.*?)</h[4-6]>`), "\n### $1\n\n"},
		{regexp.MustCompile(`(?is)<pre[^>]*><code[^>]*>(.*?)</code></pre>`), "\n```\n$1\n```\n\n"},
		{regexp.MustCompile(`(?is)<pre[^>]*>(.*?)</pre>`), "\n```\n$1\n```\n\n"},
		{regexp.MustCompile(`(?is)<(strong|b)[^>]*>(.*?)</(strong|b)>`), "**$2**"},
		{regexp.MustCompile(`(?is)<(em|i)[^>]*>(.*?)</(em|i)>`), "*$2*"},
		{regexp.MustCompile(`(?is)<code[^>]*>(.*?)</code>`), "`$1`"},
		{regexp.MustCompile(`(?is)<blockquote[^>]*>(.*?)</blockquote>`), "\n> $1\n\n"},
		{regexp.MustCompile(`(?is)<hr\s*/?>`), "\n---\n"},
		{regexp.MustCompile(`(?is)<br\s*/?>`), "\n"},
		{regexp.MustCompile(`(?is)<li[^>]*>(.*?)</li>`), "\n- $1"},
		{regexp.MustCompile(`(?is)</?(ul|ol|p|div|thead|tbody)[^>]*>`), "\n"},
	}

	for _, rule := range replacements {
		s = rule.re.ReplaceAllString(s, rule.rep)
	}
	s = htmlTagRe.ReplaceAllString(s, "")
	return html.UnescapeString(s)
}

func parseInlineRuns(text string) []textRun {
	// Normalize markdown links [label](url) -> label (url) so URLs remain visible without external rel complexity.
	text = linkRe.ReplaceAllString(text, "$1 ($2)")

	var runs []textRun
	var buf strings.Builder
	cur := inlineStyle{}

	flush := func() {
		if buf.Len() > 0 {
			runs = append(runs, textRun{text: buf.String(), style: cur})
			buf.Reset()
		}
	}

	n := len(text)
	for i := 0; i < n; {
		if text[i] == '\\' && i+1 < n {
			buf.WriteByte(text[i+1])
			i += 2
			continue
		}
		if text[i] == '`' {
			flush()
			cur.code = !cur.code
			i++
			continue
		}
		if !cur.code && i+1 < n && ((text[i] == '*' && text[i+1] == '*') || (text[i] == '_' && text[i+1] == '_')) {
			flush()
			cur.bold = !cur.bold
			i += 2
			continue
		}
		if !cur.code && text[i] == '*' {
			flush()
			cur.italic = !cur.italic
			i++
			continue
		}
		if !cur.code && text[i] == '_' && (i == 0 || text[i-1] == ' ' || cur.italic) {
			flush()
			cur.italic = !cur.italic
			i++
			continue
		}
		buf.WriteByte(text[i])
		i++
	}
	flush()

	if len(runs) == 0 {
		runs = append(runs, textRun{text: ""})
	}
	return runs
}

func writeRunsXML(sb *strings.Builder, runs []textRun, forceBold bool) {
	for _, r := range runs {
		sb.WriteString(`<w:r>`)
		if r.style.bold || forceBold || r.style.italic || r.style.code {
			sb.WriteString(`<w:rPr>`)
			if r.style.code {
				sb.WriteString(`<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/>`)
			}
			if r.style.bold || forceBold {
				sb.WriteString(`<w:b/>`)
			}
			if r.style.italic {
				sb.WriteString(`<w:i/>`)
			}
			sb.WriteString(`</w:rPr>`)
		}
		sb.WriteString(`<w:t xml:space="preserve">`)
		sb.WriteString(xmlEscape(r.text))
		sb.WriteString(`</w:t></w:r>`)
	}
}

func writeParagraphXML(sb *strings.Builder, styleID string, text string) {
	sb.WriteString(`<w:p>`)
	if styleID != "" {
		fmt.Fprintf(sb, `<w:pPr><w:pStyle w:val="%s"/></w:pPr>`, xmlEscape(styleID))
	}
	writeRunsXML(sb, parseInlineRuns(text), false)
	sb.WriteString(`</w:p>`)
}

func writeListParagraphXML(sb *strings.Builder, numID, ilvl int, text string) {
	sb.WriteString(`<w:p><w:pPr><w:pStyle w:val="ListParagraph"/>`)
	fmt.Fprintf(sb, `<w:numPr><w:ilvl w:val="%d"/><w:numId w:val="%d"/></w:numPr>`, ilvl, numID)
	sb.WriteString(`</w:pPr>`)
	writeRunsXML(sb, parseInlineRuns(text), false)
	sb.WriteString(`</w:p>`)
}

func writeHorizontalRuleXML(sb *strings.Builder) {
	sb.WriteString(`<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D1D5DB"/></w:pBdr><w:spacing w:before="80" w:after="160"/></w:pPr></w:p>`)
}

func isHorizontalRule(line string) bool {
	trimmed := strings.ReplaceAll(strings.TrimSpace(line), " ", "")
	if len(trimmed) < 3 {
		return false
	}
	return strings.Trim(trimmed, "-") == "" || strings.Trim(trimmed, "*") == "" || strings.Trim(trimmed, "_") == ""
}

func isMarkdownTableRow(line string) bool {
	trimmed := strings.TrimSpace(line)
	return strings.HasPrefix(trimmed, "|") && strings.Contains(trimmed[1:], "|")
}

func isMarkdownTableSeparator(line string) bool {
	trimmed := strings.TrimSpace(line)
	if !isMarkdownTableRow(trimmed) {
		return false
	}
	cells := splitMarkdownTableCells(trimmed)
	if len(cells) == 0 {
		return false
	}
	for _, c := range cells {
		cleaned := strings.Trim(strings.TrimSpace(c), ":-")
		if cleaned != "" || !strings.Contains(c, "-") {
			return false
		}
	}
	return true
}

func splitMarkdownTableCells(line string) []string {
	trimmed := strings.TrimSpace(line)
	trimmed = strings.TrimPrefix(trimmed, "|")
	trimmed = strings.TrimSuffix(trimmed, "|")
	parts := strings.Split(trimmed, "|")
	cells := make([]string, len(parts))
	for i, p := range parts {
		cells[i] = strings.TrimSpace(p)
	}
	return cells
}

func writeTableXML(sb *strings.Builder, rows [][]string, hasHeader bool) {
	if len(rows) == 0 {
		return
	}
	maxCols := 0
	for _, r := range rows {
		if len(r) > maxCols {
			maxCols = len(r)
		}
	}
	if maxCols == 0 {
		return
	}

	colWidthTwips := 9020 / maxCols
	if colWidthTwips < 800 {
		colWidthTwips = 800
	}

	sb.WriteString(`<w:tbl>`)
	sb.WriteString(`<w:tblPr>`)
	sb.WriteString(`<w:tblW w:w="9020" w:type="dxa"/>`)
	sb.WriteString(`<w:tblBorders>`)
	for _, side := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
		fmt.Fprintf(sb, `<w:%s w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`, side)
	}
	sb.WriteString(`</w:tblBorders>`)
	sb.WriteString(`<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>`)
	sb.WriteString(`</w:tblPr>`)

	sb.WriteString(`<w:tblGrid>`)
	for c := 0; c < maxCols; c++ {
		fmt.Fprintf(sb, `<w:gridCol w:w="%d"/>`, colWidthTwips)
	}
	sb.WriteString(`</w:tblGrid>`)

	for rIdx, row := range rows {
		isHeader := hasHeader && rIdx == 0
		sb.WriteString(`<w:tr>`)
		if isHeader {
			sb.WriteString(`<w:trPr><w:tblHeader/></w:trPr>`)
		}
		for c := 0; c < maxCols; c++ {
			cellText := ""
			if c < len(row) {
				cellText = row[c]
			}
			sb.WriteString(`<w:tc><w:tcPr>`)
			fmt.Fprintf(sb, `<w:tcW w:w="%d" w:type="dxa"/>`, colWidthTwips)
			if isHeader {
				sb.WriteString(`<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>`)
			}
			sb.WriteString(`</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr>`)
			writeRunsXML(sb, parseInlineRuns(cellText), isHeader)
			sb.WriteString(`</w:p></w:tc>`)
		}
		sb.WriteString(`</w:tr>`)
	}
	sb.WriteString(`</w:tbl>`)
	sb.WriteString(`<w:p><w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr></w:p>`)
}

func renderDocumentBodyXML(content string) string {
	normalized := normalizeBasicHTML(content)
	lines := strings.Split(strings.ReplaceAll(normalized, "\r\n", "\n"), "\n")

	var sb strings.Builder
	var paraBuf []string

	flushPara := func() {
		if len(paraBuf) == 0 {
			return
		}
		joined := strings.Join(paraBuf, " ")
		writeParagraphXML(&sb, "", joined)
		paraBuf = nil
	}

	inCodeBlock := false
	var codeLines []string
	flushCode := func() {
		for _, cl := range codeLines {
			sb.WriteString(`<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr><w:r><w:t xml:space="preserve">`)
			sb.WriteString(xmlEscape(cl))
			sb.WriteString(`</w:t></w:r></w:p>`)
		}
		codeLines = nil
	}

	for i := 0; i < len(lines); i++ {
		rawLine := lines[i]
		trimmed := strings.TrimSpace(rawLine)

		if strings.HasPrefix(trimmed, "```") {
			flushPara()
			if inCodeBlock {
				flushCode()
				inCodeBlock = false
			} else {
				inCodeBlock = true
			}
			continue
		}

		if inCodeBlock {
			codeLines = append(codeLines, rawLine)
			continue
		}

		if trimmed == "" {
			flushPara()
			continue
		}

		// Markdown table block.
		if isMarkdownTableRow(trimmed) {
			flushPara()
			var tableRows [][]string
			hasHeader := false
			for i < len(lines) && isMarkdownTableRow(strings.TrimSpace(lines[i])) {
				curTrimmed := strings.TrimSpace(lines[i])
				if len(tableRows) == 1 && isMarkdownTableSeparator(curTrimmed) {
					hasHeader = true
					i++
					continue
				}
				tableRows = append(tableRows, splitMarkdownTableCells(curTrimmed))
				i++
			}
			i-- // outer loop will increment
			writeTableXML(&sb, tableRows, hasHeader)
			continue
		}

		if isHorizontalRule(trimmed) {
			flushPara()
			writeHorizontalRuleXML(&sb)
			continue
		}

		if strings.HasPrefix(trimmed, "### ") || strings.HasPrefix(trimmed, "#### ") {
			flushPara()
			headingText := strings.TrimLeft(trimmed, "# ")
			writeParagraphXML(&sb, "Heading3", headingText)
			continue
		}
		if strings.HasPrefix(trimmed, "## ") {
			flushPara()
			writeParagraphXML(&sb, "Heading2", strings.TrimSpace(strings.TrimPrefix(trimmed, "## ")))
			continue
		}
		if strings.HasPrefix(trimmed, "# ") {
			flushPara()
			writeParagraphXML(&sb, "Heading1", strings.TrimSpace(strings.TrimPrefix(trimmed, "# ")))
			continue
		}

		if strings.HasPrefix(trimmed, ">") {
			flushPara()
			quoteText := strings.TrimSpace(strings.TrimPrefix(trimmed, ">"))
			writeParagraphXML(&sb, "Quote", quoteText)
			continue
		}

		indentSpaces := len(rawLine) - len(strings.TrimLeft(rawLine, " \t"))
		ilvl := 0
		if indentSpaces >= 2 {
			ilvl = 1
		}

		if strings.HasPrefix(trimmed, "- ") || strings.HasPrefix(trimmed, "* ") {
			flushPara()
			writeListParagraphXML(&sb, 1, ilvl, strings.TrimSpace(trimmed[2:]))
			continue
		}
		if loc := orderedPrefixRe.FindStringIndex(trimmed); loc != nil {
			flushPara()
			writeListParagraphXML(&sb, 2, ilvl, strings.TrimSpace(trimmed[loc[1]:]))
			continue
		}

		paraBuf = append(paraBuf, trimmed)
	}

	if inCodeBlock {
		flushCode()
	}
	flushPara()

	if sb.Len() == 0 {
		writeParagraphXML(&sb, "", "")
	}
	return sb.String()
}

// BuildDocxBytes compiles Markdown or basic HTML text into a standalone valid OOXML .docx byte slice.
func BuildDocxBytes(content string) ([]byte, error) {
	bodyXML := renderDocumentBodyXML(content)

	documentXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
		`<w:body>` +
		bodyXML +
		`<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>` +
		`</w:body></w:document>`

	contentTypesXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`

	rootRelsXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

	docRelsXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`

	stylesXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:color w:val="1F2937"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/><w:color w:val="111827"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/><w:color w:val="1F2937"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/><w:color w:val="374151"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="ListParagraph">
    <w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:after="60" w:line="260" w:lineRule="auto"/></w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Quote">
    <w:name w:val="Quote"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="9CA3AF"/></w:pBdr><w:ind w:left="360"/><w:spacing w:before="80" w:after="120"/></w:pPr>
    <w:rPr><w:i/><w:color w:val="4B5563"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="CodeBlock">
    <w:name w:val="Code Block"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:ind w:left="200" w:right="200"/><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/><w:color w:val="111827"/></w:rPr>
  </w:style>
</w:styles>`

	numberingXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#x2022;"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>`

	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)

	entries := []struct {
		name string
		data string
	}{
		{"[Content_Types].xml", contentTypesXML},
		{"_rels/.rels", rootRelsXML},
		{"word/_rels/document.xml.rels", docRelsXML},
		{"word/styles.xml", stylesXML},
		{"word/numbering.xml", numberingXML},
		{"word/document.xml", documentXML},
	}

	for _, entry := range entries {
		w, err := zw.Create(entry.name)
		if err != nil {
			_ = zw.Close()
			return nil, fmt.Errorf("failed creating docx zip entry %s: %w", entry.name, err)
		}
		if _, err := w.Write([]byte(entry.data)); err != nil {
			_ = zw.Close()
			return nil, fmt.Errorf("failed writing docx zip entry %s: %w", entry.name, err)
		}
	}

	if err := zw.Close(); err != nil {
		return nil, fmt.Errorf("failed finalizing docx archive: %w", err)
	}
	return zipBuf.Bytes(), nil
}

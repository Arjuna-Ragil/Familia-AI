package helpers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"

	"golang.org/x/net/html"
)

const (
	defaultWebFetchMaxChars = 8000
	maxWebFetchAllowedChars = 24000
	maxWebFetchBodyBytes    = 2 * 1024 * 1024 // 2 MB cap
)

var defaultWebHTTPClient = &http.Client{
	Timeout: 15 * time.Second,
}

func validateFetchURL(rawURL string) (*url.URL, error) {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		return nil, fmt.Errorf("url cannot be empty")
	}

	if idx := strings.Index(trimmed, "://"); idx != -1 {
		scheme := strings.ToLower(trimmed[:idx])
		if scheme != "http" && scheme != "https" {
			return nil, fmt.Errorf("unsupported URL scheme %q (only http and https are allowed)", scheme)
		}
	} else {
		trimmed = "https://" + trimmed
	}

	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" {
		return nil, fmt.Errorf("invalid URL %q", rawURL)
	}

	host := parsed.Hostname()
	if ip := net.ParseIP(host); ip != nil && ip.IsLinkLocalUnicast() {
		return nil, fmt.Errorf("access to link-local metadata IP %q is blocked", host)
	}
	return parsed, nil
}

func normalizeTextSpaces(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	lastSpace := false
	for _, r := range s {
		if unicode.IsSpace(r) {
			if !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
			continue
		}
		b.WriteRune(r)
		lastSpace = false
	}
	return strings.TrimSpace(b.String())
}

// ExtractReadableHTMLText parses HTML and returns the page title and clean, readable text.
func ExtractReadableHTMLText(rawHTML []byte) (title string, text string) {
	z := html.NewTokenizer(bytes.NewReader(rawHTML))

	var sb strings.Builder
	skipDepth := 0
	inTitle := false
	var titleBuf strings.Builder
	preDepth := 0

	appendNewline := func(count int) {
		cur := sb.String()
		existing := 0
		for i := len(cur) - 1; i >= 0 && cur[i] == '\n'; i-- {
			existing++
		}
		for i := existing; i < count; i++ {
			sb.WriteByte('\n')
		}
	}

	for {
		tt := z.Next()
		switch tt {
		case html.ErrorToken:
			clean := strings.TrimSpace(sb.String())
			return strings.TrimSpace(normalizeTextSpaces(titleBuf.String())), collapseBlankLines(clean)

		case html.StartTagToken, html.SelfClosingTagToken:
			nameBytes, _ := z.TagName()
			tag := strings.ToLower(string(nameBytes))

			if isSkippedHTMLTag(tag) {
				if tt == html.StartTagToken {
					skipDepth++
				}
				continue
			}
			if skipDepth > 0 {
				continue
			}

			switch tag {
			case "title":
				if tt == html.StartTagToken {
					inTitle = true
				}
			case "pre":
				if tt == html.StartTagToken {
					preDepth++
				}
				appendNewline(2)
			case "br":
				appendNewline(1)
			case "h1":
				appendNewline(2)
				sb.WriteString("# ")
			case "h2":
				appendNewline(2)
				sb.WriteString("## ")
			case "h3", "h4", "h5", "h6":
				appendNewline(2)
				sb.WriteString("### ")
			case "li":
				appendNewline(1)
				sb.WriteString("- ")
			case "p", "div", "section", "article", "blockquote", "tr", "table", "ul", "ol", "hr":
				appendNewline(2)
			}

		case html.EndTagToken:
			nameBytes, _ := z.TagName()
			tag := strings.ToLower(string(nameBytes))

			if isSkippedHTMLTag(tag) {
				if skipDepth > 0 {
					skipDepth--
				}
				continue
			}
			if skipDepth > 0 {
				continue
			}

			switch tag {
			case "title":
				inTitle = false
			case "pre":
				if preDepth > 0 {
					preDepth--
				}
				appendNewline(2)
			case "h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "section", "article", "blockquote", "table", "ul", "ol":
				appendNewline(2)
			case "li", "tr":
				appendNewline(1)
			}

		case html.TextToken:
			rawText := string(z.Text())
			if inTitle {
				titleBuf.WriteString(rawText)
				titleBuf.WriteByte(' ')
				continue
			}
			if skipDepth > 0 {
				continue
			}
			if preDepth > 0 {
				sb.WriteString(strings.ReplaceAll(rawText, "\r\n", "\n"))
				continue
			}
			chunk := normalizeTextSpaces(rawText)
			if chunk == "" {
				continue
			}
			if sb.Len() > 0 {
				last := sb.String()[sb.Len()-1]
				if last != '\n' && last != ' ' {
					sb.WriteByte(' ')
				}
			}
			sb.WriteString(chunk)
		}
	}
}

func isSkippedHTMLTag(tag string) bool {
	switch tag {
	case "script", "style", "noscript", "svg", "template", "iframe":
		return true
	default:
		return false
	}
}

func collapseBlankLines(input string) string {
	lines := strings.Split(strings.ReplaceAll(input, "\r\n", "\n"), "\n")
	out := make([]string, 0, len(lines))
	blankCount := 0
	for _, line := range lines {
		trimmed := strings.TrimRight(line, " \t")
		if strings.TrimSpace(trimmed) == "" {
			blankCount++
			if blankCount <= 1 && len(out) > 0 {
				out = append(out, "")
			}
			continue
		}
		blankCount = 0
		out = append(out, trimmed)
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}

// FetchWebPage retrieves a public HTTP(S) page and extracts clean readable content bounded by maxChars.
func FetchWebPage(client *http.Client, rawURL string, maxChars int) (string, error) {
	parsedURL, err := validateFetchURL(rawURL)
	if err != nil {
		return "", err
	}

	if maxChars <= 0 {
		maxChars = defaultWebFetchMaxChars
	} else if maxChars > maxWebFetchAllowedChars {
		maxChars = maxWebFetchAllowedChars
	}

	if client == nil {
		client = defaultWebHTTPClient
	}

	req, err := http.NewRequest(http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		return "", fmt.Errorf("failed creating request: %w", err)
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
	req.Header.Set("Accept", "text/html,application/xhtml+xml,text/plain,text/markdown,application/json;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9,id;q=0.8")

	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("failed fetching URL: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode < 200 || resp.StatusCode >= 400 {
		return "", fmt.Errorf("server returned HTTP %d %s", resp.StatusCode, http.StatusText(resp.StatusCode))
	}

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, maxWebFetchBodyBytes))
	if err != nil {
		return "", fmt.Errorf("failed reading response body: %w", err)
	}

	finalURL := parsedURL.String()
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}

	contentType := strings.ToLower(strings.TrimSpace(resp.Header.Get("Content-Type")))
	mediaType := contentType
	if idx := strings.Index(mediaType, ";"); idx != -1 {
		mediaType = strings.TrimSpace(mediaType[:idx])
	}

	var title, content string
	switch {
	case mediaType == "" || mediaType == "text/html" || mediaType == "application/xhtml+xml":
		title, content = ExtractReadableHTMLText(bodyBytes)
		if content == "" && title == "" {
			content = strings.TrimSpace(string(bodyBytes))
		}
	case strings.HasPrefix(mediaType, "text/") || mediaType == "application/json" || mediaType == "application/xml" || mediaType == "application/javascript":
		if mediaType == "application/json" {
			var pretty bytes.Buffer
			if json.Indent(&pretty, bodyBytes, "", "  ") == nil {
				content = collapseBlankLines(pretty.String())
			} else {
				content = collapseBlankLines(string(bodyBytes))
			}
		} else {
			content = collapseBlankLines(string(bodyBytes))
		}
	default:
		return "", fmt.Errorf("unsupported content type %q for web_fetch (expected webpage or plain text)", mediaType)
	}

	if content == "" {
		return fmt.Sprintf("URL: %s\n\n(No readable text extracted from this page.)", finalURL), nil
	}

	runes := []rune(content)
	totalChars := len(runes)
	truncated := false
	if totalChars > maxChars {
		content = string(runes[:maxChars])
		truncated = true
	}

	var out strings.Builder
	fmt.Fprintf(&out, "URL: %s\n", finalURL)
	if title != "" {
		fmt.Fprintf(&out, "Title: %s\n", title)
	}
	out.WriteByte('\n')
	out.WriteString(content)
	if truncated {
		fmt.Fprintf(&out, "\n\n[Truncated at %d of %d characters — pass a higher max_chars (up to %d) if more text is needed]", maxChars, totalChars, maxWebFetchAllowedChars)
	}
	return out.String(), nil
}

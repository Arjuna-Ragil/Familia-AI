package skills

import "embed"

// EmbeddedFS bundles all built-in internal skills (SKILL.md + per-tool .go files) directly inside the binary.
//
//go:embed all:workspace-management all:document-creation all:familia-network all:memory-management all:daily-assistant all:screen-pointer
var EmbeddedFS embed.FS

package dto

type EngineInstallOption struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	Description string   `json:"description,omitempty"`
	SizeLabel   string   `json:"sizeLabel,omitempty"`
	Recommended bool     `json:"recommended,omitempty"`
	AssetNames  []string `json:"assetNames,omitempty"`
	AssetURLs   []string `json:"assetUrls,omitempty"`
}

type EngineSetupInfo struct {
	Mode        string                `json:"mode"`                  // "download" or "manual"
	ReleasesURL string                `json:"releasesUrl,omitempty"` // Upstream GitHub releases page for manual mode
	Hint        string                `json:"hint,omitempty"`        // Short summary or OS/arch note
	Steps       []string              `json:"steps,omitempty"`       // Bullet-point instructions for manual setup
	Options     []EngineInstallOption `json:"options,omitempty"`     // Downloadable packages when mode == "download"
}

type EngineDownloadProgress struct {
	Engine   string `json:"engine"`   // "llama", "whisper", "piper"
	OptionID string `json:"optionId"`
	Stage    string `json:"stage"`    // "downloading", "extracting", "done", "error"
	Progress int    `json:"progress"` // 0..100
	Message  string `json:"message,omitempty"`
}

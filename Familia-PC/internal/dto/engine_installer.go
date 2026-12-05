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

type EngineDownloadProgress struct {
	Engine   string `json:"engine"`   // "llama", "whisper", "piper"
	OptionID string `json:"optionId"`
	Stage    string `json:"stage"`    // "downloading", "extracting", "done", "error"
	Progress int    `json:"progress"` // 0..100
	Message  string `json:"message,omitempty"`
}

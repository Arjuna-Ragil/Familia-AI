package dto

type PiperSpeakerOption struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type PiperModelPreset struct {
	Name        string `json:"name"`
	FileName    string `json:"fileName"`
	DownloadURL string `json:"downloadUrl,omitempty"`
	ConfigURL   string `json:"configUrl,omitempty"`
	SizeLabel   string `json:"sizeLabel,omitempty"`
	Note        string `json:"note,omitempty"`
	Downloaded  bool   `json:"downloaded"`
}

type TtsRunnerConfig struct {
	PiperPath           string               `json:"piperPath"`
	ActiveModel         string               `json:"activeModel"`
	ActiveModelSpeakers int                  `json:"activeModelSpeakers"`
	SpeakerOptions      []PiperSpeakerOption `json:"speakerOptions,omitempty"`
	Models              []PiperModelPreset   `json:"models"`
}

type TtsRunnerStatus struct {
	DownloadingModel string `json:"downloadingModel,omitempty"`
	DownloadProgress int    `json:"downloadProgress,omitempty"`
	Error            string `json:"error,omitempty"`
}

type PiperVerifyResult struct {
	Valid        bool   `json:"valid"`
	ResolvedPath string `json:"resolvedPath"`
	TargetPath   string `json:"targetPath"`
	BinaryName   string `json:"binaryName,omitempty"`
	Error        string `json:"error,omitempty"`
}

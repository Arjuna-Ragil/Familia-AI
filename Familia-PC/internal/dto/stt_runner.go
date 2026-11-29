package dto

type WhisperModelPreset struct {
	Name        string `json:"name"`
	FileName    string `json:"fileName"`
	DownloadURL string `json:"downloadUrl,omitempty"`
	SizeLabel   string `json:"sizeLabel,omitempty"`
	Downloaded  bool   `json:"downloaded"`
}

type SttRunnerConfig struct {
	WhisperPath string               `json:"whisperPath"`
	Port        int                  `json:"port"`
	Language    string               `json:"language"`
	UseGPU      bool                 `json:"useGpu"`
	Threads     int                  `json:"threads"`
	ActiveModel string               `json:"activeModel"`
	Models      []WhisperModelPreset `json:"models"`
}

type SttRunnerStatus struct {
	IsRunning        bool     `json:"isRunning"`
	PID              int      `json:"pid"`
	Port             int      `json:"port"`
	ActiveModel      string   `json:"activeModel"`
	RecentLogs       []string `json:"recentLogs"`
	DownloadingModel string   `json:"downloadingModel,omitempty"`
	DownloadProgress int      `json:"downloadProgress,omitempty"`
	Error            string   `json:"error,omitempty"`
}

type WhisperVerifyResult struct {
	Valid        bool   `json:"valid"`
	ResolvedPath string `json:"resolvedPath"`
	TargetPath   string `json:"targetPath"`
	Error        string `json:"error,omitempty"`
}

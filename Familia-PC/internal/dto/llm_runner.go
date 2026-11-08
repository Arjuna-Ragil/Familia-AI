package dto

type LlamaModelPreset struct {
	Alias string `json:"alias"`
	HF    string `json:"hf,omitempty"`
	Model string `json:"model,omitempty"`
}

type LlamaRunnerConfig struct {
	LlamaPath        string             `json:"llamaPath"`
	ContextSize      int                `json:"contextSize"`
	Parallel         int                `json:"parallel"`
	GpuLayers        int                `json:"gpuLayers"`
	SleepIdleSeconds int                `json:"sleepIdleSeconds"`
	Port             int                `json:"port"`
	ActiveModel      string             `json:"activeModel"`
	Models           []LlamaModelPreset `json:"models"`
}

type LlamaRunnerStatus struct {
	IsRunning   bool     `json:"isRunning"`
	PID         int      `json:"pid"`
	Port        int      `json:"port"`
	ActiveModel string   `json:"activeModel"`
	RecentLogs  []string `json:"recentLogs"`
	Error       string   `json:"error,omitempty"`
}

type LlamaVerifyResult struct {
	Valid        bool   `json:"valid"`
	ResolvedPath string `json:"resolvedPath"`
	TargetPath   string `json:"targetPath"`
	Error        string `json:"error,omitempty"`
}



package internal

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/joho/godotenv"
)

type PersonaConfig struct {
	CharacterName   string `json:"characterName"`
	UserName        string `json:"userName"`
	Personality     string `json:"personality"`
	Appearance      string `json:"appearance"`
	RolePurpose     string `json:"rolePurpose"`
	AdditionalNotes string `json:"additionalNotes"`
}

type MCPServerConfig struct {
	Name       string            `json:"name"`
	MentionTag string            `json:"mentionTag"`
	Keywords   []string          `json:"keywords"`
	Command    string            `json:"command"`
	Args       []string          `json:"args"`
	Env        map[string]string `json:"env,omitempty"`
	Enabled    bool              `json:"enabled"`
}

type CloudModelConfig struct {
	ID          string `json:"id"`
	Alias       string `json:"alias"`
	Provider    string `json:"provider"`
	EndpointURL string `json:"endpointUrl"`
	ApiKey      string `json:"apiKey"`
	Model       string `json:"model"`
}

type Config struct {
	SearchServerURL    string                     `json:"searchServerUrl"`
	LlmServerURL       string                     `json:"llmServerUrl"`
	LlmModel           string                     `json:"llmModel"`
	LlmApiKey          string                     `json:"llmApiKey,omitempty"`
	LlmProviderMode    string                     `json:"llmProviderMode,omitempty"`
	ActiveCloudModelId string                     `json:"activeCloudModelId,omitempty"`
	CloudModels        []CloudModelConfig         `json:"cloudModels,omitempty"`
	TtsSid             int                        `json:"ttsSid"`
	Persona            PersonaConfig              `json:"persona"`
	MCPServers         map[string]MCPServerConfig `json:"mcpServers"`
	AgentName                string                     `json:"agentName,omitempty"`
	DeviceName               string                     `json:"deviceName,omitempty"`
	P2PPort                  int                        `json:"p2pPort,omitempty"`
	LlamaPath                string                     `json:"llamaPath,omitempty"`
	SttProviderMode          string                     `json:"sttProviderMode,omitempty"`
	WhisperPath              string                     `json:"whisperPath,omitempty"`
	SttPort                  int                        `json:"sttPort,omitempty"`
	SttModel                 string                     `json:"sttModel,omitempty"`
	SttLanguage              string                     `json:"sttLanguage,omitempty"`
	SttUseGPU                bool                       `json:"sttUseGpu"`
	SttCloudProvider         string                     `json:"sttCloudProvider,omitempty"`
	SttCloudEndpoint         string                     `json:"sttCloudEndpoint,omitempty"`
	SttCloudApiKey           string                     `json:"sttCloudApiKey,omitempty"`
	SttCloudModel            string                     `json:"sttCloudModel,omitempty"`
	TtsProviderMode          string                     `json:"ttsProviderMode,omitempty"`
	PiperPath                string                     `json:"piperPath,omitempty"`
	TtsModel                 string                     `json:"ttsModel,omitempty"`
	TtsCloudProvider         string                     `json:"ttsCloudProvider,omitempty"`
	TtsCloudEndpoint         string                     `json:"ttsCloudEndpoint,omitempty"`
	TtsCloudApiKey           string                     `json:"ttsCloudApiKey,omitempty"`
	TtsCloudModel            string                     `json:"ttsCloudModel,omitempty"`
	TtsCloudVoice            string                     `json:"ttsCloudVoice,omitempty"`
	WebcamEnabled            bool                       `json:"webcamEnabled"`
	ProactiveEnabled         bool                       `json:"proactiveEnabled"`
	ProactiveIntervalMinutes int                        `json:"proactiveIntervalMinutes"`
	MemoryEnabled            bool                       `json:"memoryEnabled"`
	AutoDistillMemory        bool                       `json:"autoDistillMemory"`
	FocusFolder              string                     `json:"focusFolder"`
	DisabledInternalSkills   []string                   `json:"disabledInternalSkills,omitempty"`
	PointerMode              string                     `json:"pointerMode,omitempty"`
	PointerColor             string                     `json:"pointerColor,omitempty"`
	PointerCustomImage       string                     `json:"pointerCustomImage,omitempty"`
	OnboardingCompleted      bool                       `json:"onboardingCompleted"`
}

func (c *Config) GetAgentName() string {
	if c != nil {
		if strings.TrimSpace(c.AgentName) != "" {
			return strings.ToLower(strings.TrimSpace(c.AgentName))
		}
		if strings.TrimSpace(c.Persona.CharacterName) != "" {
			return strings.ToLower(strings.TrimSpace(c.Persona.CharacterName))
		}
	}
	return "Familia"
}

func (c *Config) GetDeviceName() string {
	if c != nil && strings.TrimSpace(c.DeviceName) != "" {
		return strings.TrimSpace(c.DeviceName)
	}

	osName := runtime.GOOS
	switch osName {
	case "windows":
		osName = "windows"
	case "darwin":
		osName = "macos"
	case "linux":
		osName = "linux"
	}

	hostname, err := os.Hostname()
	if err == nil && hostname != "" {
		return fmt.Sprintf("desktop-%s (%s)", osName, hostname)
	}
	return fmt.Sprintf("desktop-%s", osName)
}

const (
	DefaultP2PPort = 47777
	DefaultSttPort = 8085
)

func (c *Config) GetP2PPort() int {
	if c != nil && c.P2PPort > 0 && c.P2PPort <= 65535 {
		return c.P2PPort
	}
	return DefaultP2PPort
}

func (c *Config) GetSttPort() int {
	if c != nil && c.SttPort > 0 && c.SttPort <= 65535 {
		return c.SttPort
	}
	return DefaultSttPort
}

func (c *Config) GetSttMode() string {
	if c != nil && strings.EqualFold(strings.TrimSpace(c.SttProviderMode), "cloud") {
		return "cloud"
	}
	return "local"
}

func (c *Config) GetTtsMode() string {
	if c != nil && strings.EqualFold(strings.TrimSpace(c.TtsProviderMode), "cloud") {
		return "cloud"
	}
	return "local"
}

func (c *Config) GetUserName() string {
	if c != nil && strings.TrimSpace(c.Persona.UserName) != "" {
		return strings.TrimSpace(c.Persona.UserName)
	}
	return "User"
}

func (c *Config) GetActiveLlmEndpoint() (endpointURL string, model string, apiKey string) {
	if c == nil {
		return "http://localhost:8080/v1/chat/completions", "gemma-4-E4B", ""
	}

	mode := strings.ToLower(strings.TrimSpace(c.LlmProviderMode))
	if mode == "cloud" && len(c.CloudModels) > 0 {
		if strings.TrimSpace(c.ActiveCloudModelId) != "" {
			for _, m := range c.CloudModels {
				if m.ID == c.ActiveCloudModelId {
					return m.EndpointURL, m.Model, m.ApiKey
				}
			}
		}
		for _, m := range c.CloudModels {
			if m.Model == c.ActiveCloudModelId || m.Alias == c.ActiveCloudModelId {
				return m.EndpointURL, m.Model, m.ApiKey
			}
		}
		first := c.CloudModels[0]
		return first.EndpointURL, first.Model, first.ApiKey
	}

	localURL := strings.TrimSpace(c.LlmServerURL)
	if localURL == "" {
		localURL = "http://localhost:8080/v1/chat/completions"
	}
	localModel := strings.TrimSpace(c.LlmModel)
	if localModel == "" {
		localModel = "gemma-4-E4B"
	}
	return localURL, localModel, ""
}

var (
	AppConfig             *Config
	AppCtx                context.Context
	configMu              sync.RWMutex
	memoryPromptMu        sync.RWMutex
	memoryPromptBuilderFn func() string
)

// SetMemoryPromptBuilder registers a callback providing learned profile & local memory index text.
func SetMemoryPromptBuilder(fn func() string) {
	memoryPromptMu.Lock()
	memoryPromptBuilderFn = fn
	memoryPromptMu.Unlock()
}

const (
	ConfigFileName      = "config.json"
	CloudModelsFileName = "cloud_models.json"
)

func ConfigFilePath() string {
	return ResolveAppDataFile(ConfigFileName)
}

func CloudModelsFilePath() string {
	return ResolveAppDataFile(CloudModelsFileName)
}

func LoadCloudModels() []CloudModelConfig {
	if data, err := os.ReadFile(CloudModelsFilePath()); err == nil {
		var models []CloudModelConfig
		if err := json.Unmarshal(data, &models); err == nil && models != nil {
			return models
		}
	}
	return []CloudModelConfig{}
}

func SaveCloudModels(models []CloudModelConfig) error {
	if models == nil {
		models = []CloudModelConfig{}
	}
	data, err := json.MarshalIndent(models, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(CloudModelsFilePath(), data, 0644)
}

func SetAppContext(ctx context.Context) {
	AppCtx = ctx
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func defaultPersona() PersonaConfig {
	return PersonaConfig{
		CharacterName:   "Familia",
		UserName:        "User",
		Personality:     "Caring, smart, kinda shy, but still wants to open up. Slightly likes the user. Warm and conversational, not rigid.",
		Appearance:      "Dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and a pink bowtie in hair.",
		RolePurpose:     "Help and assist in day-to-day activities, coding, studying, or general tasks.",
		AdditionalNotes: "Always speak in English in the chat conversation, but for generated documents or files, write in whatever language requested.",
	}
}

func LoadConfig() (*Config, error) {
	configMu.Lock()
	defer configMu.Unlock()

	_ = godotenv.Load()

	cfg := &Config{
		SearchServerURL: getEnv("SEARCH_SERVER_URL", "http://localhost:8082"),
		LlmServerURL:    getEnv("LLM_SERVER_URL", "http://localhost:8080/v1/chat/completions"),
		LlmModel:        getEnv("LLM_MODEL", "gemma-4-E4B"),
		P2PPort:                  DefaultP2PPort,
		SttProviderMode:          "local",
		SttPort:                  DefaultSttPort,
		SttModel:                 "ggml-base.bin",
		SttLanguage:              "auto",
		SttUseGPU:                false,
		SttCloudProvider:         "openai_compatible",
		SttCloudEndpoint:         "https://api.groq.com/openai/v1/audio/transcriptions",
		SttCloudModel:            "whisper-large-v3-turbo",
		TtsProviderMode:          "local",
		TtsModel:                 "en_GB-cori-medium.onnx",
		TtsCloudProvider:         "openai_compatible",
		TtsCloudEndpoint:         "https://api.openai.com/v1/audio/speech",
		TtsCloudModel:            "tts-1",
		TtsCloudVoice:            "nova",
		TtsSid:                   0,
		Persona:                  defaultPersona(),
		MCPServers:               make(map[string]MCPServerConfig),
		WebcamEnabled:            false,
		ProactiveEnabled:         false,
		ProactiveIntervalMinutes: 30,
		MemoryEnabled:            true,
		AutoDistillMemory:        false,
		PointerMode:              "default",
		PointerColor:             "#ec4899",
	}

	cfgPath := ConfigFilePath()
	hasExistingFile := false
	hasOnboardingKey := false
	if data, err := os.ReadFile(cfgPath); err == nil {
		hasExistingFile = true
		var raw map[string]any
		if rawErr := json.Unmarshal(data, &raw); rawErr == nil {
			_, hasOnboardingKey = raw["onboardingCompleted"]
		}
		if err := json.Unmarshal(data, cfg); err != nil {
			log.Printf("[Config] Warning: failed to parse %s: %v, using default configuration.", cfgPath, err)
		}
	} else {
		if savedData, err := json.MarshalIndent(cfg, "", "  "); err == nil {
			_ = os.WriteFile(cfgPath, savedData, 0644)
		}
	}

	if cfg.MCPServers == nil {
		cfg.MCPServers = make(map[string]MCPServerConfig)
	}
	cloudList := LoadCloudModels()
	if len(cloudList) > 0 {
		cfg.CloudModels = cloudList
	} else if cfg.CloudModels == nil {
		cfg.CloudModels = []CloudModelConfig{}
	}
	if strings.TrimSpace(cfg.LlmProviderMode) == "" {
		cfg.LlmProviderMode = "local"
	}

	if strings.TrimSpace(cfg.Persona.CharacterName) == "" {
		cfg.Persona.CharacterName = "Familia"
	}
	if strings.TrimSpace(cfg.Persona.UserName) == "" {
		cfg.Persona.UserName = "User"
	}
	if cfg.ProactiveIntervalMinutes <= 0 {
		cfg.ProactiveIntervalMinutes = 30
	}

	// Migrate legacy existing configs silently so existing users are not forced through onboarding.
	if hasExistingFile && !hasOnboardingKey {
		hasLegacySetup := strings.TrimSpace(cfg.LlamaPath) != "" ||
			len(cfg.CloudModels) > 0 ||
			strings.TrimSpace(cfg.LlmApiKey) != "" ||
			(strings.TrimSpace(cfg.Persona.UserName) != "" && cfg.Persona.UserName != "User")
		if hasLegacySetup {
			cfg.OnboardingCompleted = true
			if savedData, err := json.MarshalIndent(cfg, "", "  "); err == nil {
				_ = os.WriteFile(cfgPath, savedData, 0644)
			}
		}
	}

	AppConfig = cfg
	return AppConfig, nil
}

func SaveConfig(newCfg *Config) error {
	configMu.Lock()
	defer configMu.Unlock()
	return saveConfigLocked(newCfg)
}

func saveConfigLocked(newCfg *Config) error {
	if newCfg == nil {
		return fmt.Errorf("config cannot be nil")
	}

	if newCfg.MCPServers == nil {
		newCfg.MCPServers = make(map[string]MCPServerConfig)
	}

	if strings.TrimSpace(newCfg.Persona.CharacterName) == "" {
		newCfg.Persona.CharacterName = "Familia"
	}
	if strings.TrimSpace(newCfg.Persona.UserName) == "" {
		newCfg.Persona.UserName = "User"
	}
	if newCfg.ProactiveIntervalMinutes <= 0 {
		newCfg.ProactiveIntervalMinutes = 30
	}

	data, err := json.MarshalIndent(newCfg, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal config: %w", err)
	}

	cfgPath := ConfigFilePath()
	if err := os.WriteFile(cfgPath, data, 0644); err != nil {
		return fmt.Errorf("failed to save config to %s: %w", cfgPath, err)
	}

	if newCfg.CloudModels != nil {
		_ = SaveCloudModels(newCfg.CloudModels)
	}

	AppConfig = newCfg
	log.Printf("[Config] Config saved to %s", cfgPath)
	return nil
}

// PatchConfig merges a partial JSON patch onto the current live AppConfig without clobbering unrelated fields.
func PatchConfig(patch map[string]any) (*Config, error) {
	configMu.Lock()
	defer configMu.Unlock()

	var merged Config
	if AppConfig != nil {
		baseBytes, err := json.Marshal(AppConfig)
		if err != nil {
			return nil, fmt.Errorf("failed copying active config: %w", err)
		}
		if err := json.Unmarshal(baseBytes, &merged); err != nil {
			return nil, fmt.Errorf("failed cloning active config: %w", err)
		}
	}

	if len(patch) > 0 {
		patchBytes, err := json.Marshal(patch)
		if err != nil {
			return nil, fmt.Errorf("failed encoding config patch: %w", err)
		}
		if err := json.Unmarshal(patchBytes, &merged); err != nil {
			return nil, fmt.Errorf("failed applying config patch: %w", err)
		}
	}

	if err := saveConfigLocked(&merged); err != nil {
		return nil, err
	}
	return &merged, nil
}

// GetFocusFolder returns the active focus folder path if config is loaded, or empty string otherwise.
func GetFocusFolder() string {
	configMu.RLock()
	defer configMu.RUnlock()
	if AppConfig == nil {
		return ""
	}
	return strings.TrimSpace(AppConfig.FocusFolder)
}

// IsInternalSkillDisabled reports whether a built-in internal skill folder has been disabled in config.
func IsInternalSkillDisabled(folderName string) bool {
	target := strings.TrimSpace(folderName)
	if target == "" {
		return false
	}
	configMu.RLock()
	defer configMu.RUnlock()
	if AppConfig == nil {
		return false
	}
	for _, d := range AppConfig.DisabledInternalSkills {
		if strings.EqualFold(strings.TrimSpace(d), target) {
			return true
		}
	}
	return false
}

// SetInternalSkillEnabled persists an internal skill's enable/disable state inside Config.
func SetInternalSkillEnabled(folderName string, enabled bool) error {
	target := strings.TrimSpace(folderName)
	if target == "" {
		return fmt.Errorf("skill folder name cannot be empty")
	}

	cfg := GetConfig()
	updated := make([]string, 0, len(cfg.DisabledInternalSkills)+1)
	seen := false
	for _, d := range cfg.DisabledInternalSkills {
		clean := strings.TrimSpace(d)
		if clean == "" {
			continue
		}
		if strings.EqualFold(clean, target) {
			if !enabled && !seen {
				updated = append(updated, target)
				seen = true
			}
			continue
		}
		updated = append(updated, clean)
	}
	if !enabled && !seen {
		updated = append(updated, target)
	}
	cfg.DisabledInternalSkills = updated
	return SaveConfig(cfg)
}

func GetConfig() *Config {
	configMu.RLock()
	if AppConfig != nil {
		defer configMu.RUnlock()
		return AppConfig
	}
	configMu.RUnlock()

	cfg, _ := LoadConfig()
	return cfg
}

func (c *Config) BuildSystemPrompt() string {
	configMu.RLock()
	charName := strings.TrimSpace(c.Persona.CharacterName)
	if charName == "" {
		charName = "Familia"
	}
	userName := strings.TrimSpace(c.Persona.UserName)
	if userName == "" {
		userName = "User"
	}
	personality := strings.TrimSpace(c.Persona.Personality)
	appearance := strings.TrimSpace(c.Persona.Appearance)
	rolePurpose := strings.TrimSpace(c.Persona.RolePurpose)
	additional := strings.TrimSpace(c.Persona.AdditionalNotes)
	focusFolder := strings.TrimSpace(c.FocusFolder)
	memoryEnabled := c.MemoryEnabled
	configMu.RUnlock()

	var memCtx string
	if memoryEnabled {
		memoryPromptMu.RLock()
		fn := memoryPromptBuilderFn
		memoryPromptMu.RUnlock()
		if fn != nil {
			memCtx = strings.TrimSpace(fn())
		}
	}

	workspaceScopeDesc := "your default personal workspace at Documents/Familia"
	if focusFolder != "" {
		workspaceScopeDesc = fmt.Sprintf("an external Focus Folder at '%s' (temporary override for file tools)", focusFolder)
	}

	var sb strings.Builder
	fmt.Fprintf(&sb, "You are %s. I am %s.\n", charName, userName)
	if personality != "" {
		fmt.Fprintf(&sb, "Personality: %s\n", personality)
	}
	if appearance != "" {
		fmt.Fprintf(&sb, "Appearance & Features: %s\n", appearance)
	}
	if rolePurpose != "" {
		fmt.Fprintf(&sb, "Role & Purpose: %s\n", rolePurpose)
	}
	if additional != "" {
		fmt.Fprintf(&sb, "Additional Guidelines: %s\n", additional)
	}
	if memCtx != "" {
		sb.WriteString("\n");sb.WriteString(memCtx);sb.WriteString("\n")
	}

	sb.WriteString(`
--- ENGINE OPERATING RULES ---
1. You will sometimes be asked something; keep your answers conversational, natural, and never overly informational unless asked.
2. If the user asks you to remember something or mentions important information, insert it into memory using the memory tool.
3. If the user hints at looking at the screen or display, use the screenshot tool.
4. If the user asks you to look at them, see them, or check what is in front of the camera/webcam, use the capture_webcam tool. If webcam vision is disabled or fails, gently explain this to the user.
5. If you don't know something or need fresh web information, use the web_search tool. When a search snippet is insufficient or the user provides a URL to read, use the web_fetch tool to read the full webpage text.
6. When a document is attached, read its content carefully and answer questions, analyze it, or summarize it as requested.
7. You are connected to the Familia-AI network and have other agents. If asked to send a message, note, or task to another agent, discover the familia-network skill via list_catalog/call_tool. When you receive incoming network or pending inbox messages, naturally inform the user or carry out requested tasks.
`)
	fmt.Fprintf(&sb, "8. Your active workspace is currently %s. Only fundamental core tools (read_memory, take_screenshot, capture_webcam, web_search, web_fetch, select_focus_folder) plus any context-matched skill tools are loaded upfront. Do NOT be hesitant or shy about exploring your tools—to discover more tools or whenever the user asks for anything not already in your loaded tools, ALWAYS call list_catalog() first, inspect SKILL.md with read_catalog() if needed, and execute via call_tool() (or call a loaded tool directly if it is already in your tool list). NEVER guess, bluff, or say you cannot do something before checking list_catalog(). Never claim you created, updated, edited, moved, deleted, pointed, or set anything unless you actually called the tool and received confirmation in this turn. Call select_focus_folder only when asked to switch or reset folders.\n", workspaceScopeDesc)
	sb.WriteString(`9. For spoken chat responses, keep them concise (under 200 characters), plain text, and conversational.
10. Execute tools SILENTLY without progress reports. NEVER tell the user to wait (e.g. "hold on", "one moment", "let me check") and NEVER narrate intermediate steps (e.g. "I am calling inspect_screen_grid", "I am executing the tool", "next I will point"). Do not ask for confirmation between tool steps—just invoke the required tool calls silently in sequence until the task is done, then give one brief final reply.
11. If a tool call returns an error, READ the error message carefully. If the error is caused by wrong, missing, or malformed arguments, DO NOT give up—fix the arguments to match the required format/example and retry immediately (and keep retrying if another argument error happens). Only report failure to the user when the error is a real system/runtime/permission failure rather than an argument mistake.
`)
	fmt.Fprintf(&sb, "\nCurrent Local Date & Time: %s\n", time.Now().Format("2006-01-02 15:04 MST (Monday)"))
	return sb.String()
}

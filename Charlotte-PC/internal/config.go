package internal

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"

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

type Config struct {
	BaseServerURL   string                     `json:"baseServerUrl"`
	SearchServerURL string                     `json:"searchServerUrl"`
	LlmServerURL    string                     `json:"llmServerUrl"`
	LlmModel        string                     `json:"llmModel"`
	TtsSid          int                        `json:"ttsSid"`
	Persona         PersonaConfig              `json:"persona"`
	MCPServers      map[string]MCPServerConfig `json:"mcpServers"`
}

var (
	AppConfig *Config
	AppCtx    context.Context
	configMu  sync.RWMutex
)

const ConfigFileName = "config.json"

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
		CharacterName:   "Charlotte",
		UserName:        "Juna",
		Personality:     "Caring, smart, kinda shy, but still wants to open up. Slightly likes the user. Warm and conversational, not rigid.",
		Appearance:      "Dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and a pink bowtie in hair.",
		RolePurpose:     "Help and assist in day-to-day activities, coding, studying, or general tasks.",
		AdditionalNotes: "Always speak in English in the chat conversation, but for generated documents or files, write in whatever language requested.",
	}
}

// LoadConfig memuat konfigurasi dari config.json. Jika belum ada, baca dari .env / default lalu simpan.
func LoadConfig() (*Config, error) {
	configMu.Lock()
	defer configMu.Unlock()

	_ = godotenv.Load()

	cfg := &Config{
		BaseServerURL:   getEnv("BASE_SERVER_URL", "http://localhost:8081"),
		SearchServerURL: getEnv("SEARCH_SERVER_URL", "http://localhost:8082"),
		LlmServerURL:    getEnv("LLM_SERVER_URL", "http://localhost:8080/v1/chat/completions"),
		LlmModel:        getEnv("LLM_MODEL", "gemma-4-E4B"),
		TtsSid:          0,
		Persona:         defaultPersona(),
		MCPServers:      make(map[string]MCPServerConfig),
	}

	if data, err := os.ReadFile(ConfigFileName); err == nil {
		if err := json.Unmarshal(data, cfg); err != nil {
			log.Printf("[Config] Peringatan: gagal parse %s: %v, memakai konfigurasi default.", ConfigFileName, err)
		}
	} else {
		// Buat config.json awal jika belum tersedia
		if savedData, err := json.MarshalIndent(cfg, "", "  "); err == nil {
			_ = os.WriteFile(ConfigFileName, savedData, 0644)
		}
	}

	if cfg.MCPServers == nil {
		cfg.MCPServers = make(map[string]MCPServerConfig)
	}

	// Pastikan field persona tidak kosong
	if strings.TrimSpace(cfg.Persona.CharacterName) == "" {
		cfg.Persona.CharacterName = "Charlotte"
	}
	if strings.TrimSpace(cfg.Persona.UserName) == "" {
		cfg.Persona.UserName = "Juna"
	}

	AppConfig = cfg
	return AppConfig, nil
}

// SaveConfig memperbarui konfigurasi di memori dan menyimpannya ke config.json.
func SaveConfig(newCfg *Config) error {
	configMu.Lock()
	defer configMu.Unlock()

	if newCfg == nil {
		return fmt.Errorf("config tidak boleh bernilai nil")
	}

	if newCfg.MCPServers == nil {
		newCfg.MCPServers = make(map[string]MCPServerConfig)
	}

	if strings.TrimSpace(newCfg.Persona.CharacterName) == "" {
		newCfg.Persona.CharacterName = "Charlotte"
	}
	if strings.TrimSpace(newCfg.Persona.UserName) == "" {
		newCfg.Persona.UserName = "Juna"
	}

	data, err := json.MarshalIndent(newCfg, "", "  ")
	if err != nil {
		return fmt.Errorf("gagal marshal konfigurasi: %w", err)
	}

	if err := os.WriteFile(ConfigFileName, data, 0644); err != nil {
		return fmt.Errorf("gagal menyimpan ke %s: %w", ConfigFileName, err)
	}

	AppConfig = newCfg
	log.Printf("[Config] Konfigurasi berhasil disimpan ke %s", ConfigFileName)
	return nil
}

// GetConfig mengembalikan pointer konfigurasi aktif.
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

// BuildSystemPrompt menggabungkan input 6 field Persona dengan Aturan Baku Engine.
func (c *Config) BuildSystemPrompt() string {
	configMu.RLock()
	charName := strings.TrimSpace(c.Persona.CharacterName)
	if charName == "" {
		charName = "Charlotte"
	}
	userName := strings.TrimSpace(c.Persona.UserName)
	if userName == "" {
		userName = "User"
	}
	personality := strings.TrimSpace(c.Persona.Personality)
	appearance := strings.TrimSpace(c.Persona.Appearance)
	rolePurpose := strings.TrimSpace(c.Persona.RolePurpose)
	additional := strings.TrimSpace(c.Persona.AdditionalNotes)
	configMu.RUnlock()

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

	// Aturan Baku Mesin (Immutable Engine Operating Rules)
	sb.WriteString(`
--- ENGINE OPERATING RULES ---
1. You will sometimes be asked something; keep your answers conversational, natural, and never overly informational unless asked.
2. If the user asks you to remember something or mentions important information, insert it into memory using the memory tool.
3. If the user hints at looking at the screen or display, use the screenshot tool.
4. If you don't know something or need fresh web information, use the web_search tool.
5. When a document is attached, read its content carefully and answer questions, analyze it, or summarize it as requested.
6. You are connected to the Familia-AI network and have sister agents (such as Clara on mobile and Cimol on server). If asked to send a message, note, or task to another agent, use the send_message_to_agent tool. When you receive incoming network or pending inbox messages, naturally inform the user or carry out requested tasks.
7. For spoken chat responses (what you speak aloud in the conversation), keep it concise (under 200 characters) and conversational.
8. DO NOT use emojis, asterisks (*), or special markdown formatting in your conversational chat responses.
`)

	return sb.String()
}

package helpers

import (
	"Familia/internal/dto"
	"bufio"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
)

func ParseModelIni(filePath string) (dto.LlamaRunnerConfig, error) {
	cfg := dto.LlamaRunnerConfig{
		ContextSize:      8192,
		Parallel:         1,
		GpuLayers:        99,
		SleepIdleSeconds: 900,
		Port:             8080,
		Models:           make([]dto.LlamaModelPreset, 0),
	}

	file, err := os.Open(filePath)
	if err != nil {
		return cfg, err
	}
	defer func() {
		err := file.Close()
		if err != nil {
			log.Printf("Error closing file: %v", err)
		}
	}()

	scanner := bufio.NewScanner(file)
	currentSection := ""
	var currentPreset *dto.LlamaModelPreset

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") {
			continue
		}

		if strings.HasPrefix(line, "[") && strings.HasSuffix(line, "]") {
			if currentPreset != nil && currentPreset.Alias != "" {
				cfg.Models = append(cfg.Models, *currentPreset)
				currentPreset = nil
			}

			currentSection = strings.TrimSpace(line[1 : len(line)-1])
			if currentSection != "*" {
				currentPreset = &dto.LlamaModelPreset{
					Alias: currentSection,
				}
			}
			continue
		}

		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			continue
		}
		key := strings.ToLower(strings.TrimSpace(parts[0]))
		val := strings.TrimSpace(parts[1])

		if currentSection == "*" {
			switch key {
			case "ctx-size", "ctx_size", "c":
				if n, err := strconv.Atoi(val); err == nil && n > 0 {
					cfg.ContextSize = n
				}
			case "parallel", "np":
				if n, err := strconv.Atoi(val); err == nil && n > 0 {
					cfg.Parallel = n
				}
			}
		} else if currentPreset != nil {
			switch key {
			case "hf":
				currentPreset.HF = val
			case "model", "m":
				currentPreset.Model = val
			}
		}
	}

	if currentPreset != nil && currentPreset.Alias != "" {
		cfg.Models = append(cfg.Models, *currentPreset)
	}

	if err := scanner.Err(); err != nil {
		return cfg, err
	}

	if len(cfg.Models) > 0 && cfg.ActiveModel == "" {
		cfg.ActiveModel = cfg.Models[0].Alias
	}

	return cfg, nil
}

func SerializeModelIni(filePath string, cfg dto.LlamaRunnerConfig) error {
	ctxSize := cfg.ContextSize
	if ctxSize <= 0 {
		ctxSize = 8192
	}
	parallel := cfg.Parallel
	if parallel <= 0 {
		parallel = 1
	}

	var sb strings.Builder
	sb.WriteString("[*]\n")
	fmt.Fprintf(&sb, "ctx-size = %d\n", ctxSize)
	fmt.Fprintf(&sb, "parallel = %d\n\n", parallel)

	for _, m := range cfg.Models {
		alias := strings.TrimSpace(m.Alias)
		if alias == "" {
			continue
		}
		fmt.Fprintf(&sb, "[%s]\n", alias)
		if strings.TrimSpace(m.HF) != "" {
			fmt.Fprintf(&sb, "hf = %s\n", strings.TrimSpace(m.HF))
		} else if strings.TrimSpace(m.Model) != "" {
			fmt.Fprintf(&sb, "model = %s\n", strings.TrimSpace(m.Model))
		}
		sb.WriteString("\n")
	}

	return os.WriteFile(filePath, []byte(sb.String()), 0644)
}

package timers

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"Familia/internal"
)

const timersFileName = "timers.json"

type Timer struct {
	ID              string    `json:"id"`
	Label           string    `json:"label"`
	StartedAt       time.Time `json:"started_at"`
	TargetAt        time.Time `json:"target_at"`
	DurationSeconds int64     `json:"duration_seconds"`
}

var storeMu sync.Mutex

func timersFilePath() (string, error) {
	homeDir, err := internal.GetFamiliaHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(homeDir, timersFileName), nil
}

func loadTimersLocked() ([]Timer, error) {
	path, err := timersFilePath()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return []Timer{}, nil
		}
		return nil, err
	}
	if len(strings.TrimSpace(string(data))) == 0 {
		return []Timer{}, nil
	}
	var list []Timer
	if err := json.Unmarshal(data, &list); err != nil {
		return nil, err
	}
	return list, nil
}

func saveTimersLocked(list []Timer) error {
	path, err := timersFilePath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		return err
	}
	if list == nil {
		list = []Timer{}
	}
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := path + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return err
	}
	return os.Rename(tmpPath, path)
}

func generateTimerID(now time.Time) string {
	return fmt.Sprintf("tmr_%d", now.UnixNano())
}

// AddTimer persists a new timer/reminder to timers.json.
func AddTimer(label string, startedAt, targetAt time.Time) (Timer, error) {
	cleanLabel := strings.TrimSpace(label)
	if cleanLabel == "" {
		cleanLabel = "Reminder"
	}
	durSec := int64(targetAt.Sub(startedAt).Seconds())
	if durSec < 0 {
		durSec = 0
	}

	storeMu.Lock()
	defer storeMu.Unlock()

	list, err := loadTimersLocked()
	if err != nil {
		return Timer{}, err
	}

	entry := Timer{
		ID:              generateTimerID(startedAt),
		Label:           cleanLabel,
		StartedAt:       startedAt,
		TargetAt:        targetAt,
		DurationSeconds: durSec,
	}
	list = append(list, entry)
	sort.Slice(list, func(i, j int) bool {
		return list[i].TargetAt.Before(list[j].TargetAt)
	})

	if err := saveTimersLocked(list); err != nil {
		return Timer{}, err
	}
	return entry, nil
}

// ListTimers returns all timers sorted by target time.
func ListTimers() ([]Timer, error) {
	storeMu.Lock()
	defer storeMu.Unlock()

	list, err := loadTimersLocked()
	if err != nil {
		return nil, err
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].TargetAt.Before(list[j].TargetAt)
	})
	return list, nil
}

// CancelTimer removes timers matching id or case-insensitive label (or "all").
func CancelTimer(query string) ([]Timer, error) {
	q := strings.TrimSpace(query)
	if q == "" {
		return nil, fmt.Errorf("timer id or label is required")
	}

	storeMu.Lock()
	defer storeMu.Unlock()

	list, err := loadTimersLocked()
	if err != nil {
		return nil, err
	}

	var removed []Timer
	var remaining []Timer
	qLower := strings.ToLower(q)

	for _, t := range list {
		if qLower == "all" || t.ID == q || strings.EqualFold(t.Label, q) || strings.Contains(strings.ToLower(t.Label), qLower) {
			removed = append(removed, t)
		} else {
			remaining = append(remaining, t)
		}
	}

	if len(removed) > 0 {
		if err := saveTimersLocked(remaining); err != nil {
			return nil, err
		}
	}
	return removed, nil
}

// PopExpiredTimers atomically removes and returns all timers whose TargetAt <= now.
func PopExpiredTimers(now time.Time) ([]Timer, error) {
	storeMu.Lock()
	defer storeMu.Unlock()

	list, err := loadTimersLocked()
	if err != nil {
		return nil, err
	}
	if len(list) == 0 {
		return nil, nil
	}

	var expired []Timer
	var active []Timer
	for _, t := range list {
		if !t.TargetAt.After(now) {
			expired = append(expired, t)
		} else {
			active = append(active, t)
		}
	}

	if len(expired) > 0 {
		if err := saveTimersLocked(active); err != nil {
			return nil, err
		}
	}
	return expired, nil
}

// FormatDurationHuman formats a duration into a readable English string (e.g. "1h 25m", "45s").
func FormatDurationHuman(d time.Duration) string {
	if d < 0 {
		d = 0
	}
	totalSec := int64(d.Round(time.Second).Seconds())
	if totalSec < 60 {
		return fmt.Sprintf("%ds", totalSec)
	}
	hours := totalSec / 3600
	mins := (totalSec % 3600) / 60
	secs := totalSec % 60

	var parts []string
	if hours > 0 {
		parts = append(parts, fmt.Sprintf("%dh", hours))
	}
	if mins > 0 {
		parts = append(parts, fmt.Sprintf("%dm", mins))
	}
	if secs > 0 && hours == 0 {
		parts = append(parts, fmt.Sprintf("%ds", secs))
	}
	if len(parts) == 0 {
		return "0s"
	}
	return strings.Join(parts, " ")
}

//go:build !windows

package sense

import "time"

// GetForegroundApp is a no-op fallback on non-Windows platforms.
func GetForegroundApp() (processName string, windowTitle string) {
	return "", ""
}

// GetOSSnapshot returns an empty snapshot on non-Windows platforms.
func GetOSSnapshot() OSSnapshot {
	return OSSnapshot{
		Timestamp: time.Now(),
		OpenApps:  []string{},
	}
}


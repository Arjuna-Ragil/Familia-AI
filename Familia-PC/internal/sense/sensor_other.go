//go:build !windows

package sense

import "time"

// fallback on non-Windows platforms.
func GetForegroundApp() (processName string, windowTitle string) {
	return "", ""
}

func GetOSSnapshot() OSSnapshot {
	return OSSnapshot{
		Timestamp: time.Now(),
		OpenApps:  []string{},
	}
}


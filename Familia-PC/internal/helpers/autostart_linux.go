//go:build !windows && !darwin

package helpers

import (
	"fmt"
	"os"
	"path/filepath"
)

func desktopAutostartPath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(cfgDir, "autostart", "familia.desktop"), nil
}

// IsAutoStartEnabled checks whether the XDG autostart desktop entry exists.
func IsAutoStartEnabled() bool {
	p, err := desktopAutostartPath()
	if err != nil {
		return false
	}
	_, err = os.Stat(p)
	return err == nil
}

// SetAutoStart creates or removes the XDG autostart entry for Familia.
func SetAutoStart(enable bool) error {
	p, err := desktopAutostartPath()
	if err != nil {
		return err
	}
	if !enable {
		if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
			return err
		}
		return nil
	}

	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(p), 0755); err != nil {
		return err
	}

	entry := fmt.Sprintf(`[Desktop Entry]
Type=Application
Name=Familia
Exec="%s"
X-GNOME-Autostart-enabled=true
`, exePath)
	return os.WriteFile(p, []byte(entry), 0644)
}

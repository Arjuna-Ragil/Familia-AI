//go:build windows

package helpers

import (
	"fmt"
	"os"

	"golang.org/x/sys/windows/registry"
)

const (
	runRegistryPath = `Software\Microsoft\Windows\CurrentVersion\Run`
	runRegistryKey  = "Familia"
)

// IsAutoStartEnabled checks whether Familia is registered in the Windows Run registry key.
func IsAutoStartEnabled() bool {
	k, err := registry.OpenKey(registry.CURRENT_USER, runRegistryPath, registry.QUERY_VALUE)
	if err != nil {
		return false
	}
	defer k.Close()

	val, _, err := k.GetStringValue(runRegistryKey)
	return err == nil && val != ""
}

// SetAutoStart enables or disables Familia launching automatically on Windows login.
func SetAutoStart(enable bool) error {
	if enable {
		exePath, err := os.Executable()
		if err != nil {
			return fmt.Errorf("failed to resolve executable path: %w", err)
		}
		k, _, err := registry.CreateKey(registry.CURRENT_USER, runRegistryPath, registry.SET_VALUE)
		if err != nil {
			return fmt.Errorf("failed to open Run registry key: %w", err)
		}
		defer k.Close()

		return k.SetStringValue(runRegistryKey, fmt.Sprintf("%q", exePath))
	}

	k, err := registry.OpenKey(registry.CURRENT_USER, runRegistryPath, registry.SET_VALUE)
	if err != nil {
		if err == registry.ErrNotExist {
			return nil
		}
		return err
	}
	defer k.Close()

	if err := k.DeleteValue(runRegistryKey); err != nil && err != registry.ErrNotExist {
		return err
	}
	return nil
}

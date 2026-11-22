//go:build windows

package sense

import (
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

var (
	user32                       = syscall.NewLazyDLL("user32.dll")
	procGetForegroundWindow      = user32.NewProc("GetForegroundWindow")
	procGetWindowTextW           = user32.NewProc("GetWindowTextW")
	procGetWindowTextLengthW     = user32.NewProc("GetWindowTextLengthW")
	procGetWindowThreadProcessId = user32.NewProc("GetWindowThreadProcessId")
	procGetLastInputInfo         = user32.NewProc("GetLastInputInfo")
	procOpenInputDesktop         = user32.NewProc("OpenInputDesktop")
	procCloseDesktop             = user32.NewProc("CloseDesktop")
	procEnumWindows              = user32.NewProc("EnumWindows")
	procIsWindowVisible          = user32.NewProc("IsWindowVisible")

	kernel32                      = syscall.NewLazyDLL("kernel32.dll")
	procOpenProcess               = kernel32.NewProc("OpenProcess")
	procQueryFullProcessImageName = kernel32.NewProc("QueryFullProcessImageNameW")
	procCloseHandle               = kernel32.NewProc("CloseHandle")
	procGetTickCount64            = kernel32.NewProc("GetTickCount64")
	procGetSystemPowerStatus      = kernel32.NewProc("GetSystemPowerStatus")
)

const (
	processQueryLimitedInformation = 0x1000
	desktopSwitchDesktop           = 0x0100
)

type lastInputInfo struct {
	CbSize uint32
	DwTime uint32
}

type systemPowerStatus struct {
	ACLineStatus        byte
	BatteryFlag         byte
	BatteryLifePercent  byte
	SystemStatusFlag    byte
	BatteryLifeTime     uint32
	BatteryFullLifeTime uint32
}

var (
	enumMu     sync.Mutex
	enumResult map[string]struct{}

	// Allocated once at package level to avoid exhausting Go's callback slot table.
	enumWindowsCallback = syscall.NewCallback(func(hwnd uintptr, _ uintptr) uintptr {
		visible, _, _ := procIsWindowVisible.Call(hwnd)
		if visible == 0 {
			return 1
		}

		titleLen, _, _ := procGetWindowTextLengthW.Call(hwnd)
		if titleLen == 0 {
			return 1
		}

		procName := getProcessNameByHWND(hwnd)
		if procName != "" && !isIgnoredBackgroundProcess(procName) {
			enumResult[procName] = struct{}{}
		}
		return 1
	})
)

func isIgnoredBackgroundProcess(procName string) bool {
	switch strings.ToLower(procName) {
	case "textinputhost.exe", "applicationframehost.exe", "shellexperiencehost.exe", "searchhost.exe", "startmenuexperiencehost.exe":
		return true
	default:
		return false
	}
}

func getWindowTitle(hwnd uintptr) string {
	if hwnd == 0 {
		return ""
	}
	length, _, _ := procGetWindowTextLengthW.Call(hwnd)
	if length == 0 {
		return ""
	}
	buf := make([]uint16, length+1)
	readLen, _, _ := procGetWindowTextW.Call(hwnd, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)))
	if readLen == 0 {
		return ""
	}
	return syscall.UTF16ToString(buf[:readLen])
}

func getProcessNameByHWND(hwnd uintptr) string {
	if hwnd == 0 {
		return ""
	}
	var pid uint32
	_, _, _ = procGetWindowThreadProcessId.Call(hwnd, uintptr(unsafe.Pointer(&pid)))
	if pid == 0 {
		return ""
	}

	hProc, _, _ := procOpenProcess.Call(uintptr(processQueryLimitedInformation), 0, uintptr(pid))
	if hProc == 0 {
		return ""
	}
	defer func() {
		_, _, _ = procCloseHandle.Call(hProc)
	}()

	var size uint32 = 512
	buf := make([]uint16, size)
	ret, _, _ := procQueryFullProcessImageName.Call(hProc, 0, uintptr(unsafe.Pointer(&buf[0])), uintptr(unsafe.Pointer(&size)))
	if ret == 0 || size == 0 {
		return ""
	}
	fullPath := syscall.UTF16ToString(buf[:size])
	return filepath.Base(fullPath)
}

// GetForegroundApp returns the executable name and window title of the currently focused window.
func GetForegroundApp() (processName string, windowTitle string) {
	hwnd, _, _ := procGetForegroundWindow.Call()
	if hwnd == 0 {
		return "", ""
	}
	return getProcessNameByHWND(hwnd), getWindowTitle(hwnd)
}

func getOpenApps() []string {
	enumMu.Lock()
	defer enumMu.Unlock()

	enumResult = make(map[string]struct{})
	_, _, _ = procEnumWindows.Call(enumWindowsCallback, 0)

	apps := make([]string, 0, len(enumResult))
	for name := range enumResult {
		apps = append(apps, name)
	}
	sort.Strings(apps)
	enumResult = nil
	return apps
}

func getIdleDuration() time.Duration {
	lii := lastInputInfo{
		CbSize: uint32(unsafe.Sizeof(lastInputInfo{})),
	}
	ret, _, _ := procGetLastInputInfo.Call(uintptr(unsafe.Pointer(&lii)))
	if ret == 0 {
		return 0
	}

	tick64, _, _ := procGetTickCount64.Call()
	// Both GetTickCount64's lower 32 bits and LASTINPUTINFO.dwTime wrap cleanly via uint32 subtraction.
	elapsedMs := uint32(tick64) - lii.DwTime
	return time.Duration(elapsedMs) * time.Millisecond
}

func isScreenLocked(foregroundProc string) bool {
	lowerProc := strings.ToLower(foregroundProc)
	if lowerProc == "lockapp.exe" || lowerProc == "logonui.exe" {
		return true
	}

	hDesk, _, _ := procOpenInputDesktop.Call(0, 0, uintptr(desktopSwitchDesktop))
	if hDesk == 0 {
		return true
	}
	_, _, _ = procCloseDesktop.Call(hDesk)
	return false
}

func getPowerStatus() (hasBattery bool, percent int, isCharging bool) {
	var sps systemPowerStatus
	ret, _, _ := procGetSystemPowerStatus.Call(uintptr(unsafe.Pointer(&sps)))
	if ret == 0 {
		return false, 0, false
	}
	// BatteryFlag 128 indicates no system battery (e.g. desktop PC).
	if sps.BatteryFlag == 128 || sps.BatteryLifePercent > 100 {
		return false, 0, sps.ACLineStatus == 1
	}
	return true, int(sps.BatteryLifePercent), sps.ACLineStatus == 1
}

// GetOSSnapshot captures all hard OS sensors in a single on-demand pass.
func GetOSSnapshot() OSSnapshot {
	procName, winTitle := GetForegroundApp()
	idle := getIdleDuration()
	locked := isScreenLocked(procName)
	hasBat, batPct, charging := getPowerStatus()
	openApps := getOpenApps()

	return OSSnapshot{
		Timestamp:      time.Now(),
		ProcessName:    procName,
		WindowTitle:    winTitle,
		OpenApps:       openApps,
		IdleDuration:   idle,
		IdleSeconds:    int64(idle.Seconds()),
		IsScreenLocked: locked,
		HasBattery:     hasBat,
		BatteryPercent: batPct,
		IsCharging:     charging,
	}
}


//go:build windows

package services

import (
	"os/exec"
	"strconv"
	"syscall"
)

func configureProcessAttributes(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{
		HideWindow:    true,
		CreationFlags: 0x08000000,
	}
}

func newTaskkillCommand(pid int) *exec.Cmd {
	cmd := exec.Command("taskkill", "/F", "/T", "/PID", strconv.Itoa(pid))
	configureProcessAttributes(cmd)
	return cmd
}

func killProcessTree(cmd *exec.Cmd, pid int) error {
	var err error
	if cmd != nil && cmd.Process != nil {
		err = cmd.Process.Kill()
	}
	if pid > 0 {
		_ = newTaskkillCommand(pid).Run()
	}
	return err
}

//go:build !windows

package services

import "os/exec"

func configureProcessAttributes(cmd *exec.Cmd) {}


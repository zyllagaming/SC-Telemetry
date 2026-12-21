//go:build !windows

package main

import (
	"os/exec"
	"runtime"
)

func openBrowser(url string, _ bool) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func runTray(_ *Hub, _ Config, _ string, _ func()) {
	// System tray is Windows-only; non-Windows runs headless HTTP server.
}

func stopTray() {}

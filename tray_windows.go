//go:build windows

package main

import (
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

// Pure-Go Windows chromeless browser launcher, system tray icon, and StarCitizen.exe watcher.
// Zero CGO required; cross-compiles cleanly with GOOS=windows GOARCH=amd64.

var (
	user32               = windows.NewLazySystemDLL("user32.dll")
	shell32              = windows.NewLazySystemDLL("shell32.dll")
	kernel32             = windows.NewLazySystemDLL("kernel32.dll")
	procRegisterClassEx  = user32.NewProc("RegisterClassExW")
	procCreateWindowEx   = user32.NewProc("CreateWindowExW")
	procDefWindowProc    = user32.NewProc("DefWindowProcW")
	procGetMessage       = user32.NewProc("GetMessageW")
	procTranslateMessage = user32.NewProc("TranslateMessage")
	procDispatchMessage  = user32.NewProc("DispatchMessageW")
	procPostQuitMessage  = user32.NewProc("PostQuitMessage")
	procLoadIcon         = user32.NewProc("LoadIconW")
	procCreatePopupMenu  = user32.NewProc("CreatePopupMenu")
	procAppendMenu       = user32.NewProc("AppendMenuW")
	procTrackPopupMenu   = user32.NewProc("TrackPopupMenu")
	procDestroyMenu      = user32.NewProc("DestroyMenu")
	procGetCursorPos     = user32.NewProc("GetCursorPos")
	procSetForegroundWnd = user32.NewProc("SetForegroundWindow")
	procPostMessage      = user32.NewProc("PostMessageW")
	procShellNotifyIcon  = shell32.NewProc("Shell_NotifyIconW")
	procGetModuleHandle  = kernel32.NewProc("GetModuleHandleW")
)

const (
	wmDestroy        = 0x0002
	wmCommand        = 0x0111
	wmUser           = 0x0400
	wmTray           = wmUser + 1
	wmLButtonDblClk  = 0x0203
	wmLButtonUp      = 0x0202
	wmRButtonUp      = 0x0205
	nimAdd           = 0x00000000
	nimDelete        = 0x00000002
	nifMessage       = 0x00000001
	nifIcon          = 0x00000002
	nifTip           = 0x00000004
	mfString         = 0x00000000
	mfSeparator      = 0x00000800
	mfChecked        = 0x00000008
	tpmRightButton   = 0x0002
	tpmBottomAlign   = 0x0020
	idiApplication   = 32512
	cmdOpenDash      = 1001
	cmdOpenChyron    = 1002
	cmdToggleAutoSC  = 1003
	cmdToggleStartup = 1004
	cmdToggleDemo    = 1005
	cmdQuit          = 1099
)

const runRegKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Run"

type wndClassEx struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type point struct{ x, y int32 }

type msg struct {
	hwnd    uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      point
}

type notifyIconData struct {
	cbSize           uint32
	hWnd             uintptr
	uID              uint32
	uFlags           uint32
	uCallbackMessage uint32
	hIcon            uintptr
	szTip            [128]uint16
}

func findAppBrowser() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LOCALAPPDATA"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LOCALAPPDATA"), "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
	}
	for _, p := range candidates {
		if p != "" {
			if _, err := os.Stat(p); err == nil {
				return p
			}
		}
	}
	return ""
}

// openBrowser launches a clean chromeless window (no URL bar, tabs, or bookmarks) via Edge/Chrome --app mode.
func openBrowser(url string, fullscreen bool) {
	if bin := findAppBrowser(); bin != "" {
		args := []string{"--app=" + url}
		if fullscreen {
			args = append(args, "--start-fullscreen")
		}
		cmd := exec.Command(bin, args...)
		if err := cmd.Start(); err == nil {
			return
		}
	}
	_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

func isStartWithWindowsEnabled() bool {
	k, err := registry.OpenKey(registry.CURRENT_USER, runRegKey, registry.QUERY_VALUE)
	if err != nil {
		return false
	}
	defer k.Close()
	v, _, err := k.GetStringValue("ZG_SC_Telemetry")
	return err == nil && strings.TrimSpace(v) != ""
}

func setStartWithWindows(enable bool) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, runRegKey, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	if !enable {
		err = k.DeleteValue("ZG_SC_Telemetry")
		if err == registry.ErrNotExist {
			return nil
		}
		return err
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	return k.SetStringValue("ZG_SC_Telemetry", "\""+exe+"\" -open=false")
}

func isStarCitizenRunning() bool {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return false
	}
	defer windows.CloseHandle(snap)
	var pe windows.ProcessEntry32
	pe.Size = uint32(unsafe.Sizeof(pe))
	if err := windows.Process32First(snap, &pe); err != nil {
		return false
	}
	for {
		name := windows.UTF16ToString(pe.ExeFile[:])
		if strings.EqualFold(name, "StarCitizen.exe") {
			return true
		}
		if err := windows.Process32Next(snap, &pe); err != nil {
			break
		}
	}
	return false
}

type trayState struct {
	mu         sync.Mutex
	hub        *Hub
	cfg        Config
	localURL   string
	autoOpenSC bool
	onQuit     func()
	hwnd       uintptr
}

var activeTray *trayState

func runTray(hub *Hub, cfg Config, localURL string, onQuit func()) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	autoSC := true
	if cfg.AutoOpenOnSC != nil {
		autoSC = *cfg.AutoOpenOnSC
	}
	ts := &trayState{
		hub:        hub,
		cfg:        cfg,
		localURL:   localURL,
		autoOpenSC: autoSC,
		onQuit:     onQuit,
	}
	activeTray = ts

	go func() {
		wasRunning := isStarCitizenRunning()
		for {
			time.Sleep(3 * time.Second)
			running := isStarCitizenRunning()
			ts.mu.Lock()
			enabled := ts.autoOpenSC
			fs := ts.cfg.Fullscreen
			url := ts.localURL
			ts.mu.Unlock()
			if enabled && running && !wasRunning {
				log.Printf("StarCitizen.exe detected — opening chromeless telemetry window")
				openBrowser(url, fs)
			}
			wasRunning = running
		}
	}()

	hInst, _, _ := procGetModuleHandle.Call(0)
	className, _ := syscall.UTF16PtrFromString("ZGTelemetryTrayClass")
	hIcon, _, _ := procLoadIcon.Call(0, uintptr(idiApplication))

	wc := wndClassEx{
		cbSize:        uint32(unsafe.Sizeof(wndClassEx{})),
		lpfnWndProc:   syscall.NewCallback(trayWndProc),
		hInstance:     hInst,
		hIcon:         hIcon,
		lpszClassName: className,
	}
	procRegisterClassEx.Call(uintptr(unsafe.Pointer(&wc)))

	hwnd, _, _ := procCreateWindowEx.Call(
		0,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(className)),
		0, 0, 0, 0, 0, 0, 0, hInst, 0,
	)
	if hwnd == 0 {
		return
	}
	ts.hwnd = hwnd

	var nid notifyIconData
	nid.cbSize = uint32(unsafe.Sizeof(nid))
	nid.hWnd = hwnd
	nid.uID = 1
	nid.uFlags = nifMessage | nifIcon | nifTip
	nid.uCallbackMessage = wmTray
	nid.hIcon = hIcon
	tip, _ := syscall.UTF16FromString("ZG Telemetry Deck (Star Citizen 5.0)")
	copy(nid.szTip[:], tip)
	procShellNotifyIcon.Call(nimAdd, uintptr(unsafe.Pointer(&nid)))
	defer procShellNotifyIcon.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))

	var m msg
	for {
		ret, _, _ := procGetMessage.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		procDispatchMessage.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func appendMenuItem(menu uintptr, flags uint32, id uintptr, text string) {
	p, _ := syscall.UTF16PtrFromString(text)
	procAppendMenu.Call(menu, uintptr(flags), id, uintptr(unsafe.Pointer(p)))
}

func showTrayMenu(hwnd uintptr) {
	menu, _, _ := procCreatePopupMenu.Call()
	if menu == 0 {
		return
	}
	defer procDestroyMenu.Call(menu)

	ts := activeTray
	ts.mu.Lock()
	autoSC := ts.autoOpenSC
	ts.mu.Unlock()
	ts.hub.mu.Lock()
	demoOn := ts.hub.demo
	ts.hub.mu.Unlock()
	startupOn := isStartWithWindowsEnabled()

	appendMenuItem(menu, mfString, cmdOpenDash, "Open Telemetry Window (Chromeless)")
	appendMenuItem(menu, mfString, cmdOpenChyron, "Open OBS Chyron Preview")
	procAppendMenu.Call(menu, mfSeparator, 0, 0)

	fAuto := uint32(mfString)
	if autoSC {
		fAuto |= mfChecked
	}
	appendMenuItem(menu, fAuto, cmdToggleAutoSC, "Auto-Open when Star Citizen Starts")

	fStart := uint32(mfString)
	if startupOn {
		fStart |= mfChecked
	}
	appendMenuItem(menu, fStart, cmdToggleStartup, "Start with Windows")

	fDemo := uint32(mfString)
	if demoOn {
		fDemo |= mfChecked
	}
	appendMenuItem(menu, fDemo, cmdToggleDemo, "Demo Mode")

	procAppendMenu.Call(menu, mfSeparator, 0, 0)
	appendMenuItem(menu, mfString, cmdQuit, "Quit ZG Telemetry")

	var pt point
	procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	procSetForegroundWnd.Call(hwnd)
	procTrackPopupMenu.Call(menu, tpmRightButton|tpmBottomAlign, uintptr(pt.x), uintptr(pt.y), 0, hwnd, 0)
	procPostMessage.Call(hwnd, 0, 0, 0)
}

func trayWndProc(hwnd uintptr, uMsg uint32, wParam, lParam uintptr) uintptr {
	ts := activeTray
	switch uMsg {
	case wmTray:
		switch uint32(lParam) {
		case wmRButtonUp:
			showTrayMenu(hwnd)
			return 0
		case wmLButtonDblClk, wmLButtonUp:
			if ts != nil {
				openBrowser(ts.localURL, ts.cfg.Fullscreen)
			}
			return 0
		}
	case wmCommand:
		id := uint32(wParam & 0xffff)
		if ts != nil {
			switch id {
			case cmdOpenDash:
				openBrowser(ts.localURL, ts.cfg.Fullscreen)
			case cmdOpenChyron:
				openBrowser(ts.localURL+"chyron?pos=top&autohide=0", false)
			case cmdToggleAutoSC:
				ts.mu.Lock()
				ts.autoOpenSC = !ts.autoOpenSC
				ts.mu.Unlock()
			case cmdToggleStartup:
				_ = setStartWithWindows(!isStartWithWindowsEnabled())
			case cmdToggleDemo:
				ts.hub.mu.Lock()
				next := !ts.hub.demo
				ts.hub.mu.Unlock()
				ts.hub.setDemo(next)
			case cmdQuit:
				procPostQuitMessage.Call(0)
				if ts.onQuit != nil {
					go ts.onQuit()
				}
			}
		}
		return 0
	case wmDestroy:
		procPostQuitMessage.Call(0)
		return 0
	}
	ret, _, _ := procDefWindowProc.Call(hwnd, uintptr(uMsg), wParam, lParam)
	return ret
}

func stopTray() {
	ts := activeTray
	if ts == nil || ts.hwnd == 0 {
		return
	}
	var nid notifyIconData
	nid.cbSize = uint32(unsafe.Sizeof(nid))
	nid.hWnd = ts.hwnd
	nid.uID = 1
	procShellNotifyIcon.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))
	procPostMessage.Call(ts.hwnd, wmDestroy, 0, 0)
}

package main

import (
	"context"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

func isLoopbackAddr(remoteAddr string) bool {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		host = remoteAddr
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return ip != nil && ip.IsLoopback()
}

func main() {
	cfg := loadConfig()
	port := flag.Int("port", cfg.Port, "local HTTP port")
	demo := flag.Bool("demo", cfg.Demo, "start with Demo Mode on")
	scene := flag.String("demo-scene", "", "lock demo to one scene (e.g. anvil, turret, cyclone, standby, aegis, drake, argo, salvage, ground, onfoot)")
	open := flag.Bool("open", cfg.OpenBrowser, "open the dashboard in a chromeless window")
	fullscreen := flag.Bool("fullscreen", cfg.Fullscreen, "launch chromeless window in fullscreen mode")
	lan := flag.Bool("lan", cfg.AllowLAN, "bind 0.0.0.0 for local LAN tablet/sim-pit access (default local-only 127.0.0.1)")
	addr := flag.String("game", cfg.GameAddress, "Star Citizen telemetry gRPC address")
	flag.Parse()

	logFile, err := os.OpenFile(filepath.Join(exeDir(), "zg_telemetry.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err == nil {
		log.SetOutput(ioMulti(logFile))
	}

	ps := &passSource{cfg: cfg}
	hub := newHub(*demo, strings.ToLower(strings.TrimSpace(*scene)), cfg)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go runLive(ctx, hub, ps, *addr)
	go runDemo(ctx, hub)
	go func() { // refresh passphrase origin shown in the UI
		for {
			_, from := ps.get()
			hub.mu.Lock()
			hub.passFrom = from
			hub.mu.Unlock()
			select {
			case <-ctx.Done():
				return
			case <-time.After(5 * time.Second):
			}
		}
	}()

	sub, _ := fs.Sub(webFS, "web")
	static := http.FileServer(http.FS(sub))
	mux := http.NewServeMux()
	serve := func(name string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			b, err := fs.ReadFile(sub, name)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			w.Write(b)
		}
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			static.ServeHTTP(w, r)
			return
		}
		serve("dashboard.html")(w, r)
	})
	mux.HandleFunc("/portrait", serve("dashboard.html"))
	mux.HandleFunc("/chyron", serve("chyron.html"))

	mux.HandleFunc("/events", func(w http.ResponseWriter, r *http.Request) {
		fl, ok := w.(http.Flusher)
		if !ok {
			http.Error(w, "streaming unsupported", 500)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Connection", "keep-alive")

		// Dedicated per-client demo stream when ?scene= is explicitly requested
		if sc := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("scene"))); sc != "" {
			sim := &demoSim{start: time.Now(), scene: sc}
			send := func() {
				snap := hub.applySessionPrefs(sim.frame(time.Now()))
				b, _ := jsonMarshal(snap)
				fmt.Fprintf(w, "data: %s\n\n", b)
				fl.Flush()
			}
			send()
			tk := time.NewTicker(100 * time.Millisecond)
			defer tk.Stop()
			for {
				select {
				case <-r.Context().Done():
					return
				case <-tk.C:
					send()
				}
			}
		}

		ch, first := hub.subscribe()
		defer hub.unsubscribe(ch)
		fmt.Fprintf(w, "data: %s\n\n", first)
		fl.Flush()
		ka := time.NewTicker(15 * time.Second)
		defer ka.Stop()
		for {
			select {
			case <-r.Context().Done():
				return
			case b := <-ch:
				fmt.Fprintf(w, "data: %s\n\n", b)
				fl.Flush()
			case <-ka.C:
				fmt.Fprint(w, ": ping\n\n")
				fl.Flush()
			}
		}
	})

	mux.HandleFunc("/api/state", func(w http.ResponseWriter, r *http.Request) {
		if sc := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("scene"))); sc != "" {
			sim := &demoSim{start: time.Now(), scene: sc}
			b, _ := jsonMarshal(hub.applySessionPrefs(sim.frame(time.Now())))
			w.Header().Set("Content-Type", "application/json")
			w.Write(b)
			return
		}
		hub.mu.Lock()
		b, _ := jsonMarshal(hub.current())
		hub.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Write(b)
	})

	mux.HandleFunc("/api/raw", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(hub.rawSnapshot())
	})

	mux.HandleFunc("/api/config", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == http.MethodGet {
			b, _ := jsonMarshal(hub.getSessionPrefs())
			w.Write(b)
			return
		}
		if r.Method == http.MethodPost {
			cur := hub.getSessionPrefs()
			var body struct {
				WebShowSessionDelta  *bool `json:"web_show_session_delta"`
				WebShowSessionDeaths *bool `json:"web_show_session_deaths"`
				ObsShowSessionDelta  *bool `json:"obs_show_session_delta"`
				ObsShowSessionDeaths *bool `json:"obs_show_session_deaths"`
			}
			if err := decodeJSON(r, &body); err != nil {
				http.Error(w, "bad request", 400)
				return
			}
			if body.WebShowSessionDelta != nil {
				cur.WebShowSessionDelta = *body.WebShowSessionDelta
			}
			if body.WebShowSessionDeaths != nil {
				cur.WebShowSessionDeaths = *body.WebShowSessionDeaths
			}
			if body.ObsShowSessionDelta != nil {
				cur.ObsShowSessionDelta = *body.ObsShowSessionDelta
			}
			if body.ObsShowSessionDeaths != nil {
				cur.ObsShowSessionDeaths = *body.ObsShowSessionDeaths
			}
			updatedCfg := hub.setSessionPrefs(cur)
			_ = saveConfig(updatedCfg)
			b, _ := jsonMarshal(cur)
			w.Write(b)
			return
		}
		http.Error(w, "GET or POST only", 405)
	})

	mux.HandleFunc("/api/session/reset", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", 405)
			return
		}
		hub.resetSession()
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"ok":true}`))
	})

	mux.HandleFunc("/api/scenes", func(w http.ResponseWriter, r *http.Request) {
		b, _ := jsonMarshal(demoSceneCatalog)
		w.Header().Set("Content-Type", "application/json")
		w.Write(b)
	})

	mux.HandleFunc("/api/demo", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", 405)
			return
		}
		hub.mu.Lock()
		on := hub.demo
		hub.mu.Unlock()
		if q := r.URL.Query().Get("on"); q != "" {
			on = q == "1" || q == "true"
		} else if r.URL.Query().Get("scene") == "" {
			on = !on
		}
		if sc := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("scene"))); sc != "" {
			hub.setDemoScene(sc)
			on = true
		}
		hub.setDemo(on)
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"demo":%v,"scene":%q}`, on, hub.getDemoScene())
	})

	mux.HandleFunc("/api/passphrase", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", 405)
			return
		}
		var body struct {
			Passphrase string `json:"passphrase"`
		}
		if err := decodeJSON(r, &body); err != nil {
			http.Error(w, "bad request", 400)
			return
		}
		if body.Passphrase != "" && !validPassphrase(strings.TrimSpace(body.Passphrase)) {
			http.Error(w, "passphrase must be 1-128 printable ASCII characters", 400)
			return
		}
		ps.setManual(body.Passphrase)
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"ok":true}`))
	})

	host := "127.0.0.1"
	if *lan {
		host = "0.0.0.0"
	}
	listen := fmt.Sprintf("%s:%d", host, *port)
	localURL := fmt.Sprintf("http://127.0.0.1:%d/", *port)
	ln, err := net.Listen("tcp", listen)
	if err != nil {
		// Already running? Just open the dashboard.
		if c, derr := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", *port), time.Second); derr == nil {
			c.Close()
			log.Printf("ZG SC Telemetry already running on %s", localURL)
			if *open {
				openBrowser(localURL, *fullscreen)
			}
			return
		}
		log.Fatalf("cannot listen on %s: %v", listen, err)
	}

	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	var shutdownOnce sync.Once
	shutdownApp := func() {
		shutdownOnce.Do(func() {
			log.Printf("ZG SC Telemetry shutting down cleanly...")
			cancel()
			stopTray()
			sctx, scancel := context.WithTimeout(context.Background(), 1500*time.Millisecond)
			_ = srv.Shutdown(sctx)
			scancel()
			os.Exit(0)
		})
	}

	mux.HandleFunc("/api/shutdown", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", 405)
			return
		}
		if !isLoopbackAddr(r.RemoteAddr) {
			http.Error(w, "localhost only", 403)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"ok":true,"shuttingDown":true}`))
		if fl, ok := w.(http.Flusher); ok {
			fl.Flush()
		}
		go func() {
			time.Sleep(80 * time.Millisecond)
			shutdownApp()
		}()
	})

	log.Printf("ZG SC Telemetry %s: dashboard %s  chyron %schyron  (bind=%s demo=%v lan=%v)",
		version, localURL, localURL, listen, *demo, *lan)
	if *open {
		go func() {
			time.Sleep(400 * time.Millisecond)
			openBrowser(localURL, *fullscreen)
		}()
	}
	go runTray(hub, cfg, localURL, shutdownApp)
	if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

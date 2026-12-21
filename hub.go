package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"strings"
	"sync"
	"time"

	pb "zg-sc-telemetry/gen/telemetry"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/encoding/protojson"
)

// ---------- hub: holds latest snapshots and pushes them to SSE clients ----------

type Hub struct {
	mu           sync.Mutex
	cfg          Config
	live         *Snapshot
	liveAt       time.Time
	status       string
	message      string
	passFrom     string
	demo         bool
	demoScene    string
	demoSnap     *Snapshot
	lastRaw      []byte
	subs         map[chan []byte]bool

	// Session tracking (live)
	sessionStartUec *int64
	sessionLastUec  *int64
	sessionDeaths   uint32
	sessionIncaps   uint32
	sessionPrefs    SessionPrefs
}

func newHub(demo bool, scene string, cfg Config) *Hub {
	return &Hub{
		cfg:       cfg,
		status:    "connecting",
		demo:      demo,
		demoScene: scene,
		subs:      map[chan []byte]bool{},
		sessionPrefs: SessionPrefs{
			WebShowSessionDelta:  boolOr(cfg.WebShowSessionDelta, true),
			WebShowSessionDeaths: boolOr(cfg.WebShowSessionDeaths, true),
			ObsShowSessionDelta:  boolOr(cfg.ObsShowSessionDelta, false),
			ObsShowSessionDeaths: boolOr(cfg.ObsShowSessionDeaths, false),
		},
	}
}

func (h *Hub) attachSessionLocked(c *Snapshot, isDemo bool) {
	if isDemo && c.Session != nil {
		sc := *c.Session
		sc.WebDelta = h.sessionPrefs.WebShowSessionDelta
		sc.WebDeaths = h.sessionPrefs.WebShowSessionDeaths
		sc.ObsDelta = h.sessionPrefs.ObsShowSessionDelta
		sc.ObsDeaths = h.sessionPrefs.ObsShowSessionDeaths
		c.Session = &sc
		return
	}
	var delta *int64
	if h.sessionStartUec != nil && h.sessionLastUec != nil {
		d := *h.sessionLastUec - *h.sessionStartUec
		delta = &d
	}
	c.Session = &SessionOut{
		UecDelta:  delta,
		Deaths:    h.sessionDeaths,
		Incaps:    h.sessionIncaps,
		WebDelta:  h.sessionPrefs.WebShowSessionDelta,
		WebDeaths: h.sessionPrefs.WebShowSessionDeaths,
		ObsDelta:  h.sessionPrefs.ObsShowSessionDelta,
		ObsDeaths: h.sessionPrefs.ObsShowSessionDeaths,
	}
}

func (h *Hub) applySessionPrefs(s *Snapshot) *Snapshot {
	h.mu.Lock()
	defer h.mu.Unlock()
	c := *s
	c.PassFrom = h.passFrom
	h.attachSessionLocked(&c, c.Source == "demo")
	return &c
}

func (h *Hub) current() *Snapshot {
	if h.demo && h.demoSnap != nil {
		c := *h.demoSnap
		c.PassFrom = h.passFrom
		h.attachSessionLocked(&c, true)
		return &c
	}
	if h.live != nil && time.Since(h.liveAt) < 3*time.Second && h.status == "live" {
		c := *h.live
		c.PassFrom = h.passFrom
		h.attachSessionLocked(&c, false)
		return &c
	}
	s := &Snapshot{
		Version:  version,
		Source:   "live",
		Status:   h.status,
		Message:  h.message,
		PassFrom: h.passFrom,
	}
	h.attachSessionLocked(s, false)
	return s
}

func (h *Hub) broadcast() {
	b, _ := json.Marshal(h.current())
	for ch := range h.subs {
		select {
		case ch <- b:
		default: // slow client: drop this frame
		}
	}
}

func (h *Hub) setLive(s *Snapshot, raw []byte, newDeaths, newIncaps uint32) {
	h.mu.Lock()
	h.live, h.liveAt, h.status, h.message, h.lastRaw = s, time.Now(), "live", "", raw
	if s.Actor != nil {
		bal := s.Actor.UecBalance
		if h.sessionStartUec == nil && bal > 0 {
			v := bal
			h.sessionStartUec = &v
		}
		if h.sessionStartUec != nil {
			v := bal
			h.sessionLastUec = &v
		}
	}
	h.sessionDeaths += newDeaths
	h.sessionIncaps += newIncaps
	if !h.demo {
		h.broadcast()
	}
	h.mu.Unlock()
}

func (h *Hub) getSessionPrefs() SessionPrefs {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.sessionPrefs
}

func (h *Hub) setSessionPrefs(p SessionPrefs) Config {
	h.mu.Lock()
	h.sessionPrefs = p
	h.cfg.WebShowSessionDelta = boolPtr(p.WebShowSessionDelta)
	h.cfg.WebShowSessionDeaths = boolPtr(p.WebShowSessionDeaths)
	h.cfg.ObsShowSessionDelta = boolPtr(p.ObsShowSessionDelta)
	h.cfg.ObsShowSessionDeaths = boolPtr(p.ObsShowSessionDeaths)
	cfgCopy := h.cfg
	h.broadcast()
	h.mu.Unlock()
	return cfgCopy
}

func (h *Hub) resetSession() {
	h.mu.Lock()
	if h.live != nil && h.live.Actor != nil && h.live.Actor.UecBalance > 0 {
		v := h.live.Actor.UecBalance
		h.sessionStartUec = &v
		v2 := v
		h.sessionLastUec = &v2
	} else {
		h.sessionStartUec = nil
		h.sessionLastUec = nil
	}
	h.sessionDeaths = 0
	h.sessionIncaps = 0
	h.broadcast()
	h.mu.Unlock()
}

func (h *Hub) setStatus(st, msg, passFrom string) {
	h.mu.Lock()
	h.status, h.message = st, msg
	if passFrom != "" {
		h.passFrom = passFrom
	}
	if !h.demo {
		h.broadcast()
	}
	h.mu.Unlock()
}

func (h *Hub) setDemoSnap(s *Snapshot) {
	h.mu.Lock()
	h.demoSnap = s
	if h.demo {
		h.broadcast()
	}
	h.mu.Unlock()
}

func (h *Hub) setDemo(on bool) {
	h.mu.Lock()
	h.demo = on
	h.broadcast()
	h.mu.Unlock()
}

func (h *Hub) setDemoScene(scene string) {
	h.mu.Lock()
	h.demoScene = scene
	h.mu.Unlock()
}

func (h *Hub) getDemoScene() string {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.demoScene
}

func (h *Hub) subscribe() (chan []byte, []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	ch := make(chan []byte, 4)
	h.subs[ch] = true
	b, _ := json.Marshal(h.current())
	return ch, b
}

func (h *Hub) rawSnapshot() []byte {
	h.mu.Lock()
	defer h.mu.Unlock()
	cur := h.current()
	out := map[string]any{
		"source":     cur.Source,
		"status":     cur.Status,
		"normalized": cur,
	}
	if !h.demo && len(h.lastRaw) > 0 {
		out["rawProto"] = json.RawMessage(h.lastRaw)
	}
	b, _ := json.MarshalIndent(out, "", "  ")
	return b
}

func (h *Hub) unsubscribe(ch chan []byte) {
	h.mu.Lock()
	delete(h.subs, ch)
	h.mu.Unlock()
}

// ---------- live gRPC client (read-only TelemetryStream; never calls TriggerGameAction) ----------

type bearer struct {
	ps *passSource
}

func (b bearer) GetRequestMetadata(ctx context.Context, uri ...string) (map[string]string, error) {
	p, _ := b.ps.get()
	if p == "" {
		return nil, nil
	}
	return map[string]string{"authorization": "Bearer " + p}, nil
}

func (b bearer) RequireTransportSecurity() bool { return false }

func runLive(ctx context.Context, h *Hub, ps *passSource, addr string) {
	backoff := time.Second
	var contract *pb.ContractDetails
	var events []EventOut
	for ctx.Err() == nil {
		_, from := ps.get()
		conn, err := grpc.NewClient(addr,
			grpc.WithTransportCredentials(insecure.NewCredentials()),
			grpc.WithPerRPCCredentials(bearer{ps}))
		if err != nil {
			h.setStatus("offline", "Could not create client: "+err.Error(), from)
			time.Sleep(backoff)
			continue
		}
		client := pb.NewGameTelemetryServiceClient(conn)
		sctx, cancel := context.WithCancel(ctx)
		stream, err := client.TelemetryStream(sctx, &pb.TelemetryStreamRequest{})
		if err == nil {
			for {
				frame, rerr := stream.Recv()
				if rerr != nil {
					err = rerr
					break
				}
				backoff = time.Second
				var deaths, incaps uint32
				if ev := frame.GetEvents(); ev != nil {
					for _, e := range ev.GetEvents() {
						switch e.GetType() {
						case pb.GameEvent_GAME_EVENT_TYPE_ACTOR_DEAD:
							deaths++
						case pb.GameEvent_GAME_EVENT_TYPE_ACTOR_DOWNED:
							incaps++
						}
					}
				}
				rawB, _ := protojson.MarshalOptions{EmitUnpopulated: false}.Marshal(frame)
				h.setLive(normalize(frame, &contract, &events), rawB, deaths, incaps)
			}
			log.Printf("telemetry stream ended: %s", status.Code(err))
		}
		cancel()
		conn.Close()
		pass, from := ps.get()
		st, msg := classify(err, pass != "")
		h.setStatus(st, msg, from)
		select {
		case <-ctx.Done():
			return
		case <-time.After(backoff):
		}
		if backoff < 8*time.Second {
			backoff *= 2
		}
	}
}

func classify(err error, havePass bool) (string, string) {
	if err == nil || errors.Is(err, io.EOF) {
		return "offline", "Star Citizen closed the telemetry stream. Waiting for reconnect..."
	}
	s, _ := status.FromError(err)
	switch s.Code() {
	case codes.Unauthenticated:
		if !havePass {
			return "auth", "No telemetry passphrase found. Enable Game Telemetry in Star Citizen (Options → Comms, FOIP, VR & Head Tracking), or enter it under Setup."
		}
		return "auth", "Star Citizen rejected the passphrase. If you regenerated it, it is re-read from your profile automatically; otherwise enter it under Setup."
	case codes.ResourceExhausted:
		return "auth", "Too many wrong passphrases; the game is pausing connections. Retrying..."
	case codes.Unavailable:
		if strings.Contains(strings.ToLower(s.Message()), "passphrase") {
			return "auth", "Star Citizen has no telemetry passphrase yet. Enable Game Telemetry in Options → Comms, FOIP, VR & Head Tracking."
		}
		return "offline", "Waiting for Star Citizen on 127.0.0.1:2942 — launch the game with Game Telemetry enabled to connect automatically."
	}
	return "offline", "Telemetry error: " + s.Message()
}

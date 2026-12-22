// ZG SC Telemetry v2 - local Star Citizen 5.0 telemetry bridge (Display-Only).
// Reads the game's Telemetry API (gRPC on 127.0.0.1:2942) and serves an auto-formatting,
// manufacturer-themed cockpit dashboard (/) and OBS chyron (/chyron) over local HTTP + SSE.
// Strictly read-only: never invokes TriggerGameAction or ListTriggerableActions (CIG Sec. 4).
package main

import (
	"embed"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	pb "zg-sc-telemetry/gen/telemetry"
)

//go:embed web
var webFS embed.FS

const version = "4.0.4"

// ---------- config ----------

type Config struct {
	Port                 int      `json:"port"`
	GameAddress          string   `json:"gameAddress"`
	Passphrase           string   `json:"passphrase"`
	GameRoots            []string `json:"gameRoots"`
	Demo                 bool     `json:"demo"`
	OpenBrowser          bool     `json:"openBrowser"`
	AllowLAN             bool     `json:"allow_lan"`
	ChyronAutohide       *bool    `json:"chyronAutohide"`
	Fullscreen           bool     `json:"fullscreen"`
	AutoOpenOnSC         *bool    `json:"autoOpenOnSC"`
	WebShowSessionDelta  *bool    `json:"web_show_session_delta,omitempty"`
	WebShowSessionDeaths *bool    `json:"web_show_session_deaths,omitempty"`
	ObsShowSessionDelta  *bool    `json:"obs_show_session_delta,omitempty"`
	ObsShowSessionDeaths *bool    `json:"obs_show_session_deaths,omitempty"`
}

func boolPtr(v bool) *bool { return &v }
func boolOr(p *bool, def bool) bool {
	if p == nil {
		return def
	}
	return *p
}

func saveConfig(cfg Config) error {
	b, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(exeDir(), "config.json"), b, 0644)
}

func defaultConfig() Config {
	return Config{Port: 8765, GameAddress: "127.0.0.1:2942", OpenBrowser: true, AllowLAN: false}
}

func exeDir() string {
	exe, err := os.Executable()
	if err != nil {
		return "."
	}
	return filepath.Dir(exe)
}

func loadConfig() Config {
	cfg := defaultConfig()
	b, err := os.ReadFile(filepath.Join(exeDir(), "config.json"))
	if err == nil {
		if err := json.Unmarshal(b, &cfg); err != nil {
			log.Printf("config.json could not be read (%v); using defaults", err)
			cfg = defaultConfig()
		}
	}
	if cfg.Port == 0 {
		cfg.Port = 8765
	}
	if cfg.GameAddress == "" {
		cfg.GameAddress = "127.0.0.1:2942"
	}
	return cfg
}

// ---------- multi-drive & multi-channel passphrase discovery ----------

type passSource struct {
	mu     sync.Mutex
	manual string // set from the dashboard, kept in memory only
	cfg    Config
}

var scChannels = []string{"LIVE", "PTU", "EPTU", "TECH-PREVIEW", "HOTFIX"}

func (ps *passSource) roots() []string {
	var roots []string
	roots = append(roots, ps.cfg.GameRoots...)
	if runtime.GOOS == "windows" {
		for d := byte('C'); d <= byte('Z'); d++ {
			driveRoot := fmt.Sprintf("%c:\\", d)
			if _, err := os.Stat(driveRoot); err != nil {
				continue
			}
			for _, ch := range scChannels {
				roots = append(roots,
					fmt.Sprintf("%c:\\StarCitizen\\%s", d, ch),
					fmt.Sprintf("%c:\\Program Files\\Roberts Space Industries\\StarCitizen\\%s", d, ch),
					fmt.Sprintf("%c:\\Roberts Space Industries\\StarCitizen\\%s", d, ch),
					fmt.Sprintf("%c:\\Games\\StarCitizen\\%s", d, ch),
					fmt.Sprintf("%c:\\Games\\Roberts Space Industries\\StarCitizen\\%s", d, ch),
				)
			}
		}
	}
	return roots
}

type profileEntry struct {
	path    string
	channel string
	modTime time.Time
}

func (ps *passSource) discoverProfiles() []profileEntry {
	var entries []profileEntry
	seen := map[string]bool{}
	for _, root := range ps.roots() {
		if _, err := os.Stat(root); err != nil {
			continue
		}
		pattern := filepath.Join(root, "USER", "Client", "*", "Profiles", "default", "attributes.xml")
		matches, _ := filepath.Glob(pattern)
		ch := filepath.Base(root)
		for _, m := range matches {
			if seen[m] {
				continue
			}
			seen[m] = true
			var mt time.Time
			if st, err := os.Stat(m); err == nil {
				mt = st.ModTime()
			}
			entries = append(entries, profileEntry{path: m, channel: ch, modTime: mt})
		}
	}
	sort.Slice(entries, func(i, j int) bool {
		return entries[i].modTime.After(entries[j].modTime)
	})
	return entries
}

func readProfilePassphrase(file string) string {
	f, err := os.Open(file)
	if err != nil {
		return ""
	}
	defer f.Close()
	dec := xml.NewDecoder(f)
	for {
		tok, err := dec.Token()
		if err != nil {
			return ""
		}
		if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "Attr" {
			name, val := "", ""
			for _, a := range se.Attr {
				switch a.Name.Local {
				case "name":
					name = a.Value
				case "value":
					val = a.Value
				}
			}
			if name == "GameTelemetryPassphrase" {
				return strings.TrimSpace(val)
			}
		}
	}
}

func validPassphrase(p string) bool {
	if p == "" || len(p) > 128 {
		return false
	}
	for i := 0; i < len(p); i++ {
		if p[i] < 0x20 || p[i] > 0x7e {
			return false
		}
	}
	return true
}

// get returns the passphrase and where it came from. Never logs the value.
func (ps *passSource) get() (string, string) {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	if validPassphrase(ps.manual) {
		return ps.manual, "entered in dashboard"
	}
	if v := strings.TrimSpace(os.Getenv("SC_TELEMETRY_PASSPHRASE")); validPassphrase(v) {
		return v, "environment variable"
	}
	if v := strings.TrimSpace(ps.cfg.Passphrase); validPassphrase(v) {
		return v, "config.json"
	}
	for _, e := range ps.discoverProfiles() {
		if v := readProfilePassphrase(e.path); validPassphrase(v) {
			return v, fmt.Sprintf("Star Citizen %s profile (auto)", e.channel)
		}
	}
	return "", "not found"
}

func (ps *passSource) setManual(p string) {
	ps.mu.Lock()
	ps.manual = strings.TrimSpace(p)
	ps.mu.Unlock()
}

// ---------- normalized snapshot sent to browsers (full SC 5.0 proto) ----------

type Gauge struct {
	Cur float64 `json:"cur"`
	Max float64 `json:"max"`
}

type Avail struct {
	En  bool `json:"en"`
	Act bool `json:"act"`
}

type Ann struct {
	Name  string `json:"name"`
	State string `json:"state"` // nominal | off | minor | minor-flash | major | major-flash
}

type EventOut struct {
	Type string `json:"type"`
	AtMs int64  `json:"atMs"`
}

type Snapshot struct {
	Version   string `json:"version"`
	Source    string `json:"source"` // live | demo
	Status    string `json:"status"` // live | demo | connecting | offline | auth
	DemoScene string `json:"demoScene,omitempty"`
	Message   string `json:"message"`
	PassFrom  string `json:"passFrom"`
	Seq       uint64 `json:"seq"`
	UpdatedMs int64  `json:"updatedMs"`

	Game    *GameOut    `json:"game"`
	Actor   *ActorOut   `json:"actor"`
	Vehicle *VehicleOut `json:"vehicle"`
	Weapons       *WeaponsOut       `json:"weapons,omitempty"`
	Turret        *TurretOut        `json:"turret,omitempty"`
	ForceFeedback *ForceFeedbackOut `json:"forceFeedback,omitempty"`
	Session       *SessionOut       `json:"session,omitempty"`
	Events        []EventOut        `json:"events,omitempty"`

	// Derived convenience flags
	InVehicle    bool   `json:"inVehicle"`
	ShowChyron   bool   `json:"showChyron"`
	ResolvedMode string `json:"resolvedMode,omitempty"`
}

type GameOut struct {
	State          string   `json:"state"`
	MenuOpen       bool     `json:"menuOpen"`
	Mode           string   `json:"mode"`
	FPS            *float64 `json:"fps"`
	FrameMs        *float64 `json:"frameMs"`
	MainThreadMs   *float64 `json:"mainThreadMs,omitempty"`
	RenderThreadMs *float64 `json:"renderThreadMs,omitempty"`
	GpuMs          *float64 `json:"gpuMs,omitempty"`
	VramUsedMb     *uint32  `json:"vramUsedMb,omitempty"`
	VramBudgetMb   *uint32  `json:"vramBudgetMb,omitempty"`
	PingMs         *float64 `json:"pingMs"`
	PacketLoss     *float64 `json:"packetLoss,omitempty"`
	ServerFps      *float64 `json:"serverFps,omitempty"`
	ServerHitches  *uint32  `json:"serverHitches,omitempty"`
	Shard          string   `json:"shard"`
	ShardId        string   `json:"shardId,omitempty"`
	UniverseTimeMs *int64   `json:"universeTimeMs,omitempty"`
}

type Vitals struct {
	Health       *Gauge   `json:"health"`
	Oxygen       *Gauge   `json:"oxygen"` // Blood O2 saturation
	Hunger       *Gauge   `json:"hunger"`
	Thirst       *Gauge   `json:"thirst"`
	TempC        *float64 `json:"tempC"`
	TempMaxC     *float64 `json:"tempMaxC,omitempty"`
	HeartRate    float64  `json:"heartRate"`
	Gravity      float64  `json:"gravity"`
	Pressure     float64  `json:"pressure"`
	Intoxication int32    `json:"intoxication"` // 0=sober, 1=mild, 2=intoxicated, 3=overdosed
}

type EnvironmentOut struct {
	ExtTempC   float64 `json:"extTempC"`
	Radiation  float64 `json:"radiation"`
	Breathable bool    `json:"breathable"`
}

type Contract struct {
	ID        string `json:"id,omitempty"`
	Title     string `json:"title"`
	Giver     string `json:"giver"`
	Objective string `json:"objective"`
	Done      uint32 `json:"done"`
	Total     uint32 `json:"total"`
	EndsAtMs  *int64 `json:"endsAtMs,omitempty"`
}

type ActorOut struct {
	Player       string          `json:"player"`
	Locomotion   string          `json:"locomotion"`
	CrewRole     string          `json:"crewRole"`
	Seat         string          `json:"seat"`
	OperatorMode string          `json:"operatorMode"`
	UecBalance   int64           `json:"uecBalance"`
	Location     []string        `json:"location"`
	Jurisdiction string          `json:"jurisdiction"`
	Armistice    bool            `json:"armistice"`
	CrimeStat    uint32          `json:"crimeStat"`
	Vitals       *Vitals         `json:"vitals"`
	Environment  *EnvironmentOut `json:"environment,omitempty"`
	Contract     *Contract       `json:"contract"`
}

type DoorsOut struct {
	Open string `json:"open"` // OPENED | CLOSED
	Lock string `json:"lock"` // LOCKED | UNLOCKED
}

type IFCSOut struct {
	Coupled            *Avail `json:"coupled,omitempty"`
	ESP                *Avail `json:"esp,omitempty"`
	GravityComp        *Avail `json:"gravityComp,omitempty"`
	GSafe              *Avail `json:"gSafe,omitempty"`
	Cruise             *Avail `json:"cruise,omitempty"`
	SpeedLimiter       *Avail `json:"speedLimiter,omitempty"`
	ProxAssist         *Avail `json:"proxAssist,omitempty"`
	ProxLanding        *Avail `json:"proxLanding,omitempty"`
	Stability          *Avail `json:"stability,omitempty"`
	Core               *Avail `json:"core,omitempty"`
	WindComp           *Avail `json:"windComp,omitempty"`
	CommandBehaviour   *Avail `json:"commandBehaviour,omitempty"`
	SpacebrakeBoost    bool   `json:"spacebrakeBoost"`
	GSafeDisabledBoost bool   `json:"gSafeDisabledBoost"`
	LightAmp           bool   `json:"lightAmp"`
	CoursePrediction   bool   `json:"coursePrediction"`
	AdvHudScm          bool   `json:"advHudScm"`
	AdvHudNav          bool   `json:"advHudNav"`
	AdvHudLabels       bool   `json:"advHudLabels"`
}

type QuantumOut struct {
	State    string   `json:"state"`
	Spool    float64  `json:"spool"`
	Calib    float64  `json:"calib"`
	Dest     string   `json:"dest"`
	ETA      *float64 `json:"eta"`
	RemainKm *float64 `json:"remainKm"`
}

type VehicleOut struct {
	Name           string          `json:"name"`
	ClassName      string          `json:"className"`
	Manufacturer   string          `json:"manufacturer"`
	Type           string          `json:"type"`
	MasterMode     string          `json:"masterMode"`
	MMSpooled      bool            `json:"mmSpooled"`
	Hull           *float64        `json:"hull"`
	ShieldLevel    *float64        `json:"shieldLevel"`
	ShieldFaces    []float64       `json:"shieldFaces"`
	H2             *float64        `json:"h2"`
	QTFuel         *float64        `json:"qtFuel"`
	Speed          *float64        `json:"speed"`
	Altitude       *float64        `json:"altitude"`
	RadarAlt       *float64        `json:"radarAlt"`
	VSI            *float64        `json:"vsi"`
	AtmoDensity    *float64        `json:"atmoDensity,omitempty"`
	Heading        *float64        `json:"heading"`
	G              *float64        `json:"g"`
	GPeak          *float64        `json:"gPeak"`
	BoostEngaged   bool            `json:"boostEngaged"`
	BoostOutput    *float64        `json:"boostOutput,omitempty"`
	BoostReserve   *float64        `json:"boostReserve"`
	BoostCritical  bool            `json:"boostCritical"`
	Landed         bool            `json:"landed"`
	Gear           string          `json:"gear"`
	VTOL           string          `json:"vtol,omitempty"`
	Transformation string          `json:"transformation,omitempty"`
	Lights         bool            `json:"lights"`
	Doors          *DoorsOut       `json:"doors,omitempty"`
	Coupled        *bool           `json:"coupled"`
	IFCS           *IFCSOut        `json:"ifcs,omitempty"`
	Quantum        *QuantumOut     `json:"quantum"`
	Annunciators   []Ann           `json:"annunciators"`
	Power          map[string]bool `json:"power"`
}

type WeaponsSettingsOut struct {
	StaggeredFire  bool `json:"staggeredFire"`
	GimbalsLocked  bool `json:"gimbalsLocked"`
	UseLagPips     bool `json:"useLagPips"`
	UseSinglePips  bool `json:"useSinglePips"`
	PrecisionLines bool `json:"precisionLines"`
	MagnifiedUi    bool `json:"magnifiedUi"`
}

type ForceFeedbackOut struct {
	Gunfire     float64 `json:"gunfire"`
	StickShaker float64 `json:"stickShaker"`
}

type SessionPrefs struct {
	WebShowSessionDelta  bool `json:"web_show_session_delta"`
	WebShowSessionDeaths bool `json:"web_show_session_deaths"`
	ObsShowSessionDelta  bool `json:"obs_show_session_delta"`
	ObsShowSessionDeaths bool `json:"obs_show_session_deaths"`
}

type SessionOut struct {
	UecDelta  *int64 `json:"uecDelta"`
	Deaths    uint32 `json:"deaths"`
	Incaps    uint32 `json:"incaps"`
	WebDelta  bool   `json:"webDelta"`
	WebDeaths bool   `json:"webDeaths"`
	ObsDelta  bool   `json:"obsDelta"`
	ObsDeaths bool   `json:"obsDeaths"`
}

type WeaponOut struct {
	Name    string `json:"name"`
	Powered bool   `json:"powered"`
	Ready   bool   `json:"ready"`
	Group   bool   `json:"group"`
}

type WeaponsOut struct {
	Preset          string              `json:"preset"`
	PresetIndex     uint32              `json:"presetIndex"`
	Settings        *WeaponsSettingsOut `json:"settings,omitempty"`
	Weapons         []WeaponOut         `json:"weapons"`
	Countermeasures map[string]uint32   `json:"countermeasures"`
}

type TurretOut struct {
	LightAmp bool `json:"lightAmp"`
}

func f64(v float32) float64 { return float64(v) }
func pf64(v *float32) *float64 {
	if v == nil {
		return nil
	}
	x := float64(*v)
	return &x
}
func p(v float64) *float64 { return &v }
func pu32(v uint32) *uint32 { return &v }
func pi64(v int64) *int64   { return &v }
func pb_(v bool) *bool      { return &v }

func short(enum string, prefix string) string {
	s := strings.TrimPrefix(enum, prefix)
	if s == "UNSPECIFIED" {
		return ""
	}
	return s
}

func avail(a *pb.Availability) *Avail {
	if a == nil {
		return nil
	}
	return &Avail{En: a.GetEnabled(), Act: a.GetActive()}
}

func annState(s pb.VehicleAnnunciator_AnnunciatorState) string {
	switch s {
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_NOMINAL:
		return "nominal"
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_OFF:
		return "off"
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_MINOR_FLASHING:
		return "minor-flash"
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_MINOR_ON:
		return "minor"
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_MAJOR_FLASHING:
		return "major-flash"
	case pb.VehicleAnnunciator_ANNUNCIATOR_STATE_MAJOR_ON:
		return "major"
	}
	return "off"
}

func gauge(g *pb.Gauge) *Gauge {
	if g == nil {
		return nil
	}
	return &Gauge{Cur: f64(g.GetCurrent()), Max: f64(g.GetMax())}
}

// normalize converts a raw SC 5.0 telemetry frame to the browser snapshot without dropping fields.
func normalize(f *pb.TelemetryStreamResponse, contractCache **pb.ContractDetails, eventRing *[]EventOut) *Snapshot {
	nowMs := time.Now().UnixMilli()
	s := &Snapshot{
		Version:   version,
		Source:    "live",
		Status:    "live",
		Seq:       f.GetHeader().GetSequence(),
		UpdatedMs: nowMs,
	}
	if g := f.GetGame(); g != nil {
		go_ := &GameOut{
			State:    short(g.GetState().String(), "GAME_STATE_"),
			MenuOpen: g.GetMenuOpen(),
			Mode:     g.GetGameMode(),
		}
		if d := g.GetDebug(); d != nil {
			go_.FPS = p(f64(d.GetFps()))
			go_.FrameMs = p(f64(d.GetFrameTimeMs()))
			go_.MainThreadMs = p(f64(d.GetMainThreadMs()))
			go_.RenderThreadMs = p(f64(d.GetRenderThreadMs()))
			go_.GpuMs = pf64(d.GpuMs)
			go_.Shard = d.GetShardName()
			go_.ShardId = d.GetShardId()
			if u := d.GetUniverseTimeUnixMs(); u != 0 {
				go_.UniverseTimeMs = pi64(u)
			}
			if vm := d.GetVram(); vm != nil {
				go_.VramUsedMb = pu32(vm.GetUsedMb())
				go_.VramBudgetMb = pu32(vm.GetBudgetMb())
			}
			if n := d.GetNetwork(); n != nil {
				go_.PingMs = p(f64(n.GetPingMs()))
				go_.PacketLoss = p(f64(n.GetPacketLossPercent()))
			}
			if sv := d.GetServer(); sv != nil {
				go_.ServerFps = p(f64(sv.GetFps()))
				go_.ServerHitches = pu32(sv.GetHitchCount())
			}
		}
		s.Game = go_
	}
	if a := f.GetActor(); a != nil {
		st := a.GetState()
		ao := &ActorOut{
			Player:       st.GetPlayerName(),
			Locomotion:   short(st.GetLocomotion().String(), "ACTOR_LOCOMOTION_STATE_"),
			CrewRole:     short(st.GetCrewRole().String(), "ACTOR_CREW_ROLE_"),
			Seat:         st.GetSeatName(),
			OperatorMode: short(st.GetOperatorMode().String(), "ACTOR_OPERATOR_MODE_"),
			UecBalance:   st.GetUecBalance(),
			CrimeStat:    st.GetCrimeStat(),
		}
		if l := st.GetLocation(); l != nil {
			for _, h := range l.GetHierarchy() {
				n := h.GetDisplayName()
				if n == "" {
					n = h.GetId()
				}
				ao.Location = append(ao.Location, n)
			}
			if j := l.GetJurisdiction(); j != nil {
				ao.Jurisdiction = j.GetDisplayName()
				if ao.Jurisdiction == "" {
					ao.Jurisdiction = j.GetId()
				}
			}
			ao.Armistice = l.GetArmisticeZone()
		}
		if v := a.GetVitals(); v != nil {
			vt := &Vitals{
				Health:       gauge(v.GetHealth()),
				Oxygen:       gauge(v.GetOxygen()),
				Hunger:       gauge(v.GetHunger()),
				Thirst:       gauge(v.GetThirst()),
				HeartRate:    f64(v.GetHeartRate()),
				Gravity:      f64(v.GetGravity()),
				Pressure:     f64(v.GetPressure()),
				Intoxication: v.GetIntoxicationLevel(),
			}
			if t := v.GetBodyTemperature(); t != nil {
				vt.TempC = p(f64(t.GetCurrent()))
				vt.TempMaxC = p(f64(t.GetMax()))
			}
			ao.Vitals = vt
		}
		if env := a.GetEnvironment(); env != nil {
			ao.Environment = &EnvironmentOut{
				ExtTempC:   f64(env.GetExternalTemperature()),
				Radiation:  f64(env.GetAmbientRadiationRate()),
				Breathable: env.GetBreathableAtmosphere(),
			}
		}
		if c := st.GetTrackedContract(); c != nil {
			if d := c.GetDetails(); d != nil {
				*contractCache = d
			}
			if d := *contractCache; d != nil {
				co := &Contract{
					ID:        d.GetContractId(),
					Title:     d.GetTitle(),
					Giver:     d.GetGiverName(),
					Objective: d.GetCurrentObjective().GetText(),
					Done:      d.GetObjectivesCompleted(),
					Total:     d.GetObjectivesTotal(),
				}
				if d.EndsAtUnixMs != nil {
					co.EndsAtMs = pi64(d.GetEndsAtUnixMs())
				}
				ao.Contract = co
			}
		} else {
			*contractCache = nil
		}
		s.Actor = ao
	}
	if vf := f.GetVehicle(); vf != nil && vf.GetState() != nil {
		v := vf.GetState()
		vo := &VehicleOut{
			Name:         v.GetName(),
			ClassName:    v.GetClassName(),
			Manufacturer: v.GetManufacturer(),
			Type:         short(v.GetType().String(), "VEHICLE_TYPE_"),
			Lights:       v.GetLightsEnabled(),
			Hull:         pf64(v.Health),
		}
		if vo.Name == "" {
			vo.Name = v.GetClassName()
		}
		if dr := v.GetDoors(); dr != nil {
			vo.Doors = &DoorsOut{
				Open: short(dr.GetOpenState().String(), "DOOR_OPEN_STATE_"),
				Lock: short(dr.GetLockState().String(), "DOOR_LOCK_STATE_"),
			}
		}
		if mm := v.GetMasterMode(); mm != nil {
			vo.MasterMode = short(mm.GetMode().String(), "VEHICLE_MASTER_MODE_")
			vo.MMSpooled = mm.GetSpooled()
		}
		if sh := v.GetShields(); sh != nil {
			vo.ShieldLevel = p(f64(sh.GetLevel()))
			for _, x := range sh.GetFaces() {
				vo.ShieldFaces = append(vo.ShieldFaces, f64(x))
			}
		}
		if fl := v.GetFlight(); fl != nil {
			if in := fl.GetInstruments(); in != nil {
				vo.H2 = p(f64(in.GetHydrogenFuel()))
				vo.QTFuel = pf64(in.QuantumFuel)
				vo.Speed = p(f64(in.GetSpeed()))
				vo.Altitude = pf64(in.Altitude)
				vo.RadarAlt = p(f64(in.GetRadarAltitude()))
				vo.VSI = p(f64(in.GetVerticalSpeedIndicator()))
				vo.AtmoDensity = p(f64(in.GetAtmosphericDensity()))
				vo.Heading = p(f64(in.GetHeading()))
				if g := in.GetGMeter(); g != nil {
					vo.G = p(f64(g.GetCurrent()))
					vo.GPeak = p(f64(g.GetMax()))
				}
				if b := in.GetBoost(); b != nil {
					vo.BoostEngaged = b.GetEngaged()
					vo.BoostOutput = p(f64(b.GetOutput()))
					vo.BoostReserve = p(f64(b.GetReserves()))
					vo.BoostCritical = b.GetCritical()
				}
			}
			if fs := fl.GetState(); fs != nil {
				vo.Landed = fs.GetIsLanded()
				if fs.Gear != nil {
					vo.Gear = short(fs.GetGear().String(), "VEHICLE_COMPONENT_DEPLOYMENT_STATE_")
				}
				if fs.Vtol != nil {
					vo.VTOL = short(fs.GetVtol().String(), "VEHICLE_COMPONENT_DEPLOYMENT_STATE_")
				}
				if fs.Transformation != nil {
					vo.Transformation = short(fs.GetTransformation().String(), "VEHICLE_COMPONENT_DEPLOYMENT_STATE_")
				}
			}
			if set := fl.GetSettings(); set != nil {
				if c := set.GetIfcsCoupled(); c != nil {
					b := c.GetActive()
					vo.Coupled = &b
				}
				vo.IFCS = &IFCSOut{
					Coupled:            avail(set.GetIfcsCoupled()),
					ESP:                avail(set.GetIfcsEsp()),
					GravityComp:        avail(set.GetIfcsGravityCompensation()),
					GSafe:              avail(set.GetIfcsGSafe()),
					Cruise:             avail(set.GetIfcsCruiseMode()),
					SpeedLimiter:       avail(set.GetIfcsSpeedLimiter()),
					ProxAssist:         avail(set.GetIfcsProximityAssist()),
					ProxLanding:        avail(set.GetIfcsProximityAssistLanding()),
					Stability:          avail(set.GetIfcsStability()),
					Core:               avail(set.GetIfcsCore()),
					WindComp:           avail(set.GetIfcsWindCompensation()),
					CommandBehaviour:   avail(set.GetIfcsCommandBehaviour()),
					SpacebrakeBoost:    set.GetIfcsSpacebreakEnablesBoost(),
					GSafeDisabledBoost: set.GetIfcsGSafeDisabledByBoost(),
					LightAmp:           set.GetFlightLightAmplification(),
					CoursePrediction:   set.GetCoursePrediction(),
					AdvHudScm:          set.GetAdvancedHudEnabledScm(),
					AdvHudNav:          set.GetAdvancedHudEnabledNav(),
					AdvHudLabels:       set.GetAdvancedHudLabels(),
				}
			}
		}
		if q := v.GetQuantumTravel(); q != nil {
			qo := &QuantumOut{
				State: short(q.GetState().String(), "QUANTUM_TRAVEL_STATE_"),
				Spool: f64(q.GetSpoolRatio()),
				Calib: f64(q.GetCalibrationRatio()),
				ETA:   pf64(q.EtaSeconds),
			}
			if d := q.GetDestination(); d != nil {
				qo.Dest = d.GetDisplayName()
				if qo.Dest == "" {
					qo.Dest = d.GetId()
				}
			}
			if q.RemainingDistanceM != nil {
				km := q.GetRemainingDistanceM() / 1000.0
				qo.RemainKm = &km
			}
			vo.Quantum = qo
		}
		if an := v.GetAnnunciators(); an != nil {
			vo.Annunciators = []Ann{
				{"PWR", annState(an.GetPwr())}, {"WPN", annState(an.GetWpn())},
				{"THR", annState(an.GetThr())}, {"SHLD", annState(an.GetShld())},
				{"COOL", annState(an.GetCool())}, {"QDRV", annState(an.GetQdrv())},
				{"RADR", annState(an.GetRadr())}, {"PROX", annState(an.GetProx())},
				{"HIT", annState(an.GetHit())}, {"MISL", annState(an.GetMisl())},
			}
		}
		if pw := v.GetPower(); pw != nil {
			vo.Power = map[string]bool{
				"Powerplant": pw.GetPowerplants(), "Engines": pw.GetEngines(), "Weapons": pw.GetWeapons(),
				"Coolers": pw.GetCoolers(), "Life Support": pw.GetLifeSupport(), "Gravity": pw.GetGravityGenerators(),
				"Sensors": pw.GetSensors(), "Shield Gen": pw.GetShieldGenerators(), "Shield Emit": pw.GetShieldEmitters(),
			}
		}
		s.Vehicle = vo
	}
	if w := f.GetWeapons(); w != nil {
		wo := &WeaponsOut{
			Preset:          w.GetPresetName(),
			PresetIndex:     w.GetPresetIndex(),
			Countermeasures: map[string]uint32{},
		}
		if ws := w.GetSettings(); ws != nil {
			wo.Settings = &WeaponsSettingsOut{
				StaggeredFire:  ws.GetStaggeredFire(),
				GimbalsLocked:  ws.GetGimbalsLocked(),
				UseLagPips:     ws.GetUseLagPips(),
				UseSinglePips:  ws.GetUseSinglePips(),
				PrecisionLines: ws.GetPrecisionLines(),
				MagnifiedUi:    ws.GetMagnifiedUi(),
			}
		}
		for _, x := range w.GetWeapons() {
			wo.Weapons = append(wo.Weapons, WeaponOut{
				Name:    x.GetName(),
				Powered: x.GetIsPowered(),
				Ready:   x.GetReadyToFire(),
				Group:   x.GetContainedInPreset(),
			})
		}
		for _, c := range w.GetCountermeasures() {
			wo.Countermeasures[short(c.GetType().String(), "COUNTERMEASURE_TYPE_")] += c.GetAmount()
		}
		s.Weapons = wo
	}
	if tr := f.GetTurret(); tr != nil {
		s.Turret = &TurretOut{LightAmp: tr.GetLightAmplification()}
	}
	if ffb := f.GetForceFeedback(); ffb != nil {
		s.ForceFeedback = &ForceFeedbackOut{
			Gunfire:     f64(ffb.GetGunfire()),
			StickShaker: f64(ffb.GetStickShaker()),
		}
	}
	if ev := f.GetEvents(); ev != nil && eventRing != nil {
		for _, e := range ev.GetEvents() {
			et := short(e.GetType().String(), "GAME_EVENT_TYPE_")
			if et != "" {
				*eventRing = append(*eventRing, EventOut{Type: et, AtMs: nowMs})
				if len(*eventRing) > 8 {
					*eventRing = (*eventRing)[len(*eventRing)-8:]
				}
			}
		}
	}
	if eventRing != nil && len(*eventRing) > 0 {
		s.Events = append([]EventOut(nil), (*eventRing)...)
	}
	derive(s)
	return s
}

var groundVehicleHints = []string{
	"URSA", "NURSA", "LYNX", "CYCLONE", "NOVA", "STORM", "ROC", "PULSE",
	"MULE", "STV", "PTV", "SPARTAN", "CENTURION", "BALLISTA", "RANGER",
	"NOX", "DRAGONFLY", "HOVERQUAD", "ROVER", "BUGGY", "TANK", "MTC", "CSV",
	"TMBL", "GRIN", "X1_", "_X1", "G12", "ATLAS", "GROUND", "BIKE",
}

func matchesGroundHint(s string) bool {
	u := strings.ToUpper(s)
	if u == "" {
		return false
	}
	for _, h := range groundVehicleHints {
		if strings.Contains(u, h) {
			return true
		}
	}
	return false
}

func derive(s *Snapshot) {
	if s.Vehicle != nil {
		// Resilient ground-vehicle classification (e.g. Ursa Rover if CIG omits or mislabels VehicleType)
		if (s.Vehicle.Type == "" || s.Vehicle.Type == "SPACESHIP") &&
			(matchesGroundHint(s.Vehicle.ClassName) || matchesGroundHint(s.Vehicle.Name) ||
				(s.Actor != nil && matchesGroundHint(s.Actor.Seat))) {
			s.Vehicle.Type = "GROUND"
		}
	}
	s.InVehicle = s.Vehicle != nil
	inGame := s.Game == nil || s.Game.State == "IN_GAME" || s.Game.State == ""
	menu := s.Game != nil && s.Game.MenuOpen
	// v3: OBS chyron works across all active gameplay modes (Ship, Ground, Mining, Salvage, On-Foot, EVA)
	s.ShowChyron = inGame && !menu && (s.InVehicle || s.Actor != nil)

	// Server-side resolved mode hint (also shown in /api/raw diagnostics)
	a := s.Actor
	v := s.Vehicle
	switch {
	case s.Game != nil && (s.Game.State == "FRONT_END" || s.Game.State == "LOADING"):
		s.ResolvedMode = "STANDBY"
		s.ShowChyron = false
	case s.Turret != nil || (a != nil && (a.CrewRole == "GUNNER" || a.OperatorMode == "TURRET")):
		s.ResolvedMode = "TURRET"
	case a != nil && a.Locomotion == "EVA":
		s.ResolvedMode = "ON_FOOT"
	case v != nil:
		op := ""
		if a != nil {
			op = a.OperatorMode
		}
		cls := strings.ToUpper(v.ClassName + " " + v.Name)
		if op == "MINING" || (op == "" && (strings.Contains(cls, "PROSPECTOR") || strings.Contains(cls, "MOLE") || strings.Contains(cls, "ROC") || strings.Contains(cls, "GOLEM"))) {
			s.ResolvedMode = "MINING"
		} else if op == "SALVAGE" || (op == "" && (strings.Contains(cls, "VULTURE") || strings.Contains(cls, "RECLAIMER") || strings.Contains(cls, "FORTUNE"))) {
			s.ResolvedMode = "SALVAGE"
		} else if v.Type == "GROUND" || v.Type == "GRAVLEV" || v.Type == "BOAT" || matchesGroundHint(cls) {
			s.ResolvedMode = "GROUND"
		} else {
			s.ResolvedMode = "SPACESHIP"
		}
	case a != nil && a.Locomotion == "SEATED" && matchesGroundHint(a.Seat):
		s.ResolvedMode = "GROUND"
	default:
		s.ResolvedMode = "ON_FOOT"
	}
}

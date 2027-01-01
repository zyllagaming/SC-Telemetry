package main

import (
	"context"
	"math"
	"time"
)

// ---------- multi-scene demo simulator ----------

type DemoSceneMeta struct {
	ID           string `json:"id"`
	Label        string `json:"label"`
	Mode         string `json:"mode"`
	Manufacturer string `json:"manufacturer"`
}

var demoSceneCatalog = []DemoSceneMeta{
	{ID: "anvil", Label: "Anvil Liberator (Atmo PFD)", Mode: "SPACESHIP", Manufacturer: "Anvil Aerospace"},
	{ID: "cold_dark", Label: "Anvil Liberator (Power Offline)", Mode: "SPACESHIP", Manufacturer: "Anvil Aerospace"},
	{ID: "turret", Label: "Aegis Redeemer (Turret Gunner)", Mode: "TURRET", Manufacturer: "Aegis Dynamics"},
	{ID: "cyclone", Label: "Tumbril Cyclone (Ground MFD)", Mode: "GROUND", Manufacturer: "Tumbril Land Systems"},
	{ID: "standby", Label: "Standby / Waiting for Telemetry", Mode: "STANDBY", Manufacturer: "ZyllaGaming"},
	{ID: "quantum", Label: "Anvil Liberator (Quantum Jump)", Mode: "SPACESHIP", Manufacturer: "Anvil Aerospace"},
	{ID: "aegis", Label: "Aegis Sabre (Space Combat)", Mode: "SPACESHIP", Manufacturer: "Aegis Dynamics"},
	{ID: "drake", Label: "Drake Corsair (Patrol)", Mode: "SPACESHIP", Manufacturer: "Drake Interplanetary"},
	{ID: "argo", Label: "Argo MOLE (Mining)", Mode: "MINING", Manufacturer: "Argo Astronautics"},
	{ID: "salvage", Label: "Drake Vulture (Salvage)", Mode: "SALVAGE", Manufacturer: "Drake Interplanetary"},
	{ID: "ground", Label: "Tumbril Nova (Ground)", Mode: "GROUND", Manufacturer: "Tumbril Land Systems"},
	{ID: "ursa", Label: "RSI Ursa Rover (Ground)", Mode: "GROUND", Manufacturer: "Roberts Space Industries"},
	{ID: "onfoot", Label: "Exo-Suit Telemetry", Mode: "ON_FOOT", Manufacturer: "Generic"},
	{ID: "rsi", Label: "RSI Zeus Mk II ES", Mode: "SPACESHIP", Manufacturer: "Roberts Space Industries"},
	{ID: "crusader", Label: "Crusader C1 Spirit", Mode: "SPACESHIP", Manufacturer: "Crusader Industries"},
	{ID: "origin", Label: "Origin 400i", Mode: "SPACESHIP", Manufacturer: "Origin Jumpworks"},
	{ID: "misc", Label: "MISC Freelancer MAX", Mode: "SPACESHIP", Manufacturer: "MISC"},
	{ID: "mirai", Label: "Mirai Fury MX", Mode: "SPACESHIP", Manufacturer: "Mirai"},
	{ID: "cnou", Label: "CNOU Nomad", Mode: "SPACESHIP", Manufacturer: "Consolidated Outland"},
	{ID: "greycat", Label: "Greycat ROC (Ground Mining)", Mode: "MINING", Manufacturer: "Greycat Industrial"},
	{ID: "esperia", Label: "Esperia Talon", Mode: "SPACESHIP", Manufacturer: "Esperia"},
	{ID: "banu", Label: "Banu Defender", Mode: "SPACESHIP", Manufacturer: "Banu"},
	{ID: "aopoa", Label: "Aopoa San'tok.yai", Mode: "SPACESHIP", Manufacturer: "Aopoa"},
	{ID: "gatac", Label: "Gatac Syulen", Mode: "SPACESHIP", Manufacturer: "Gatac Manufacture"},
}

type demoSim struct {
	start time.Time
	scene string
	seq   uint64
}

func pfSlice(vals ...float64) []*float64 {
	out := make([]*float64, len(vals))
	for i, v := range vals {
		x := v
		out[i] = &x
	}
	return out
}

func clamp01(x float64) float64 { return math.Max(0, math.Min(1, x)) }
func wave(t, period, phase float64) float64 {
	return math.Sin(2*math.Pi*(t/period) + phase)
}
func pulse(t, at, decay float64) float64 {
	if t < at {
		return 0
	}
	return math.Exp(-(t - at) / decay)
}

func av(en, act bool) *Avail { return &Avail{En: en, Act: act} }

func defaultPower(allOn bool) map[string]bool {
	return map[string]bool{
		"Powerplant": true, "Engines": allOn, "Weapons": allOn,
		"Coolers": true, "Life Support": true, "Gravity": true,
		"Sensors": true, "Shield Gen": allOn, "Shield Emit": allOn,
	}
}

func nominalAnns() []Ann {
	return []Ann{
		{"PWR", "nominal"}, {"WPN", "nominal"}, {"THR", "nominal"},
		{"SHLD", "nominal"}, {"COOL", "nominal"}, {"QDRV", "nominal"},
		{"RADR", "nominal"}, {"PROX", "off"}, {"HIT", "off"}, {"MISL", "off"},
	}
}

func (d *demoSim) frame(now time.Time) *Snapshot {
	t := now.Sub(d.start).Seconds()
	d.seq++

	scene := d.scene
	if scene == "" || scene == "cycle" {
		order := []string{"aegis", "anvil", "argo", "salvage", "ground", "onfoot"}
		idx := int(math.Floor(t/18.0)) % len(order)
		scene = order[idx]
	}

	fps := 88 + 6*wave(t, 9, 0) + 2*wave(t, 1.8, 1)
	s := &Snapshot{
		Version:   version,
		Source:    "demo",
		Status:    "demo",
		DemoScene: scene,
		Seq:       d.seq,
		UpdatedMs: now.UnixMilli(),
		Game: &GameOut{
			State:          "IN_GAME",
			Mode:           "SC_Default",
			FPS:            p(math.Round(fps)),
			FrameMs:        p(math.Round(10000/fps) / 10),
			MainThreadMs:   p(6.4),
			RenderThreadMs: p(5.1),
			GpuMs:          p(9.2),
			VramUsedMb:     pu32(11420),
			VramBudgetMb:   pu32(15360),
			PingMs:         p(math.Round(34 + 4*wave(t, 18, 0))),
			PacketLoss:     p(0.0),
			ServerFps:      p(math.Round(18.5 + 3.2*wave(t, 24, 0.5))),
			ServerHitches:  pu32(2),
			Shard:          "pub_us1b_042",
			ShardId:        "shard-us1b-042",
		},
	}

	baseEvents := []EventOut{
		{Type: "ACTOR_SPAWN", AtMs: now.Add(-18 * time.Minute).UnixMilli()},
		{Type: "ACTOR_ENTER_SEAT", AtMs: now.Add(-4 * time.Minute).UnixMilli()},
	}

	switch scene {
	case "onfoot":
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "ON_FOOT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Crusader", "Daymar", "Shubin Mining Facility SCD-1"},
			Jurisdiction: "Crusader Industries",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:       &Gauge{Cur: 94, Max: 100},
				Oxygen:       &Gauge{Cur: 98.4 + 0.6*wave(t, 7, 0), Max: 100},
				Hunger:       &Gauge{Cur: 81, Max: 100},
				Thirst:       &Gauge{Cur: 74, Max: 100},
				TempC:        p(37.1 + 0.1*wave(t, 15, 0)),
				TempMaxC:     p(40.0),
				HeartRate:    p(78 + 5*wave(t, 6, 0)),
				Gravity:      p(0.34),
				Pressure:     p(0.12),
				Intoxication: 1,
			},
			Environment: &EnvironmentOut{
				ExtTempC:   p(-34.2 + 0.4*wave(t, 25, 0)),
				Radiation:  p(0.42),
				Breathable: pb_(false),
			},
			Contract: &Contract{
				Title:     "Clear Hostile Outpost — Daymar",
				Giver:     "Crusader Security",
				Objective: "Neutralize remaining hostiles inside SCD-1 bunker (7/10)",
				Done:      7,
				Total:     10,
			},
		}
		s.Events = []EventOut{
			{Type: "ACTOR_SPAWN", AtMs: now.Add(-22 * time.Minute).UnixMilli()},
			{Type: "ACTOR_ENTER_SEAT", AtMs: now.Add(-14 * time.Minute).UnixMilli()},
			{Type: "ACTOR_LEAVE_SEAT", AtMs: now.Add(-2 * time.Minute).UnixMilli()},
		}

	case "ground":
		spd := 21.5 + 4.5*wave(t, 11, 0)
		hdg := math.Mod(142+18*wave(t, 20, 0)+360, 360)
		sh := 0.88 + 0.04*wave(t, 9, 0)
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Driver",
			OperatorMode: "COMBAT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "microTech", "New Babbage Outskirts"},
			Jurisdiction: "microTech",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 100, Max: 100},
				Hunger:    &Gauge{Cur: 86, Max: 100},
				Thirst:    &Gauge{Cur: 82, Max: 100},
				TempC:     p(36.9),
				HeartRate: p(84 + 3*wave(t, 5, 0)),
				Gravity:   p(1.0),
				Pressure:  p(1.01),
			},
			Environment: &EnvironmentOut{
				ExtTempC:   p(-42.8 + 0.5*wave(t, 18, 0)),
				Radiation:  p(0.02),
				Breathable: pb_(true),
			},
			Contract: &Contract{
				Title:     "Armored Convoy Escort",
				Giver:     "microTech Protection Services",
				Objective: "Escort ground transport to Ghost Hollow relay",
				Done:      2,
				Total:     4,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Tumbril Nova",
			ClassName:    "TMBL_Nova",
			Manufacturer: "Tumbril Land Systems",
			Type:         "GROUND",
			Hull:         p(0.94),
			ShieldLevel:  p(sh),
			ShieldFaces:  pfSlice(sh, sh - 0.03, sh - 0.02, sh - 0.01),
			H2:           p(0.76),
			Speed:        p(spd),
			Heading:      p(hdg),
			BoostEngaged: false,
			BoostReserve: p(0.84),
			Landed:       pb_(true),
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Annunciators: nominalAnns(),
			Power:        defaultPower(true),
		}
		s.Weapons = &WeaponsOut{
			Preset:      "Main Cannon",
			PresetIndex: 0,
			Weapons: []WeaponOut{
				{Name: "Slayer S5 Ballistic Cannon", Powered: true, Ready: true, Group: true},
				{Name: "M4A Laser Repeater (Coax)", Powered: true, Ready: true, Group: false},
			},
			Countermeasures: map[string]uint32{"DECOY": 8, "NOISE": 2},
		}
		s.Events = baseEvents

	case "argo":
		alt := 28.4 + 2.1*wave(t, 12, 0)
		vsi := 0.35 * wave(t, 12, 1.5)
		hdg := math.Mod(218+3*wave(t, 16, 0)+360, 360)
		anns := nominalAnns()
		anns[4] = Ann{"COOL", "minor"} // COOL slight thermal load while mining
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "MINING",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Crusader", "Daymar", "Kudre Ore Sector"},
			Jurisdiction: "Crusader Industries",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 99, Max: 100},
				Hunger:    &Gauge{Cur: 78, Max: 100},
				Thirst:    &Gauge{Cur: 76, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(74 + 3*wave(t, 7, 0)),
				Gravity:   p(0.34),
				Pressure:  p(0.12),
			},
			Environment: &EnvironmentOut{
				ExtTempC:   p(46.5 + 0.8*wave(t, 20, 0)),
				Radiation:  p(0.14),
				Breathable: pb_(false),
			},
			Contract: &Contract{
				Title:     "Quantainium Extraction Run",
				Giver:     "Shubin Interstellar",
				Objective: "Survey and fracture high-mass deposits in Kudre Ore",
				Done:      1,
				Total:     3,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Argo MOLE",
			ClassName:    "ARGO_MOLE",
			Manufacturer: "Argo Astronautics",
			Type:         "SPACESHIP",
			MasterMode:   "SCM",
			MMSpooled:    true,
			Hull:         p(0.98),
			ShieldLevel:  p(0.96),
			ShieldFaces:  pfSlice(0.97, 0.96, 0.95, 0.96),
			H2:           p(0.71),
			QTFuel:       p(0.64),
			Speed:        p(2.4 + 0.8*wave(t, 8, 0)),
			Altitude:     p(1840 + alt),
			RadarAlt:     p(alt),
			VSI:          p(vsi),
			AtmoDensity:  p(0.18),
			Heading:      p(hdg),
			G:            p(0.35),
			GPeak:        p(1.4),
			BoostEngaged: false,
			BoostReserve: p(0.92),
			Landed:       pb_(false),
			Gear:         "RETRACTED",
			VTOL:         "DEPLOYED",
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Coupled:      pb_(true),
			IFCS: &IFCSOut{
				Coupled:      av(true, true),
				GravityComp:  av(true, true),
				WindComp:     av(true, true),
				Stability:    av(true, true),
				SpeedLimiter: av(true, true),
				GSafe:        av(true, true),
				ProxAssist:   av(true, true),
				Core:         av(true, true),
			},
			Quantum:      &QuantumOut{State: "IDLE", Spool: 0, Calib: 0},
			Annunciators: anns,
			Power:        defaultPower(true),
		}
		s.Events = baseEvents

	case "salvage":
		spd := 0.4 + 0.35*math.Abs(wave(t, 9, 0))
		ralt := 14.2 + 0.6*wave(t, 11, 0.4)
		hdg := math.Mod(64+2*wave(t, 17, 0)+360, 360)
		salvAnns := nominalAnns()
		for i := range salvAnns {
			if salvAnns[i].Name == "SHLD" {
				salvAnns[i].State = "minor"
			}
		}
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "SALVAGE",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Aaron Halo", "Belt Sector 4B"},
			Jurisdiction: "UEE Advocacy",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 99, Max: 100},
				Hunger:    &Gauge{Cur: 84, Max: 100},
				Thirst:    &Gauge{Cur: 79, Max: 100},
				TempC:     p(36.8),
				HeartRate: p(71 + 2*wave(t, 8, 0)),
				Gravity:   p(0.0),
				Pressure:  p(0.0),
			},
			Environment: &EnvironmentOut{
				ExtTempC:   p(-268.4),
				Radiation:  p(0.04),
				Breathable: pb_(false),
			},
			Contract: &Contract{
				Title:     "Salvage the Argo MOLE",
				Giver:     "Adagio Holdings",
				Objective: "Strip hull plating and structural salvage at wreck marker",
				Done:      1,
				Total:     2,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Drake Vulture",
			ClassName:    "DRAK_Vulture",
			Manufacturer: "Drake Interplanetary",
			Type:         "SPACESHIP",
			MasterMode:   "SCM",
			MMSpooled:    true,
			Hull:         p(0.95),
			ShieldLevel:  p(0.82),
			ShieldFaces:  pfSlice(0.82),
			H2:           p(0.68),
			QTFuel:       p(0.57),
			Speed:        p(spd),
			RadarAlt:     p(ralt),
			VSI:          p(0.08 * wave(t, 9, 0)),
			AtmoDensity:  p(0.0),
			Heading:      p(hdg),
			G:            p(0.02),
			GPeak:        p(1.4),
			BoostEngaged: false,
			BoostReserve: p(0.96),
			Landed:       pb_(false),
			Gear:         "DEPLOYED",
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "OPENED", Lock: "UNLOCKED"},
			Coupled:      pb_(true),
			IFCS: &IFCSOut{
				Coupled:      av(true, true),
				ESP:          av(true, true),
				SpeedLimiter: av(true, true),
				Stability:    av(true, true),
				ProxAssist:   av(true, false),
				GSafe:        av(true, true),
				Core:         av(true, true),
			},
			Quantum:      &QuantumOut{State: "IDLE"},
			Annunciators: salvAnns,
			Power:        defaultPower(true),
		}
		s.Events = baseEvents

	case "standby":
		s.Game.State = "FRONT_END"
		s.Actor = nil
		s.Vehicle = nil
		s.ShowChyron = false

	case "turret":
		gf := clamp01(0.15 + 0.75*math.Pow(math.Max(0, wave(t, 3.2, 0)), 2))
		anns := []Ann{
			{"PWR", "nominal"}, {"WPN", "nominal"}, {"THR", "nominal"},
			{"SHLD", "minor"}, {"PROX", "off"}, {"QDRV", "nominal"},
			{"RADR", "nominal"}, {"MISL", "off"}, {"COOL", "nominal"}, {"HIT", "minor"},
		}
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "GUNNER",
			Seat:         "Dorsal Manned Turret",
			OperatorMode: "TURRET",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Hurston", "Aberdeen", "Aberdeen Orbit"},
			Jurisdiction: "Hurston Dynamics",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 100, Max: 100},
				Hunger:    &Gauge{Cur: 88, Max: 100},
				Thirst:    &Gauge{Cur: 84, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(92 + 6*wave(t, 4, 0)),
				Gravity:   p(1.0),
				Pressure:  p(1.0),
			},
			Environment: &EnvironmentOut{ExtTempC: p(-185.0), Radiation: p(0.04), Breathable: pb_(false)},
			Contract: &Contract{
				Title:     "VHRT Group Bounty — Aberdeen Belt",
				Giver:     "Bounty Hunters Guild",
				Objective: "Provide dorsal turret cover and neutralize escort fighters (2/3)",
				Done:      2,
				Total:     3,
				EndsAtMs:  pi64(now.Add(19*time.Minute + 45*time.Second).UnixMilli()),
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Aegis Redeemer",
			ClassName:    "AEGS_Redeemer",
			Manufacturer: "Aegis Dynamics",
			Type:         "SPACESHIP",
			MasterMode:   "SCM",
			MMSpooled:    true,
			Hull:         p(0.89),
			ShieldLevel:  p(0.74),
			ShieldFaces:  pfSlice(0.74), // Redeemer: 6x S2 FullStop bubble shields
			H2:           p(0.79),
			QTFuel:       p(0.68),
			Speed:        p(184 + 14*wave(t, 8, 0)),
			Heading:      p(math.Mod(115+12*wave(t, 14, 0)+360, 360)),
			G:            p(1.9 + 0.6*wave(t, 5, 0)),
			GPeak:        p(4.4),
			BoostReserve: p(0.72),
			Gear:         "RETRACTED",
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Coupled:      pb_(true),
			Quantum:      &QuantumOut{State: "IDLE"},
			Annunciators: anns,
			Power:        defaultPower(true),
		}
		s.Weapons = &WeaponsOut{
			Preset:      "Dorsal S4 Twin Turret",
			PresetIndex: 0,
			Settings: &WeaponsSettingsOut{
				StaggeredFire:  true,
				GimbalsLocked:  false,
				UseLagPips:     true,
				UseSinglePips:  false,
				PrecisionLines: true,
				MagnifiedUi:    true,
			},
			Weapons: []WeaponOut{
				{Name: "AD4B Ballistic Gatling (Port)", Powered: true, Ready: true, Group: true},
				{Name: "AD4B Ballistic Gatling (Stbd)", Powered: true, Ready: true, Group: true},
			},
			Countermeasures: map[string]uint32{"DECOY": 28, "NOISE": 6},
		}
		s.Turret = &TurretOut{LightAmp: true}
		s.ForceFeedback = &ForceFeedbackOut{Gunfire: gf, StickShaker: 0}
		s.Events = baseEvents

	case "cyclone_seat":
		// v4.0.4 verification fixture: Aaron's live SC 5.0 capture seated in the
		// Tumbril Cyclone driver seat, where the game reports vehicle: null.
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "TMBL_Cyclone_SCItem_Seat_Driver_1008097155150",
			OperatorMode: "COMBAT",
			UecBalance:   8789390,
			Location:     []string{"Stanton System", "Stanton", "ArcCorp", "Area18"},
			Jurisdiction: "ArcCorp",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 92.82168579101562, Max: 100},
				Oxygen:    &Gauge{Cur: 1, Max: 1},
				Hunger:    &Gauge{Cur: 61.2659912109375, Max: 100},
				Thirst:    &Gauge{Cur: 41.89869689941406, Max: 100},
				TempC:     p(36.5),
				TempMaxC:  p(100),
				HeartRate: p(60.1107063293457),
				Gravity:   p(1.0003416538238525),
				Pressure:  p(0.9999999403953552),
			},
			Environment: &EnvironmentOut{ExtTempC: p(20.99999237060547), Radiation: p(0), Breathable: pb_(true)},
		}
		s.Vehicle = nil
		s.Events = baseEvents

	case "cyclone":
		spd := 24.5 + 5.0*wave(t, 10, 0)
		hdg := math.Mod(88+14*wave(t, 18, 0)+360, 360)
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Driver",
			OperatorMode: "DRIVE",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Crusader", "Daymar", "Brio's Breaker Yard Trail"},
			Jurisdiction: "Crusader Industries",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 99, Max: 100},
				Hunger:    &Gauge{Cur: 84, Max: 100},
				Thirst:    &Gauge{Cur: 79, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(82 + 4*wave(t, 6, 0)),
				Gravity:   p(0.34),
				Pressure:  p(0.12),
			},
			Environment: &EnvironmentOut{ExtTempC: p(39.2 + 0.6*wave(t, 20, 0)), Radiation: p(0.08), Breathable: pb_(false)},
			Contract: &Contract{
				Title:     "Surface Recon Sweep — Daymar Dunes",
				Giver:     "Crusader Security",
				Objective: "Scan outpost perimeter and verify relay beacon YD-2972-PP (2/3)",
				Done:      2,
				Total:     3,
				EndsAtMs:  pi64(now.Add(22*time.Minute + 10*time.Second).UnixMilli()),
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Tumbril Cyclone",
			ClassName:    "TMBL_Cyclone",
			Manufacturer: "Tumbril Land Systems",
			Type:         "GROUND",
			Hull:         p(0.96),
			ShieldLevel:  p(0.84),
			ShieldFaces:  pfSlice(0.84),
			H2:           p(0.82),
			Speed:        p(spd),
			Heading:      p(hdg),
			BoostEngaged: false,
			BoostReserve: p(0.91),
			Landed:       pb_(true),
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "CLOSED", Lock: "UNLOCKED"},
			Annunciators: nominalAnns(),
			Power:        defaultPower(true),
		}
		s.Events = baseEvents

	case "cold_dark":
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "FLIGHT",
			UecBalance:   482150,
			Location:     []string{"Stanton", "microTech", "New Babbage", "NBIS Hangar 04"},
			Jurisdiction: "microTech",
			Armistice:    pb_(true),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:       &Gauge{Cur: 100, Max: 100},
				Oxygen:       &Gauge{Cur: 100, Max: 100},
				Hunger:       &Gauge{Cur: 92, Max: 100},
				Thirst:       &Gauge{Cur: 89, Max: 100},
				TempC:        p(36.6),
				HeartRate:    p(68.0),
				Gravity:      p(1.0),
				Pressure:     p(1.0),
				Intoxication: 0,
			},
			Environment: &EnvironmentOut{ExtTempC: p(21.0), Radiation: p(0.0), Breathable: pb_(true)},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Anvil Liberator",
			ClassName:    "ANVL_Liberator",
			Manufacturer: "Anvil Aerospace",
			Type:         "SPACESHIP",
			MasterMode:   "SCM",
			Speed:        p(0.0),
			Altitude:     p(120.0),
			RadarAlt:     p(4.0),
			VSI:          p(0.0),
			Heading:      p(214.0),
			Gear:         "DEPLOYED",
			VTOL:         "RETRACTED",
			Landed:       pb_(true),
			Hull:         p(1.0),
			ShieldLevel:  p(0.0),
			ShieldFaces:  pfSlice(0, 0, 0, 0),
			H2:           p(0.84),
			QTFuel:       p(0.96),
			Power: map[string]bool{
				"Powerplant": false, "Engines": false, "Weapons": false,
				"Coolers": false, "Life Support": false, "Gravity": false,
				"Sensors": false, "Shield Gen": false, "Shield Emit": false,
			},
			Annunciators: []Ann{
				{"PWR", "off"}, {"WPN", "off"}, {"THR", "off"}, {"SHLD", "off"}, {"COOL", "off"},
				{"QDRV", "off"}, {"RADR", "off"}, {"PROX", "off"}, {"HIT", "off"}, {"MISL", "off"},
			},
		}
		s.Events = baseEvents

	case "anvil":
		anns := []Ann{
			{"PWR", "nominal"}, {"WPN", "minor"}, {"THR", "nominal"},
			{"SHLD", "off"}, {"PROX", "nominal"}, {"QDRV", "nominal"},
			{"RADR", "nominal"}, {"MISL", "nominal"}, {"COOL", "off"}, {"HIT", "nominal"},
		}
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "FLIGHT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "microTech", "New Babbage Approach"},
			Jurisdiction: "microTech",
			Armistice:    pb_(true), // New Babbage landing corridor is an Armistice zone
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 99, Max: 100},
				Hunger:    &Gauge{Cur: 89, Max: 100},
				Thirst:    &Gauge{Cur: 85, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(78 + 4*wave(t, 6, 0)),
				Gravity:   p(1.0),
				Pressure:  p(1.0),
			},
			Environment: &EnvironmentOut{ExtTempC: p(-48.5), Radiation: p(0.02), Breathable: pb_(true)},
			Contract: &Contract{
				Title:     "Priority Atmospheric Supply Drop — microTech",
				Giver:     "microTech Logistics Division",
				Objective: "Descend to New Babbage landing corridor & deploy armored payload (2/3)",
				Done:      2,
				Total:     3,
				EndsAtMs:  pi64(now.Add(14*time.Minute + 32*time.Second).UnixMilli()),
			},
		}
		s.Vehicle = &VehicleOut{
			Name:           "Anvil Liberator",
			ClassName:      "ANVL_Liberator",
			Manufacturer:   "Anvil Aerospace",
			Type:           "SPACESHIP",
			MasterMode:     "SCM",
			MMSpooled:      true,
			Hull:           p(0.98),
			ShieldLevel:    p(0.88),
			ShieldFaces:  pfSlice(0.92, 0.88, 0.95, 0.76),
			H2:             p(0.84),
			QTFuel:         p(0.73),
			Speed:          p(114 + 5*wave(t, 10, 0)),
			Altitude:       p(4280 + 55*wave(t, 12, 0)),
			RadarAlt:       p(1240 + 40*wave(t, 12, 0)),
			VSI:            p(-11.4 + 3.2*wave(t, 9, 0)),
			AtmoDensity:    p(0.92),
			Heading:        p(math.Mod(260+6*wave(t, 16, 0)+360, 360)),
			G:              p(1.4 + 0.35*wave(t, 6, 0)),
			GPeak:          p(3.2),
			BoostEngaged:   false,
			BoostReserve:   p(0.68),
			Landed:         pb_(false),
			Gear:           "RETRACTED",
			VTOL:           "DEPLOYED",
			Transformation: "STANDARD", // Liberator has no folding wings/hull
			Lights:         pb_(true),
			Doors:          &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Coupled:        pb_(true),
			IFCS: &IFCSOut{
				Coupled:          av(true, true),
				ESP:              av(true, true),
				GSafe:            av(true, true),
				Cruise:           av(true, false),
				SpeedLimiter:     av(true, true),
				GravityComp:      av(true, true),
				WindComp:         av(true, true),
				CommandBehaviour: av(true, true),
				ProxAssist:       av(true, true),
				Stability:        av(true, true),
				Core:             av(true, true),
				LightAmp:         true,
			},
			Quantum:      &QuantumOut{State: "IDLE", Spool: 0, Calib: 0},
			Annunciators: anns,
			Power:        defaultPower(true),
		}
		s.Weapons = &WeaponsOut{
			Preset:      "Defense Turrets",
			PresetIndex: 0,
			Settings:    &WeaponsSettingsOut{UseLagPips: true, PrecisionLines: true},
			Weapons: []WeaponOut{
				{Name: "CF-557 Galdereen Repeater (Manned Turret)", Powered: true, Ready: true, Group: true},
				{Name: "CF-337 Panther Repeater (Port Remote Turret)", Powered: true, Ready: true, Group: true},
				{Name: "CF-337 Panther Repeater (Stbd Remote Turret)", Powered: true, Ready: true, Group: true},
				{Name: "M2C \"Swarm\" PDC", Powered: true, Ready: true, Group: false},
			},
			Countermeasures: map[string]uint32{"DECOY": 96, "NOISE": 10},
		}
		s.Events = baseEvents

	case "quantum":
		qtRem := math.Max(4, 48-math.Mod(t, 44))
		qtDistKm := qtRem * 384000.0
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "FLIGHT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Transit Corridor"},
			Jurisdiction: "UEE",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 100, Max: 100},
				Hunger:    &Gauge{Cur: 88, Max: 100},
				Thirst:    &Gauge{Cur: 84, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(72),
				Gravity:   p(1.0),
				Pressure:  p(1.0),
			},
			Environment: &EnvironmentOut{ExtTempC: p(-270.0), Radiation: p(0.01), Breathable: pb_(true)},
			Contract: &Contract{
				Title:     "Priority Orbital Supply Escort — microTech",
				Giver:     "microTech Logistics Division",
				Objective: "Jump to microTech orbital staging marker",
				Done:      1,
				Total:     3,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "Anvil Liberator",
			ClassName:    "ANVL_Liberator",
			Manufacturer: "Anvil Aerospace",
			Type:         "SPACESHIP",
			MasterMode:   "NAVIGATION",
			MMSpooled:    true,
			Hull:         p(0.98),
			ShieldLevel:  p(0.0),
			ShieldFaces:  pfSlice(0, 0, 0, 0),
			H2:           p(0.84),
			QTFuel:       p(0.78),
			Speed:        p(215000000),
			Heading:      p(42),
			G:            p(1.0),
			GPeak:        p(2.4),
			BoostReserve: p(1.0),
			Gear:         "RETRACTED",
			Coupled:      pb_(true),
			Quantum: &QuantumOut{
				State:    "TRAVELING",
				Spool:    1.0,
				Calib:    1.0,
				Dest:     "microTech — Port Tressler",
				ETA:      p(qtRem),
				RemainKm: p(qtDistKm),
			},
			Annunciators: nominalAnns(),
			Power:        defaultPower(true),
		}
		s.Events = baseEvents

	case "ursa":
		spd := 18.2 + 3.4*wave(t, 10, 0)
		hdg := math.Mod(84+12*wave(t, 18, 0)+360, 360)
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Driver",
			OperatorMode: "FLIGHT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Hurston", "Lorville Perimeter"},
			Jurisdiction: "Hurston Dynamics",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 100, Max: 100},
				Hunger:    &Gauge{Cur: 85, Max: 100},
				Thirst:    &Gauge{Cur: 80, Max: 100},
				TempC:     p(37.0),
				HeartRate: p(76),
				Gravity:   p(1.0),
				Pressure:  p(1.0),
			},
			Environment: &EnvironmentOut{ExtTempC: p(31.4), Radiation: p(0.04), Breathable: pb_(true)},
			Contract: &Contract{
				Title:     "Surface Recon — Hurston Sector 4",
				Giver:     "Hurston Dynamics",
				Objective: "Investigate downed satellite telemetry beacon",
				Done:      1,
				Total:     2,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:         "RSI Ursa Rover",
			ClassName:    "RSI_Ursa_Rover",
			Manufacturer: "Roberts Space Industries",
			Type:         "GROUND",
			Hull:         p(0.96),
			ShieldLevel:  p(0.91),
			ShieldFaces:  pfSlice(0.91),
			H2:           p(0.88),
			Speed:        p(spd),
			Heading:      p(hdg),
			BoostReserve: p(0.90),
			Landed:       pb_(true),
			Lights:       pb_(true),
			Doors:        &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Annunciators: nominalAnns(),
			Power:        defaultPower(true),
		}
		s.Events = baseEvents

	case "aegis":
		ct := math.Mod(t, 18)
		front := clamp01(1 - 0.52*pulse(ct, 1.5, 5) - 0.30*pulse(ct, 8, 5))
		left := clamp01(1 - 0.45*pulse(ct, 4, 6))
		right := clamp01(1 - 0.38*pulse(ct, 11, 6))
		back := clamp01(1 - 0.18*pulse(ct, 6, 7))
		shAvg := (front + back + left + right) / 4
		anns := nominalAnns()
		if front < 0.65 {
			anns[3] = Ann{"SHLD", "minor-flash"}
			anns[8] = Ann{"HIT", "major-flash"}
		}
		if ct > 9 && ct < 13 {
			anns[9] = Ann{"MISL", "major-flash"}
		}
		s.Actor = &ActorOut{
			Player:       "Bear_ZG",
			Locomotion:   "SEATED",
			CrewRole:     "PILOT",
			Seat:         "Pilot",
			OperatorMode: "COMBAT",
			UecBalance:   1482500,
			Location:     []string{"Stanton", "Hurston", "Aberdeen High Orbit"},
			Jurisdiction: "Hurston Dynamics",
			Armistice:    pb_(false),
			CrimeStat:    0,
			Vitals: &Vitals{
				Health:    &Gauge{Cur: 100, Max: 100},
				Oxygen:    &Gauge{Cur: 99, Max: 100},
				Hunger:    &Gauge{Cur: 91, Max: 100},
				Thirst:    &Gauge{Cur: 88, Max: 100},
				TempC:     p(37.2),
				HeartRate: p(112 + 10*wave(t, 3.5, 0)),
				Gravity:   p(0.0),
				Pressure:  p(1.0),
			},
			Environment: &EnvironmentOut{ExtTempC: p(-260.0), Radiation: p(0.03), Breathable: pb_(false)},
			Contract: &Contract{
				Title:     "Extreme Risk Target — Aberdeen",
				Giver:     "Hurston Dynamics Security",
				Objective: "Eliminate Nine Tails Hammerhead escort wing",
				Done:      2,
				Total:     4,
			},
		}
		s.Vehicle = &VehicleOut{
			Name:          "Aegis Sabre",
			ClassName:     "AEGS_Sabre",
			Manufacturer:  "Aegis Dynamics",
			Type:          "SPACESHIP",
			MasterMode:    "SCM",
			MMSpooled:     true,
			Hull:          p(0.89),
			ShieldLevel:   p(shAvg),
			ShieldFaces:  pfSlice(front, back, left, right),
			H2:            p(0.74),
			QTFuel:        p(0.68),
			Speed:         p(245 + 58*wave(t, 5, 0)),
			Altitude:      p(4260 + 210*wave(t, 8, 0)),
			RadarAlt:      p(3810 + 210*wave(t, 8, 0)),
			VSI:           p(28 * wave(t, 5, 1.2)),
			AtmoDensity:   p(0.02),
			Heading:       p(math.Mod(42+35*wave(t, 10, 0)+360, 360)),
			G:             p(math.Abs(4.6*wave(t, 3.8, 0) + 1.1)),
			GPeak:         p(8.9),
			BoostEngaged:  math.Sin(t*1.2) > 0.3,
			BoostOutput:   p(0.85),
			BoostReserve:  p(0.58 + 0.16*wave(t, 9, 0)),
			BoostCritical: false,
			Landed:        pb_(false),
			Gear:          "RETRACTED",
			Lights:        pb_(false),
			Doors:         &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
			Coupled:       pb_(true),
			IFCS: &IFCSOut{
				Coupled:      av(true, true),
				ESP:          av(true, true),
				GSafe:        av(true, false),
				Cruise:       av(true, false),
				SpeedLimiter: av(true, false),
				Stability:    av(true, true),
				Core:         av(true, true),
			},
			Quantum:      &QuantumOut{State: "IDLE"},
			Annunciators: anns,
			Power:        defaultPower(true),
		}
		s.Weapons = &WeaponsOut{
			Preset:      "Quad Repeaters",
			PresetIndex: 0,
			Settings:    &WeaponsSettingsOut{StaggeredFire: true, UseLagPips: true},
			Weapons: []WeaponOut{
				{Name: "CF-337 Panther Repeater", Powered: true, Ready: true, Group: true},
				{Name: "CF-337 Panther Repeater", Powered: true, Ready: true, Group: true},
				{Name: "CF-337 Panther Repeater", Powered: true, Ready: true, Group: true},
				{Name: "CF-337 Panther Repeater", Powered: true, Ready: true, Group: true},
			},
			Countermeasures: map[string]uint32{"DECOY": 18, "NOISE": 3},
		}
		s.Events = baseEvents

	default:
		// Generic manufacturer showcase scene (drake, rsi, crusader, origin, misc, mirai, cnou, greycat, esperia, banu, aopoa, gatac)
		s.Actor, s.Vehicle, s.Weapons = makeManufacturerScene(scene, t)
		s.Events = baseEvents
	}

	delta := int64(145000)
	s.Session = &SessionOut{
		StartedAtMs: now.Add(-42*time.Minute - 15*time.Second).UnixMilli(),
		UecDelta:    &delta,
		Deaths:      0,
		Incaps:      1,
	}
	derive(s)
	return s
}

func makeManufacturerScene(scene string, t float64) (*ActorOut, *VehicleOut, *WeaponsOut) {
	type spec struct {
		name, cls, mfg, vtype, op string
		faces                     int
	}
	table := map[string]spec{
		"drake":    {"Drake Corsair", "DRAK_Corsair", "Drake Interplanetary", "SPACESHIP", "FLIGHT", 4},
		"rsi":      {"RSI Zeus Mk II ES", "RSI_Zeus_ES", "Roberts Space Industries", "SPACESHIP", "FLIGHT", 4},
		"crusader": {"Crusader C1 Spirit", "CRUS_Spirit_C1", "Crusader Industries", "SPACESHIP", "FLIGHT", 2},
		"origin":   {"Origin 400i", "ORIG_400i", "Origin Jumpworks", "SPACESHIP", "FLIGHT", 4},
		"misc":     {"MISC Freelancer MAX", "MISC_Freelancer_MAX", "MISC", "SPACESHIP", "FLIGHT", 2},
		"mirai":    {"Mirai Fury MX", "MRAI_Fury_MX", "Mirai", "SPACESHIP", "COMBAT", 1},
		"cnou":     {"CNOU Nomad", "CNOU_Nomad", "Consolidated Outland", "SPACESHIP", "FLIGHT", 2},
		"greycat":  {"Greycat ROC", "GRIN_ROC", "Greycat Industrial", "GROUND", "MINING", 1},
		"esperia":  {"Esperia Talon", "ESPR_Talon", "Esperia", "SPACESHIP", "COMBAT", 1},
		"banu":     {"Banu Defender", "BANU_Defender", "Banu", "SPACESHIP", "FLIGHT", 2},
		"aopoa":    {"Aopoa San'tok.yai", "XNAA_Santokyai", "Aopoa", "SPACESHIP", "COMBAT", 2},
		"gatac":    {"Gatac Syulen", "GAMA_Syulen", "Gatac Manufacture", "SPACESHIP", "FLIGHT", 1},
	}
	sp, ok := table[scene]
	if !ok {
		sp = table["drake"]
	}
	var faces []*float64
	for i := 0; i < sp.faces; i++ {
		faces = append(faces, p(clamp01(0.92+0.04*wave(t, 9, float64(i)))))
	}
	ao := &ActorOut{
		Player:       "Bear_ZG",
		Locomotion:   "SEATED",
		CrewRole:     "PILOT",
		Seat:         "Pilot",
		OperatorMode: sp.op,
		UecBalance:   1482500,
		Location:     []string{"Stanton", "ArcCorp", "Lyria Orbit"},
		Jurisdiction: "ArcCorp",
		Armistice:    pb_(false),
		CrimeStat:    0,
		Vitals: &Vitals{
			Health: &Gauge{Cur: 100, Max: 100}, Oxygen: &Gauge{Cur: 99, Max: 100},
			Hunger: &Gauge{Cur: 85, Max: 100}, Thirst: &Gauge{Cur: 82, Max: 100},
			TempC: p(37.0), HeartRate: p(78), Gravity: p(0.0), Pressure: p(1.0),
		},
		Environment: &EnvironmentOut{ExtTempC: p(-180), Radiation: p(0.02), Breathable: pb_(false)},
	}
	vo := &VehicleOut{
		Name:         sp.name,
		ClassName:    sp.cls,
		Manufacturer: sp.mfg,
		Type:         sp.vtype,
		MasterMode:   "SCM",
		MMSpooled:    true,
		Hull:         p(0.97),
		ShieldLevel:  p(0.93),
		ShieldFaces:  faces,
		H2:           p(0.81),
		QTFuel:       p(0.75),
		Speed:        p(165 + 25*wave(t, 10, 0)),
		Altitude:     p(6400 + 120*wave(t, 12, 0)),
		RadarAlt:     p(5800 + 120*wave(t, 12, 0)),
		VSI:          p(8 * wave(t, 10, 0.5)),
		Heading:      p(math.Mod(110+20*wave(t, 16, 0)+360, 360)),
		G:            p(1.2),
		GPeak:        p(3.8),
		BoostReserve: p(0.91),
		Gear:         "RETRACTED",
		Lights:       pb_(sp.vtype == "GROUND"),
		Doors:        &DoorsOut{Open: "CLOSED", Lock: "LOCKED"},
		Coupled:      pb_(true),
		IFCS: &IFCSOut{
			Coupled:      av(true, true),
			ESP:          av(true, true),
			GSafe:        av(true, true),
			SpeedLimiter: av(true, true),
			Stability:    av(true, true),
			Core:         av(true, true),
		},
		Quantum:      &QuantumOut{State: "IDLE"},
		Annunciators: nominalAnns(),
		Power:        defaultPower(true),
	}
	wo := &WeaponsOut{
		Preset: "Primary Weapons",
		Weapons: []WeaponOut{
			{Name: "Laser Repeater S3", Powered: true, Ready: true, Group: true},
			{Name: "Laser Repeater S3", Powered: true, Ready: true, Group: true},
		},
		Countermeasures: map[string]uint32{"DECOY": 16, "NOISE": 4},
	}
	return ao, vo, wo
}

func runDemo(ctx context.Context, h *Hub) {
	sim := &demoSim{start: time.Now(), scene: h.getDemoScene()}
	tk := time.NewTicker(100 * time.Millisecond) // 10 Hz smooth demo updates
	defer tk.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-tk.C:
			if sc := h.getDemoScene(); sc != sim.scene {
				sim.scene = sc
				sim.start = now
			}
			h.setDemoSnap(sim.frame(now))
		}
	}
}

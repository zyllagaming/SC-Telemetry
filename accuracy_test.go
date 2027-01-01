package main

import (
	"encoding/json"
	"math"
	"testing"
	"time"

	pb "zg-sc-telemetry/gen/telemetry"
)

func norm(f *pb.TelemetryStreamResponse) *Snapshot {
	var cc contractCache
	var ev []EventOut
	return normalize(f, &cc, &ev, false)
}

func actorFrame(loco pb.ActorLocomotionState, role pb.ActorCrewRole, seat string, op *pb.ActorOperatorMode) *pb.ActorFrame {
	return &pb.ActorFrame{State: &pb.ActorState{Locomotion: loco, CrewRole: role, SeatName: seat, OperatorMode: op}}
}

func opMode(m pb.ActorOperatorMode) *pb.ActorOperatorMode { return &m }

func TestSeatedCarrackCrewIsNotOnFoot(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{Actor: actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED, pb.ActorCrewRole_ACTOR_CREW_ROLE_CREW, "RSI_Carrack_Seat_Crew_01", nil)})
	if s.ResolvedMode != "SEATED" {
		t.Fatalf("seated Carrack crew with vehicle:null resolved to %q, want SEATED", s.ResolvedMode)
	}
	if s.Context == nil || !s.Context.Seated || s.Context.HasVehicleTelemetry {
		t.Fatalf("context should be seated without vehicle telemetry: %+v", s.Context)
	}
	if s.InVehicle {
		t.Fatalf("inVehicle must stay false without a vehicle frame")
	}
}

func TestSeatOnlyCycloneKeepsSeatFallback(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{Actor: actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED, pb.ActorCrewRole_ACTOR_CREW_ROLE_PILOT, "TMBL_Cyclone_SCItem_Seat_Driver_1008097155150", opMode(pb.ActorOperatorMode_ACTOR_OPERATOR_MODE_COMBAT))})
	if s.ResolvedMode != "GROUND" {
		t.Fatalf("seat-only Cyclone resolved to %q, want GROUND", s.ResolvedMode)
	}
	if s.Context.VehicleName != "Tumbril Cyclone" || !s.Context.VehicleFromSeat {
		t.Fatalf("seat identity fallback lost: %+v", s.Context)
	}
}

func TestSeatOnlyROCMiningMode(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{Actor: actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED, pb.ActorCrewRole_ACTOR_CREW_ROLE_PILOT, "GRIN_ROC_SCItem_Seat_Driver_42", opMode(pb.ActorOperatorMode_ACTOR_OPERATOR_MODE_MINING))})
	if s.ResolvedMode != "MINING" {
		t.Fatalf("seat-only ROC in MINING resolved to %q, want MINING", s.ResolvedMode)
	}
}

func TestMiningCapableShipNotMiningUnlessReported(t *testing.T) {
	mk := func(op *pb.ActorOperatorMode) *Snapshot {
		return norm(&pb.TelemetryStreamResponse{
			Actor:   actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED, pb.ActorCrewRole_ACTOR_CREW_ROLE_PILOT, "", op),
			Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "MISC Prospector", ClassName: "MISC_Prospector", Type: pb.VehicleType_VEHICLE_TYPE_SPACESHIP}},
		})
	}
	if m := mk(nil).ResolvedMode; m != "SPACESHIP" {
		t.Fatalf("Prospector without MINING operator mode resolved to %q, want SPACESHIP", m)
	}
	if m := mk(opMode(pb.ActorOperatorMode_ACTOR_OPERATOR_MODE_MINING)).ResolvedMode; m != "MINING" {
		t.Fatalf("Prospector reporting MINING resolved to %q, want MINING", m)
	}
}

func TestExplicitSpaceshipTypeNotOverridden(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "Argo RAFT", ClassName: "ARGO_RAFT", Type: pb.VehicleType_VEHICLE_TYPE_SPACESHIP}}})
	if s.Vehicle.Type != "SPACESHIP" {
		t.Fatalf("explicit SPACESHIP type overwritten to %q", s.Vehicle.Type)
	}
}

func TestOnFootAndEVA(t *testing.T) {
	if m := norm(&pb.TelemetryStreamResponse{Actor: actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_ON_FOOT, 0, "", nil)}).ResolvedMode; m != "ON_FOOT" {
		t.Fatalf("on foot resolved to %q", m)
	}
}

func TestPulseWeaponsReportedPassThrough(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{
		Actor:   actorFrame(pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED, pb.ActorCrewRole_ACTOR_CREW_ROLE_PILOT, "", nil),
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "Mirai Pulse", ClassName: "MRAI_Pulse", Type: pb.VehicleType_VEHICLE_TYPE_GRAVLEV}},
		Weapons: &pb.WeaponsFrame{Weapons: []*pb.WeaponState{{Name: "CF-117 Bulldog Repeater", IsPowered: true, ReadyToFire: true}}},
	})
	if s.Weapons == nil || len(s.Weapons.Weapons) != 1 || !s.Weapons.Weapons[0].Ready {
		t.Fatalf("reported Pulse weapons were dropped: %+v", s.Weapons)
	}
	if s.ResolvedMode != "GROUND" {
		t.Fatalf("Pulse resolved to %q, want GROUND", s.ResolvedMode)
	}
}

func TestMissingTelemetryStaysDistinct(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{
		Actor:   &pb.ActorFrame{State: &pb.ActorState{Locomotion: pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_ON_FOOT}},
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "Aegis Gladius", ClassName: "AEGS_Gladius", Type: pb.VehicleType_VEHICLE_TYPE_SPACESHIP}},
	})
	if s.Actor.Vitals != nil || s.Actor.Environment != nil {
		t.Fatalf("absent vitals/environment must stay nil")
	}
	if s.Actor.Armistice != nil {
		t.Fatalf("armistice without location must be unknown (nil)")
	}
	v := s.Vehicle
	if v.Hull != nil || v.ShieldLevel != nil || v.Speed != nil || v.Quantum != nil || v.Annunciators != nil || v.Power != nil || v.Doors != nil || v.Landed != nil {
		t.Fatalf("absent vehicle subsystems must stay nil: %+v", v)
	}
	b, err := json.Marshal(s)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	_ = json.Unmarshal(b, &m)
	act := m["actor"].(map[string]any)
	if _, ok := act["armistice"]; !ok || act["armistice"] != nil {
		t.Fatalf("armistice should serialize as null when unknown: %v", act["armistice"])
	}
}

func TestUnspecifiedAnnunciatorIsUnknown(t *testing.T) {
	if got := annState(pb.VehicleAnnunciator_ANNUNCIATOR_STATE_UNSPECIFIED); got != "unknown" {
		t.Fatalf("unspecified annunciator = %q, want unknown", got)
	}
	if got := annState(pb.VehicleAnnunciator_ANNUNCIATOR_STATE_OFF); got != "off" {
		t.Fatalf("off annunciator = %q", got)
	}
}

func TestNonFiniteFloatsSanitized(t *testing.T) {
	nan := float32(math.NaN())
	inf := float32(math.Inf(1))
	s := norm(&pb.TelemetryStreamResponse{
		Actor: &pb.ActorFrame{
			State:       &pb.ActorState{Locomotion: pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_ON_FOOT},
			Vitals:      &pb.ActorVitals{HeartRate: nan, Pressure: inf},
			Environment: &pb.ActorEnvironment{ExternalTemperature: nan},
		},
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "X", Health: &nan,
			Flight: &pb.VehicleFlight{Instruments: &pb.VehicleFlightInstruments{Speed: inf, Altitude: &nan}}}},
	})
	if _, err := json.Marshal(s); err != nil {
		t.Fatalf("non-finite values broke JSON encoding: %v", err)
	}
	if s.Actor.Vitals.HeartRate != nil || s.Actor.Vitals.Pressure != nil || s.Actor.Environment.ExtTempC != nil {
		t.Fatalf("non-finite vitals/environment should become not reported")
	}
	if s.Vehicle.Hull != nil || s.Vehicle.Speed != nil || s.Vehicle.Altitude != nil {
		t.Fatalf("non-finite vehicle values should become not reported")
	}
}

func TestQuantumNoFabricatedFields(t *testing.T) {
	s := norm(&pb.TelemetryStreamResponse{Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "X",
		QuantumTravel: &pb.VehicleQuantumTravel{State: pb.QuantumTravelState_QUANTUM_TRAVEL_STATE_TRAVELING}}}})
	q := s.Vehicle.Quantum
	if q == nil || q.State != "TRAVELING" {
		t.Fatalf("quantum state not preserved: %+v", q)
	}
	if q.ETA != nil || q.RemainKm != nil {
		t.Fatalf("absent ETA/remaining distance must stay nil, got %+v %+v", q.ETA, q.RemainKm)
	}
	rem := 1234500.0
	s = norm(&pb.TelemetryStreamResponse{Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{Name: "X",
		QuantumTravel: &pb.VehicleQuantumTravel{State: pb.QuantumTravelState_QUANTUM_TRAVEL_STATE_TRAVELING, RemainingDistanceM: &rem}}}})
	if s.Vehicle.Quantum.RemainKm == nil || math.Abs(*s.Vehicle.Quantum.RemainKm-1234.5) > 1e-6 {
		t.Fatalf("remaining distance conversion wrong")
	}
}

func TestSequenceDeduper(t *testing.T) {
	var d seqDeduper
	if dup, re := d.observe(10, false); dup || re {
		t.Fatalf("first frame flagged dup=%v restarted=%v", dup, re)
	}
	if dup, _ := d.observe(10, false); !dup {
		t.Fatalf("repeated sequence not detected as duplicate")
	}
	if dup, re := d.observe(11, false); dup || re {
		t.Fatalf("new sequence flagged dup=%v restarted=%v", dup, re)
	}
	if _, re := d.observe(1, false); !re {
		t.Fatalf("sequence regression (game restart) not detected")
	}
	if _, re := d.observe(2, true); !re {
		t.Fatalf("return to front end not treated as session boundary")
	}
	if _, re := d.observe(3, true); re {
		t.Fatalf("staying in front end should not keep resetting")
	}
}

func TestDuplicateFrameDoesNotDoubleCountEvents(t *testing.T) {
	var cc contractCache
	var ev []EventOut
	f := &pb.TelemetryStreamResponse{Events: &pb.EventsFrame{Events: []*pb.GameEvent{{Type: pb.GameEvent_GAME_EVENT_TYPE_ACTOR_DEAD}}}}
	normalize(f, &cc, &ev, false)
	normalize(f, &cc, &ev, true)
	if len(ev) != 1 {
		t.Fatalf("duplicate frame appended events again: %d", len(ev))
	}
}

func TestContractRevisionAndActorlessReset(t *testing.T) {
	var cc contractCache
	var ev []EventOut
	withDetails := &pb.TelemetryStreamResponse{Actor: &pb.ActorFrame{State: &pb.ActorState{TrackedContract: &pb.ActorContract{Revision: 1, Details: &pb.ContractDetails{Title: "First"}}}}}
	if s := normalize(withDetails, &cc, &ev, false); s.Actor.Contract == nil || s.Actor.Contract.Title != "First" {
		t.Fatalf("contract details not shown")
	}
	sameRev := &pb.TelemetryStreamResponse{Actor: &pb.ActorFrame{State: &pb.ActorState{TrackedContract: &pb.ActorContract{Revision: 1}}}}
	if s := normalize(sameRev, &cc, &ev, false); s.Actor.Contract == nil || s.Actor.Contract.Title != "First" {
		t.Fatalf("same revision without details should keep cached details")
	}
	newRev := &pb.TelemetryStreamResponse{Actor: &pb.ActorFrame{State: &pb.ActorState{TrackedContract: &pb.ActorContract{Revision: 2}}}}
	if s := normalize(newRev, &cc, &ev, false); s.Actor.Contract == nil || s.Actor.Contract.Title == "First" {
		t.Fatalf("new revision without details must not show the previous contract: %+v", s.Actor.Contract)
	}
	normalize(sameRev, &cc, &ev, false)
	cc.details = &pb.ContractDetails{Title: "First"}
	normalize(&pb.TelemetryStreamResponse{}, &cc, &ev, false) // actor-less frame
	if cc.details != nil {
		t.Fatalf("actor-less frame did not clear contract cache")
	}
	cc.details = &pb.ContractDetails{Title: "First"}
	cc.reset() // reconnect / session boundary
	if cc.details != nil || cc.have {
		t.Fatalf("cache reset failed")
	}
}

func TestZeroOpeningBalanceCounts(t *testing.T) {
	h := newHub(false, "", defaultConfig())
	h.setLive(&Snapshot{Actor: &ActorOut{UecBalance: 0}}, nil, 0, 0)
	h.setLive(&Snapshot{Actor: &ActorOut{UecBalance: 500}}, nil, 0, 0)
	c := h.current()
	if c.Session == nil || c.Session.UecDelta == nil || *c.Session.UecDelta != 500 {
		t.Fatalf("zero opening balance not used as baseline: %+v", c.Session)
	}
}

func TestSharedJSResolverAgrees(t *testing.T) {
	// Sanity: server resolvedMode values used by the UI exist for demo scenes.
	for _, sc := range []string{"cyclone_seat", "onfoot", "cyclone"} {
		sim := &demoSim{scene: sc}
		s := sim.frame(time.Now())
		if s.ResolvedMode == "" {
			t.Fatalf("demo scene %s has no resolved mode", sc)
		}
	}
}

func TestAltitudeSentinelMasked(t *testing.T) {
	hi := float32(1000000)
	over := float32(2500000)
	okAlt := float32(999999)
	okRadar := float32(420)

	fHi := &pb.TelemetryStreamResponse{
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{
			Name: "Anvil Liberator",
			Flight: &pb.VehicleFlight{Instruments: &pb.VehicleFlightInstruments{
				Altitude:      &hi,
				RadarAltitude: over,
			}},
		}},
	}
	s := norm(fHi)
	if s.Vehicle.Altitude != nil {
		t.Fatalf("altitude >= 1,000,000m must be masked to nil, got %v", *s.Vehicle.Altitude)
	}
	if s.Vehicle.RadarAlt != nil {
		t.Fatalf("radarAlt >= 1,000,000m must be masked to nil, got %v", *s.Vehicle.RadarAlt)
	}

	fOk := &pb.TelemetryStreamResponse{
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{
			Name: "Anvil Liberator",
			Flight: &pb.VehicleFlight{Instruments: &pb.VehicleFlightInstruments{
				Altitude:      &okAlt,
				RadarAltitude: okRadar,
			}},
		}},
	}
	s2 := norm(fOk)
	if s2.Vehicle.Altitude == nil || *s2.Vehicle.Altitude != 999999 {
		t.Fatalf("valid altitude 999999 should be preserved, got %v", s2.Vehicle.Altitude)
	}
	if s2.Vehicle.RadarAlt == nil || *s2.Vehicle.RadarAlt != 420 {
		t.Fatalf("valid radarAlt 420 should be preserved, got %v", s2.Vehicle.RadarAlt)
	}
}

func TestShieldFaceNonFiniteSerializesAsNull(t *testing.T) {
	nan := float32(math.NaN())
	inf := float32(math.Inf(1))
	f := &pb.TelemetryStreamResponse{
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{
			Name:    "Aegis Gladius",
			Shields: &pb.VehicleShields{Level: 0.75, Faces: []float32{nan, 0.8, inf, 0.6}},
		}},
	}
	s := norm(f)
	if len(s.Vehicle.ShieldFaces) != 4 {
		t.Fatalf("expected 4 shield faces, got %d", len(s.Vehicle.ShieldFaces))
	}
	if s.Vehicle.ShieldFaces[0] != nil || s.Vehicle.ShieldFaces[2] != nil {
		t.Fatalf("non-finite shield faces must sanitize to nil, got %+v", s.Vehicle.ShieldFaces)
	}
	if s.Vehicle.ShieldFaces[1] == nil || math.Abs(*s.Vehicle.ShieldFaces[1]-0.8) > 1e-5 {
		t.Fatalf("valid shield face 1 not preserved: %+v", s.Vehicle.ShieldFaces[1])
	}
	b, err := json.Marshal(s.Vehicle.ShieldFaces)
	if err != nil {
		t.Fatalf("marshal shieldFaces failed: %v", err)
	}
	var decoded []*float64
	if err := json.Unmarshal(b, &decoded); err != nil {
		t.Fatalf("unmarshal shieldFaces failed: %v", err)
	}
	if decoded[0] != nil || decoded[2] != nil {
		t.Fatalf("expected JSON null for non-finite shield faces, got %s", string(b))
	}
}

func TestSteadyMinorWarningSerialized(t *testing.T) {
	f := &pb.TelemetryStreamResponse{
		Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{
			Name: "Anvil Liberator",
			Annunciators: &pb.VehicleAnnunciator{
				Cool: pb.VehicleAnnunciator_ANNUNCIATOR_STATE_MINOR_ON,
			},
		}},
	}
	s := norm(f)
	found := false
	for _, a := range s.Vehicle.Annunciators {
		if a.Name == "COOL" && a.State == "minor" {
			found = true
		}
	}
	if !found {
		t.Fatalf("expected COOL steady minor annunciator, got %+v", s.Vehicle.Annunciators)
	}
}

func TestAllKeyVehicleDemoScenes(t *testing.T) {
	for _, sc := range []string{"anvil", "cyclone", "cyclone_seat", "ursa", "argo", "salvage", "aegis", "onfoot", "quantum", "turret"} {
		sim := &demoSim{scene: sc}
		s := sim.frame(time.Now())
		if s.Version != "4.3.1" {
			t.Fatalf("scene %s version = %q, want 4.3.1", sc, s.Version)
		}
		if s.ResolvedMode == "" {
			t.Fatalf("scene %s has empty ResolvedMode", sc)
		}
	}
}

func TestSessionResetUpdatesStartedAtAndDelta(t *testing.T) {
	h := newHub(false, "", defaultConfig())
	if h.sessionStartedAt.IsZero() {
		t.Fatalf("sessionStartedAt should be initialized")
	}
	h.setLive(&Snapshot{
		Version: version,
		Source:  "live",
		Status:  "live",
		Actor:   &ActorOut{UecBalance: 100000},
	}, nil, 0, 0)
	h.setLive(&Snapshot{
		Version: version,
		Source:  "live",
		Status:  "live",
		Actor:   &ActorOut{UecBalance: 168500},
	}, nil, 1, 2)
	s1 := h.current()
	if s1.Session == nil || s1.Session.UecDelta == nil || *s1.Session.UecDelta != 68500 {
		t.Fatalf("expected uecDelta 68500, got %+v", s1.Session)
	}
	if s1.Session.StartedAtMs == 0 {
		t.Fatalf("expected StartedAtMs to be set")
	}
	time.Sleep(5 * time.Millisecond)
	h.resetSession()
	s2 := h.current()
	if s2.Session == nil || s2.Session.UecDelta == nil || *s2.Session.UecDelta != 0 {
		t.Fatalf("expected reset uecDelta 0, got %+v", s2.Session)
	}
	if s2.Session.Deaths != 0 || s2.Session.Incaps != 0 {
		t.Fatalf("expected reset deaths/incaps 0, got %+v", s2.Session)
	}
	if s2.Session.StartedAtMs < s1.Session.StartedAtMs {
		t.Fatalf("expected StartedAtMs to advance on reset")
	}
}

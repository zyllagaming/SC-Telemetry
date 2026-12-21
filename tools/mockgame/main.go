// mockgame: a stand-in for the Star Citizen 5.0 telemetry gRPC server, used only for testing the bridge.
package main

import (
	"context"
	"flag"
	"log"
	"net"
	"os"
	"time"

	pb "zg-sc-telemetry/gen/telemetry"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type srv struct {
	pb.UnimplementedGameTelemetryServiceServer
	pass string
}

func fp(v float32) *float32 { return &v }

func (s *srv) TelemetryStream(_ *pb.TelemetryStreamRequest, stream pb.GameTelemetryService_TelemetryStreamServer) error {
	md, _ := metadata.FromIncomingContext(stream.Context())
	auth := md.Get("authorization")
	if len(auth) == 0 || auth[0] != "Bearer "+s.pass {
		log.Printf("rejected stream: auth=%q", auth)
		return status.Error(codes.Unauthenticated, "bad passphrase")
	}
	log.Printf("stream opened with correct Bearer passphrase")
	var seq uint64
	for {
		seq++
		f := &pb.TelemetryStreamResponse{
			Header: &pb.FrameHeader{Sequence: seq},
			Game:   &pb.GameFrame{State: pb.GameState_GAME_STATE_IN_GAME},
			Actor: &pb.ActorFrame{State: &pb.ActorState{
				Locomotion: pb.ActorLocomotionState_ACTOR_LOCOMOTION_STATE_SEATED,
				CrimeStat:  3,
				Location: &pb.ActorLocation{Hierarchy: []*pb.LocationName{{DisplayName: "Stanton"}, {DisplayName: "ArcCorp"}, {DisplayName: "Area18"}},
					Jurisdiction: &pb.LocationName{DisplayName: "Advocacy"}},
			},
				Vitals: &pb.ActorVitals{Health: &pb.Gauge{Current: 90, Max: 100}, HeartRate: 80}},
			Vehicle: &pb.VehicleFrame{State: &pb.VehicleState{
				Name: "Anvil F7C Hornet Mk II", Manufacturer: "Anvil Aerospace",
				Health:     fp(0.77),
				Shields:    &pb.VehicleShields{Level: 0.5, Faces: []float32{0.2, 0.9, 0.5, 0.4}},
				MasterMode: &pb.VehicleMasterModeState{Mode: pb.VehicleMasterMode_VEHICLE_MASTER_MODE_SCM, Spooled: true},
				Flight:     &pb.VehicleFlight{Instruments: &pb.VehicleFlightInstruments{Speed: 512, HydrogenFuel: 0.61, QuantumFuel: fp(0.4), Heading: 270}},
			}},
		}
		if err := stream.Send(f); err != nil {
			return err
		}
		select {
		case <-stream.Context().Done():
			return nil
		case <-time.After(50 * time.Millisecond):
		}
	}
}

var _ = context.Background

func main() {
	addr := flag.String("addr", "127.0.0.1:12942", "listen")
	pass := flag.String("pass", "test-pass-123", "expected passphrase")
	flag.Parse()
	ln, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	g := grpc.NewServer()
	pb.RegisterGameTelemetryServiceServer(g, &srv{pass: *pass})
	log.Printf("mock game telemetry on %s", *addr)
	if err := g.Serve(ln); err != nil {
		log.Print(err)
		os.Exit(1)
	}
}

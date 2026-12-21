package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
)

func jsonMarshal(v any) ([]byte, error) { return json.Marshal(v) }

func decodeJSON(r *http.Request, v any) error {
	defer r.Body.Close()
	return json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(v)
}

func ioMulti(f *os.File) io.Writer { return io.MultiWriter(os.Stdout, f) }

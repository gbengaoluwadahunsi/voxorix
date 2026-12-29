package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestHealthzAndProxy(t *testing.T) {
	mockInference := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/healthz" {
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok", "service": "mock-fastapi"})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"proxied": true, "path": r.URL.Path})
	}))
	defer mockInference.Close()

	stats := &gatewayStats{StartedAt: time.Now()}
	limiter := newRateLimiter(50, time.Minute)
	handler, err := newGatewayHandler(mockInference.URL, stats, limiter)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid JSON: %v", err)
	}
	if body["upstream_ok"] != true {
		t.Fatalf("expected upstream_ok=true, got %v", body["upstream_ok"])
	}

	proxyReq := httptest.NewRequest(http.MethodGet, "/api/v1/models", nil)
	proxyRec := httptest.NewRecorder()
	handler.ServeHTTP(proxyRec, proxyReq)
	if proxyRec.Code != http.StatusOK {
		t.Fatalf("expected proxy 200, got %d", proxyRec.Code)
	}
}

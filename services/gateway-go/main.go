package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type gatewayStats struct {
	StartedAt     time.Time
	TotalRequests atomic.Uint64
	ProxyRequests atomic.Uint64
	ProxyErrors   atomic.Uint64
	RateLimited   atomic.Uint64
	ActiveStreams atomic.Int64
}

type rateLimiter struct {
	mu      sync.Mutex
	buckets map[string][]time.Time
	limit   int
	window  time.Duration
}

func newRateLimiter(limit int, window time.Duration) *rateLimiter {
	return &rateLimiter{
		buckets: make(map[string][]time.Time),
		limit:   limit,
		window:  window,
	}
}

func (rl *rateLimiter) allow(ip string) bool {
	now := time.Now()
	cutoff := now.Add(-rl.window)

	rl.mu.Lock()
	defer rl.mu.Unlock()

	hits := rl.buckets[ip]
	kept := hits[:0]
	for _, t := range hits {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= rl.limit {
		rl.buckets[ip] = kept
		return false
	}
	rl.buckets[ip] = append(kept, now)
	return true
}

func clientIP(r *http.Request) string {
	if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
		return strings.TrimSpace(strings.Split(fwd, ",")[0])
	}
	parts := strings.Split(r.RemoteAddr, ":")
	if len(parts) > 0 && parts[0] != "" {
		return parts[0]
	}
	return "local"
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-ID")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("X-Voxorix-Gateway", "go-edge-v1")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func newGatewayHandler(inferenceURL string, stats *gatewayStats, limiter *rateLimiter) (http.Handler, error) {
	target, err := url.Parse(inferenceURL)
	if err != nil {
		return nil, fmt.Errorf("invalid INFERENCE_URL: %w", err)
	}

	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, e error) {
		stats.ProxyErrors.Add(1)
		writeJSON(w, http.StatusBadGateway, map[string]any{
			"error":    "inference_upstream_unavailable",
			"message":  "FastAPI inference engine is offline; frontend may fall back to local rubric scoring.",
			"upstream": inferenceURL,
		})
	}

	httpClient := &http.Client{Timeout: 2 * time.Second}
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		upstreamOK := false
		var upstream map[string]any

		req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, strings.TrimRight(inferenceURL, "/")+"/healthz", nil)
		if err == nil {
			if resp, err := httpClient.Do(req); err == nil {
				defer resp.Body.Close()
				if resp.StatusCode == http.StatusOK {
					upstreamOK = true
					_ = json.NewDecoder(resp.Body).Decode(&upstream)
				}
			}
		}

		writeJSON(w, http.StatusOK, map[string]any{
			"status":      "ok",
			"service":     "voxorix-gateway-go",
			"version":     "1.0.0",
			"uptime_sec":  time.Since(stats.StartedAt).Round(time.Second).Seconds(),
			"upstream_ok": upstreamOK,
			"upstream":    upstream,
			"stats": map[string]any{
				"total_requests": stats.TotalRequests.Load(),
				"proxy_requests": stats.ProxyRequests.Load(),
				"proxy_errors":   stats.ProxyErrors.Load(),
				"rate_limited":   stats.RateLimited.Load(),
				"active_streams": stats.ActiveStreams.Load(),
			},
		})
	})

	mux.HandleFunc("GET /api/v1/gateway/stats", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"service":        "voxorix-gateway-go",
			"uptime_sec":     time.Since(stats.StartedAt).Seconds(),
			"total_requests": stats.TotalRequests.Load(),
			"proxy_requests": stats.ProxyRequests.Load(),
			"proxy_errors":   stats.ProxyErrors.Load(),
			"rate_limited":   stats.RateLimited.Load(),
			"active_streams": stats.ActiveStreams.Load(),
		})
	})

	// Real-time SSE telemetry stream for live UI HUD updates
	mux.HandleFunc("GET /api/v1/stream/telemetry", func(w http.ResponseWriter, r *http.Request) {
		flusher, ok := w.(http.Flusher)
		if !ok {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "streaming_unsupported"})
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		stats.ActiveStreams.Add(1)
		defer stats.ActiveStreams.Add(-1)

		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()

		send := func() {
			data, _ := json.Marshal(map[string]any{
				"ts":             time.Now().UTC().Format(time.RFC3339),
				"total_requests": stats.TotalRequests.Load(),
				"proxy_requests": stats.ProxyRequests.Load(),
				"active_streams": stats.ActiveStreams.Load(),
				"uptime_sec":     int(time.Since(stats.StartedAt).Seconds()),
			})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", data)
			flusher.Flush()
		}

		send()
		for {
			select {
			case <-r.Context().Done():
				return
			case <-ticker.C:
				send()
			}
		}
	})

	// Forward all /api/v1/* inference traffic to FastAPI
	mux.HandleFunc("/api/v1/", func(w http.ResponseWriter, r *http.Request) {
		if !limiter.allow(clientIP(r)) {
			stats.RateLimited.Add(1)
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate_limit_exceeded"})
			return
		}
		stats.ProxyRequests.Add(1)
		proxy.ServeHTTP(w, r)
	})

	wrapped := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		stats.TotalRequests.Add(1)
		started := time.Now()
		mux.ServeHTTP(w, r)
		if r.URL.Path != "/api/v1/stream/telemetry" {
			log.Printf("[voxorix-go] %s %s (%s)", r.Method, r.URL.Path, time.Since(started).Round(time.Millisecond))
		}
	})

	return withCORS(wrapped), nil
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	inferenceURL := os.Getenv("INFERENCE_URL")
	if inferenceURL == "" {
		inferenceURL = "http://127.0.0.1:8000"
	}

	stats := &gatewayStats{StartedAt: time.Now()}
	limiter := newRateLimiter(120, time.Minute)
	handler, err := newGatewayHandler(inferenceURL, stats, limiter)
	if err != nil {
		log.Fatalf("gateway init failed: %v", err)
	}

	log.Printf("Voxorix Go Gateway listening on :%s -> upstream FastAPI %s", port, inferenceURL)
	if err := http.ListenAndServe(":"+port, handler); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}

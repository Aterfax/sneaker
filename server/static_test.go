package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

func newStaticRouter(assetsPath *string) http.Handler {
	h := &httpServer{config: &Config{AssetsPath: assetsPath}}
	r := chi.NewRouter()
	r.Get("/static/*", h.serveEmbeddedStaticAssets)
	return r
}

func TestServeEmbeddedStaticAssetsWithAssetsPath(t *testing.T) {
	base := t.TempDir()

	// A file one level above the assets dir; traversal must not reach it.
	secretPath := filepath.Join(filepath.Dir(base), "secret.txt")
	if err := os.WriteFile(secretPath, []byte("topsecret"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(base, "app.js"), []byte("legit"), 0644); err != nil {
		t.Fatal(err)
	}

	router := newStaticRouter(&base)

	t.Run("serves legitimate asset", func(t *testing.T) {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/static/app.js", nil))
		if w.Code != http.StatusOK || w.Body.String() != "legit" {
			t.Fatalf("expected 200 'legit', got %d %q", w.Code, w.Body.String())
		}
	})

	traversalPaths := []string{
		"/static/../secret.txt",
		"/static/../../secret.txt",
		"/static/..%2fsecret.txt",
		"/static/%2e%2e/secret.txt",
		"/static/..",
		"/static/../../../../etc/passwd",
	}
	for _, p := range traversalPaths {
		t.Run("blocks "+p, func(t *testing.T) {
			w := httptest.NewRecorder()
			router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, p, nil))
			if w.Code == http.StatusOK {
				t.Fatalf("path traversal was served (status 200, body %q)", strings.TrimSpace(w.Body.String()))
			}
		})
	}
}

func TestServeEmbeddedStaticAssetsEmbeddedMode(t *testing.T) {
	router := newStaticRouter(nil)

	t.Run("serves embedded asset", func(t *testing.T) {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/static/index.html", nil))
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 for embedded asset, got %d", w.Code)
		}
	})

	t.Run("blocks traversal", func(t *testing.T) {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/static/../go.mod", nil))
		if w.Code == http.StatusOK {
			t.Fatalf("traversal served embedded file (status 200)")
		}
	})
}

func TestSafeJoin(t *testing.T) {
	tests := []struct {
		base  string
		param string
		ok    bool
	}{
		{"/srv/assets", "app.js", true},
		{"/srv/assets", "/app.js", true},
		{"/srv/assets", "../secret.txt", false},
		{"/srv/assets", "../../etc/passwd", false},
		{"/srv/assets", "..", false},
		{"/srv/assets", "", false},
		{"/srv/assets/", "sub/app.js", true},
		{"/srv/assets", "sub/../../secret.txt", false},
	}

	for _, tt := range tests {
		_, ok := safeJoin(tt.base, tt.param)
		if ok != tt.ok {
			t.Errorf("safeJoin(%q, %q) ok = %v, want %v", tt.base, tt.param, ok, tt.ok)
		}
	}
}

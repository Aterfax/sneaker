package server

import (
	"bytes"
	"io/ioutil"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/b1naryth1ef/sneaker"
	"github.com/go-chi/chi/v5"
)

// safeJoin joins an untrusted URL path segment onto base and verifies that the
// result stays inside base, rejecting path traversal attempts (e.g. "../foo"
// or encoded variants). Returns false if the joined path escapes base.
func safeJoin(base string, param string) (string, bool) {
	cleanBase := filepath.Clean(base)

	prefix := cleanBase + string(os.PathSeparator)
	if cleanBase == string(os.PathSeparator) {
		prefix = cleanBase
	}

	joined := filepath.Clean(filepath.Join(cleanBase, filepath.FromSlash(param)))
	if joined == cleanBase || !strings.HasPrefix(joined, prefix) {
		return "", false
	}

	return joined, true
}

func (h *httpServer) serveEmbeddedFile(path string, w http.ResponseWriter, r *http.Request) {
	if h.config.AssetsPath != nil {
		safePath, ok := safeJoin(*h.config.AssetsPath, path)
		if !ok {
			http.Error(w, "Not Found", http.StatusNotFound)
			return
		}

		contents, err := ioutil.ReadFile(safePath)
		if err != nil {
			http.Error(w, "Error reading file", http.StatusInternalServerError)
			return
		}

		fileName := filepath.Base(safePath)
		http.ServeContent(w, r, fileName, time.Now(), bytes.NewReader(contents))
	} else {
		f, err := sneaker.Static.ReadFile("dist/" + path)
		if err != nil {
			http.Error(w, "Not Found", http.StatusNotFound)
			return
		}

		fileName := filepath.Base(path)
		http.ServeContent(w, r, fileName, time.Now(), bytes.NewReader(f))
	}
}

// Serves static assets from the embedded filesystem
func (h *httpServer) serveEmbeddedStaticAssets(w http.ResponseWriter, r *http.Request) {
	param := chi.URLParam(r, "*")

	if h.config.AssetsPath != nil {
		safePath, ok := safeJoin(*h.config.AssetsPath, param)
		if !ok {
			http.Error(w, "Not Found", http.StatusNotFound)
			return
		}

		contents, err := ioutil.ReadFile(safePath)
		if err != nil {
			http.Error(w, "Error reading file", http.StatusInternalServerError)
			return
		}

		fileName := filepath.Base(param)
		http.ServeContent(w, r, fileName, time.Now(), bytes.NewReader(contents))
	} else {
		f, err := sneaker.Static.ReadFile("dist/" + param)
		if err != nil {
			http.Error(w, "Not Found", http.StatusNotFound)
			return
		}

		fileName := filepath.Base(param)

		http.ServeContent(w, r, fileName, time.Now(), bytes.NewReader(f))
	}
}

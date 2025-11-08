#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-8000}"
DOC_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting HTTP server on port ${PORT}"
echo "Serving directory: ${DOC_ROOT}"
echo
echo "Use Ctrl+C to stop. Open http://localhost:${PORT}/ in your browser."

cd "${DOC_ROOT}"
python3 -m http.server "${PORT}"


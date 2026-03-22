#!/bin/bash
set -e

cd "$(dirname "$0")"

# Ensure Redis is running
if ! redis-cli ping > /dev/null 2>&1; then
  echo "Starting Redis..."
  brew services start redis
  sleep 1
fi

# Create venv if it doesn't exist
if [ ! -d ".venv" ]; then
  echo "Creating virtual environment..."
  python3 -m venv .venv
fi

source .venv/bin/activate

echo "Installing dependencies..."
pip install -q -r requirements.txt

echo ""
echo "  News Digest"
echo "  Running at http://localhost:8000"
echo ""

uvicorn app:app --host 0.0.0.0 --port 8000 --reload

#!/bin/bash

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Determine Docker Compose command
if command_exists docker-compose; then
    DOCKER_COMPOSE="docker-compose"
elif command_exists docker && docker compose version >/dev/null 2>&1; then
    DOCKER_COMPOSE="docker compose"
else
    echo "Error: docker-compose or docker compose not found."
    exit 1
fi

echo "Using: $DOCKER_COMPOSE"

# Kill existing processes on ports 3000, 5173, and 8086 (InfluxDB)
echo "Cleaning up old processes..."
fuser -k 3000/tcp >/dev/null 2>&1
fuser -k 5173/tcp >/dev/null 2>&1
fuser -k 8086/tcp >/dev/null 2>&1

# Stop known potential conflicting containers
docker stop jmeter-custom-report-influxdb-1 2>/dev/null || true
docker rm jmeter-custom-report-influxdb-1 2>/dev/null || true

# Start InfluxDB
echo "Starting InfluxDB..."
export CURRENT_UID=$(id -u)
export GID=$(id -g)
$DOCKER_COMPOSE down 2>/dev/null || true
$DOCKER_COMPOSE up -d

# Wait for InfluxDB
echo "Waiting for InfluxDB..."
sleep 5

# Start Backend
echo "Starting Backend..."
cd backend
npm start &
BACKEND_PID=$!
cd ..

# Start Frontend
echo "Starting Frontend..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

# Handle shutdown
cleanup() {
    echo "Stopping application..."
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    $DOCKER_COMPOSE down
    exit
}

trap cleanup SIGINT

echo "Application started!"
echo "Backend running on port 3000"
echo "Frontend running on port 5173"
echo "Press Ctrl+C to stop everything."

wait
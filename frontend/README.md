# JMeter Custom Report

A comprehensive tool for analyzing and visualizing JMeter test results (`.jtl` files).

## Features
*   **Interactive Dashboard**: Visualize response times, throughput, and errors over time.
*   **Detailed Statistics**: Analyze performance by label with percentiles (P90, P95, P99).
*   **Customizable**: Toggle columns, zoom into graphs, and filter by labels.
*   **Persistent Storage**: Uses InfluxDB to store run data for historical analysis.

## Getting Started

### Prerequisites
*   Docker & Docker Compose
*   Node.js (v18+)

### Running the Application
The easiest way to start everything (Frontend, Backend, Database) is using the start script:

```bash
./start.sh
```

This will:
1.  Start InfluxDB (Docker).
2.  Start the Backend API (Port 3000).
3.  Start the Frontend (Port 5173).

## Documentation

For a deep dive into how this project works, including architecture, data flow, and how to add new features, please read the **[Developer Guide](DEVELOPER_GUIDE.md)**.

## Tech Stack
*   **Frontend**: React, TypeScript, Vite, Recharts, TailwindCSS
*   **Backend**: Node.js, Express, Multer
*   **Database**: InfluxDB

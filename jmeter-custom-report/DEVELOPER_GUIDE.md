# Developer Guide

Welcome to the JMeter Custom Report project! This guide is designed to help you understand how the application works, how the pieces fit together, and how you can extend it yourself.

## 1. System Architecture

The application is built as a full-stack web application with three main components:

1.  **Frontend (React + Vite)**:
    *   Located in the root directory (`src/`).
    *   This is what you see in the browser. It handles the UI, graphs, and tables.
    *   It communicates with the Backend API to fetch data.

2.  **Backend (Node.js + Express)**:
    *   Located in `backend/`.
    *   This is the server that runs on port 3000.
    *   It handles file uploads, processes JTL files, and talks to the database.

3.  **Database (InfluxDB)**:
    *   Runs in a Docker container.
    *   Stores all the time-series data from your JMeter tests.
    *   Allows us to query data efficiently by time ranges.

### High-Level Diagram
```mermaid
graph LR
    User[User] -->|Uploads JTL| Frontend[Frontend (React)]
    Frontend -->|POST /data| Backend[Backend (Express)]
    Backend -->|Writes Points| DB[(InfluxDB)]
    Frontend -->|GET /data| Backend
    Backend -->|Queries| DB
```

## 2. Project Structure

Here are the most important files and directories you should know:

### Frontend (`/`)
*   `src/components/Dashboard.tsx`: The main dashboard view. Contains the graphs and the "Detailed Statistics" table. **This is where you add new columns or graphs.**
*   `src/components/RunAnalysis.tsx`: The page that loads data for a specific run. It fetches data from the API and passes it to the Dashboard.
*   `src/lib/stats.ts`: Contains the math logic. It calculates averages, percentiles, and standard deviations. **If you need to calculate a new metric, look here.**
*   `src/types.ts`: Defines what the data looks like (TypeScript interfaces). **If you add a new field to the data, you must update this.**
*   `src/services/api.ts`: Handles all HTTP requests to the backend.

### Backend (`backend/`)
*   `backend/src/routes.js`: Defines the API endpoints (URLs) that the frontend calls (e.g., `/projects/:id/runs`).
*   `backend/src/influx.js`: Handles all interactions with InfluxDB. **This is where data is written to and read from the database.**

## 3. Data Flow: The Life of a JTL File

Understanding this flow is key to debugging and extending the app.

1.  **Upload**: You select a `.jtl` file in the UI.
2.  **Transfer**: The file is sent to the Backend (`POST /projects/:id/runs/:runId/data`).
3.  **Parsing**: The backend receives the JSON data (parsed by the frontend worker or sent as raw rows).
4.  **Persistence**: `backend/src/influx.js` -> `writeRunData` function takes the rows and converts them into InfluxDB "Points". **Crucial**: If a field isn't mapped here, it won't be saved!
5.  **Retrieval**: When you open a report, the Frontend calls `GET /projects/:id/runs/:runId/data`.
6.  **Querying**: `backend/src/routes.js` executes a Flux query against InfluxDB to get the data back.
7.  **Display**: The Frontend receives the data, calculates stats (`src/lib/stats.ts`), and renders the Dashboard.

## 4. Case Study: Adding a New Column (The "URL" Example)

Let's walk through how we added the "URL" column. This is a perfect template for adding any new data field.

### Step 1: The Database (Backend)
We realized the data wasn't showing up because it wasn't being saved.
*   **File**: `backend/src/influx.js`
*   **Action**: We added `.stringField('url', row.URL || row.url || '')` to the `writeRunData` function.
*   **Why**: InfluxDB only saves what you explicitly tell it to.

### Step 2: The API (Backend)
We needed to make sure the API sends this new field back to the frontend.
*   **File**: `backend/src/routes.js`
*   **Action**: In the `GET` handler, we added `url: r.url` to the mapped response.
*   **Why**: Even if it's in the DB, the API needs to include it in the JSON response.

### Step 3: The Types (Frontend)
We needed to tell TypeScript that this new field exists.
*   **File**: `src/types.ts`
*   **Action**: Added `url: string;` to the `LabelStats` interface.
*   **Why**: So TypeScript doesn't complain when we try to use it.

### Step 4: The Logic (Frontend)
We needed to make sure the stats calculation preserves this field.
*   **File**: `src/lib/stats.ts`
*   **Action**: Updated `calculateStats` to pass the `url` from the raw data to the aggregated stats.

### Step 5: The UI (Frontend)
Finally, we displayed it.
*   **File**: `src/components/Dashboard.tsx`
*   **Action**:
    1.  Added `{ key: 'url', label: 'URL', ... }` to the `columns` definition.
    2.  Added `'url'` to the toggle list so you can show/hide it.

## 5. How to Restart
If you change Backend code, you must restart the server:
1.  Stop the terminal (Ctrl+C).
2.  Run `./start.sh` again.

If you change Frontend code, Vite usually updates automatically (HMR), but a refresh helps.

---
*Created by your AI Assistant to help you own this project.*

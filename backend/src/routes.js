const express = require('express');
const router = express.Router();
const { createProjectBucket, listProjects, queryApi, client, writeRunData, deleteProjectBucket, deleteRunData } = require('./influx');
const { Point } = require('@influxdata/influxdb-client');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

// Configure Multer for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const projectId = req.params.id;
        const dir = path.join(__dirname, '../uploads', projectId);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        // Use runId as filename if possible, or original name
        const runId = req.params.runId;
        cb(null, `${runId}.jtl`);
    }
});

const upload = multer({ storage: storage });

// GET /projects - List all projects
router.get('/projects', async (req, res) => {
    try {
        const projects = await listProjects();
        res.json(projects);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /projects - Create a new project
router.post('/projects', async (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: 'Project name is required' });
    }
    // Use name as ID for now, or generate a UUID. 
    // Let's use the name as the ID for simplicity in this phase, assuming it's unique-ish or slugified.
    const projectId = name.toLowerCase().replace(/[^a-z0-9]/g, '-');

    try {
        await createProjectBucket(projectId);
        res.status(201).json({ id: projectId, name });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// GET /projects/:id/runs - List runs for a project
router.get('/projects/:id/runs', async (req, res) => {
    const projectId = req.params.id;
    const bucket = `jmeter_${projectId}`;

    // Query run_meta measurement
    // We want to get unique run_ids and their metadata
    // Flux query to get the last entry for each run_id in run_meta
    const fluxQuery = `
    from(bucket: "${bucket}")
      |> range(start: -10y)
      |> filter(fn: (r) => r["_measurement"] == "run_meta")
      |> group(columns: ["run_id", "_field"])
      |> last()
      |> map(fn: (r) => ({ r with _value: string(v: r._value) }))
      |> group(columns: ["run_id"])
      |> pivot(rowKey:["run_id"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["timestamp"], desc: true)
  `;

    try {
        const rows = await queryApi.collectRows(fluxQuery);
        // Parse numeric fields back from strings
        const parsedRows = rows.map(row => ({
            ...row,
            timestamp: Number(row.timestamp),
            duration: row.duration ? Number(row.duration) : undefined,
            users: row.users ? Number(row.users) : undefined,
        }));
        res.json(parsedRows);
    } catch (error) {
        console.error('Error querying runs:', error);
        // If bucket doesn't exist, it might throw. Return empty list or 404.
        res.status(500).json({ error: error.message });
    }
});

// POST /projects/:id/runs - Create a new run (Metadata only)
router.post('/projects/:id/runs', async (req, res) => {
    const projectId = req.params.id;
    const bucket = `jmeter_${projectId}`;
    // Generate runId if not provided
    const runId = req.body.runId || `run-${Date.now()}`;
    const metadata = req.body;

    try {
        const writeApi = client.getWriteApi(process.env.INFLUX_ORG, bucket);

        const point = new Point('run_meta')
            .tag('run_id', runId)
            .floatField('timestamp', Date.now()); // Just a dummy field to ensure point is valid if metadata is empty

        // Add metadata as fields or tags. 
        // Usually metadata like testName, environment are tags if we want to filter by them, 
        // or fields if they are just descriptive.
        // Let's put strings as tags and numbers as fields for now, or everything as fields.
        // InfluxDB tags are indexed, fields are not.

        Object.entries(metadata).forEach(([key, value]) => {
            if (key === 'runId') return; // Don't write runId as a separate field, it's already a tag
            if (typeof value === 'string') {
                point.stringField(key, value);
            } else if (typeof value === 'number') {
                point.floatField(key, value);
            } else if (typeof value === 'boolean') {
                point.booleanField(key, value);
            }
        });

        writeApi.writePoint(point);
        await writeApi.close();

        res.status(201).json({ message: 'Run metadata saved', runId });
    } catch (error) {
        console.error('Error creating run:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /projects/:id/runs/:runId/data - Fetch parsed data
router.get('/projects/:id/runs/:runId/data', async (req, res) => {
    const { id: projectId, runId } = req.params;
    const bucket = `jmeter_${projectId}`;

    // Query jtl_data measurement
    const fluxQuery = `
    from(bucket: "${bucket}")
      |> range(start: -10y)
      |> filter(fn: (r) => r["_measurement"] == "jtl_data")
      |> filter(fn: (r) => r["run_id"] == "${runId}")
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"], desc: false)
  `;

    try {
        const rows = await queryApi.collectRows(fluxQuery);
        // Transform rows to match JtlRow interface if needed
        // Influx returns fields as keys. Tags are also keys.
        // We might need to map some types back to what frontend expects (e.g. strings to numbers if Influx returned them differently, though collectRows usually handles types well)

        // Note: InfluxDB returns time as _time (ISO string). Frontend expects timeStamp (number).
        const mappedRows = rows.map(r => ({
            ...r,
            timeStamp: new Date(r._time).getTime(),
            // Ensure numeric fields are numbers
            elapsed: Number(r.elapsed),
            Latency: Number(r.latency),
            Connect: Number(r.connect),
            bytes: Number(r.bytes),
            sentBytes: Number(r.sentBytes),
            allThreads: Number(r.allThreads),
            // Tags
            label: r.label,
            hostname: r.hostname,
            threadName: r.threadName,
            success: r.success === 'true', // Influx stores boolean tags as strings usually if we forced it, or we need to check how we stored it. We stored it as string.
            responseCode: r.responseCode,
            url: r.url || ''
        }));

        res.json(mappedRows);
    } catch (error) {
        console.error('Error querying run data:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /projects/:id/runs/:runId/data - Upload parsed data batch
router.post('/projects/:id/runs/:runId/data', async (req, res) => {
    const { id: projectId, runId } = req.params;
    const rows = req.body; // Expects JSON array of rows

    if (!Array.isArray(rows)) {
        return res.status(400).json({ error: 'Body must be an array of rows' });
    }

    try {
        await writeRunData(projectId, runId, rows);

        // Calculate metadata from this batch (assuming single batch upload for now, or we update incrementally)
        // For simplicity, we'll calculate basic stats from this batch and update run_meta.
        // In a real scenario with multiple batches, we'd need to query existing meta and merge, or do this at the end of all batches.
        // Assuming the client sends all data in one go or we just take the first/last timestamps from this batch.

        if (rows.length > 0) {
            const timestamps = rows.map(r => Number(r.timeStamp));
            const startTime = Math.min(...timestamps);
            const endTime = Math.max(...timestamps);
            const duration = (endTime - startTime) / 1000; // seconds
            const maxThreads = Math.max(...rows.map(r => Number(r.allThreads) || 0));

            // Update run_meta
            const bucket = `jmeter_${projectId}`;
            const writeApi = client.getWriteApi(process.env.INFLUX_ORG, bucket);
            const point = new Point('run_meta')
                .tag('run_id', runId)
                .floatField('startTime', startTime)
                .floatField('endTime', endTime)
                .floatField('duration', duration)
                .intField('users', maxThreads);

            writeApi.writePoint(point);
            await writeApi.close();
        }

        res.status(200).json({ message: `Wrote ${rows.length} points` });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /projects/:id - Delete a project
router.delete('/projects/:id', async (req, res) => {
    const projectId = req.params.id;
    try {
        await deleteProjectBucket(projectId);
        // Also delete uploads directory
        const dir = path.join(__dirname, '../uploads', projectId);
        if (fs.existsSync(dir)) {
            fs.rmSync(dir, { recursive: true, force: true });
        }
        res.status(200).json({ message: 'Project deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /projects/:id/runs/:runId - Delete a run
router.delete('/projects/:id/runs/:runId', async (req, res) => {
    const { id: projectId, runId } = req.params;
    try {
        await deleteRunData(projectId, runId);
        // Delete file if exists
        const filePath = path.join(__dirname, '../uploads', projectId, `${runId}.jtl`);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        res.status(200).json({ message: 'Run deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /projects/:id/runs/:runId/file - Upload raw JTL file
router.post('/projects/:id/runs/:runId/file', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    res.status(200).json({ message: 'File uploaded successfully', path: req.file.path });
});

module.exports = router;

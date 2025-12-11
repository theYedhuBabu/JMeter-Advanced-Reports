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

    // Generate a unique UUID for the project ID
    const crypto = require('crypto');
    const projectId = crypto.randomUUID();

    try {
        await createProjectBucket(projectId, name);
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
    const { start, end } = req.query; // Optional query params
    const bucket = `jmeter_${projectId}`;

    // Query jtl_data measurement
    // Use provided start/end or default to last 10 years if not filtering
    const rangeStart = start ? new Date(Number(start)).toISOString() : '-10y';
    const rangeEnd = end ? new Date(Number(end)).toISOString() : 'now()';

    const fluxQuery = `
    from(bucket: "${bucket}")
      |> range(start: ${start ? rangeStart : '-10y'}, stop: ${end ? rangeEnd : 'now()'})
      |> filter(fn: (r) => r["_measurement"] == "jtl_data")
      |> filter(fn: (r) => r["run_id"] == "${runId}")
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
  `;

    console.log(`[DEBUG] Querying Run Data:
    RunID: ${runId}
    Start (Param): ${start} -> ${rangeStart}
    End (Param): ${end} -> ${rangeEnd}
    Flux Query: ${fluxQuery}`);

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

        // Sort in JS instead of Flux to prevent timeout on large datasets
        mappedRows.sort((a, b) => a.timeStamp - b.timeStamp);

        res.json(mappedRows);
    } catch (error) {
        console.error('Error querying run data:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /projects/:id/runs/:runId/range - Get actual data time range
router.get('/projects/:id/runs/:runId/range', async (req, res) => {
    const { id: projectId, runId } = req.params;
    const bucket = `jmeter_${projectId}`;

    try {
        const startQuery = `from(bucket: "${bucket}") |> range(start: -10y) |> filter(fn: (r) => r["_measurement"] == "jtl_data" and r["run_id"] == "${runId}") |> first() |> yield(name: "first")`;
        const endQuery = `from(bucket: "${bucket}") |> range(start: -10y) |> filter(fn: (r) => r["_measurement"] == "jtl_data" and r["run_id"] == "${runId}") |> last() |> yield(name: "last")`;

        const [startRows, endRows] = await Promise.all([
            queryApi.collectRows(startQuery),
            queryApi.collectRows(endQuery)
        ]);

        if (startRows.length === 0 || endRows.length === 0) {
            return res.json({ startTime: 0, endTime: 0, duration: 0 });
        }

        const startTimes = startRows.map(r => new Date(r._time).getTime());
        const endTimes = endRows.map(r => new Date(r._time).getTime());

        const trueStart = Math.min(...startTimes);
        const trueEnd = Math.max(...endTimes);
        const duration = (trueEnd - trueStart) / 1000;

        res.json({ startTime: trueStart, endTime: trueEnd, duration });
    } catch (error) {
        console.error('Error querying run range:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /projects/:id/runs/:runId/recalculate - Recalculate run metadata from actual data
router.post('/projects/:id/runs/:runId/recalculate', async (req, res) => {
    const { id: projectId, runId } = req.params;
    const bucket = `jmeter_${projectId}`;

    try {
        // Flux query to find true start and end times
        // We use first() and last() which are efficient on indexed time
        const fluxQuery = `
            data = from(bucket: "${bucket}")
                |> range(start: -10y)
                |> filter(fn: (r) => r["_measurement"] == "jtl_data")
                |> filter(fn: (r) => r["run_id"] == "${runId}")
            
            first_time = data |> first() |> group() |> min(column: "_time")
            last_time = data |> last() |> group() |> max(column: "_time") 
            
            union(tables: [first_time, last_time])
        `;

        // Note: min/max on _time works. 
        // A simpler way is to just get range.
        // Let's use a simpler query to get min/max time from the stream.

        const simpleQuery = `
          from(bucket: "${bucket}")
            |> range(start: -10y)
            |> filter(fn: (r) => r["_measurement"] == "jtl_data")
            |> filter(fn: (r) => r["run_id"] == "${runId}")
            |> groups()
            |> reduce(
                identity: {min: 9999999999999.0, max: 0.0},
                fn: (r, accumulator) => ({
                    min: if float(v: r._value) < accumulator.min then float(v: r._value) else accumulator.min,
                    // optimization: we are not scanning _time here easily with reduce on _value. 
                })
            )
        `;

        // Correct approach:
        // Get start: from... |> first() |> get time
        // Get end: from... |> last() |> get time
        // Just fetch all rows? NO.

        // Let's rely on InfluxDB 2.x `getRunTimeRange(runId)` abstraction if we had it.
        // We will do two light queries.

        const startQuery = `from(bucket: "${bucket}") |> range(start: -10y) |> filter(fn: (r) => r["_measurement"] == "jtl_data" and r["run_id"] == "${runId}") |> first() |> yield(name: "first")`;
        const endQuery = `from(bucket: "${bucket}") |> range(start: -10y) |> filter(fn: (r) => r["_measurement"] == "jtl_data" and r["run_id"] == "${runId}") |> last() |> yield(name: "last")`;

        // Actually we can combine them or just run one after another.
        const startRows = await queryApi.collectRows(startQuery);
        const endRows = await queryApi.collectRows(endQuery);

        if (startRows.length === 0 || endRows.length === 0) {
            return res.status(404).json({ error: 'No data found for run' });
        }

        // Rows contain _time
        // We need to find the absolute min and max across all series (threads/labels might be different series)
        const startTimes = startRows.map(r => new Date(r._time).getTime());
        const endTimes = endRows.map(r => new Date(r._time).getTime());

        const trueStart = Math.min(...startTimes);
        const trueEnd = Math.max(...endTimes);
        const duration = (trueEnd - trueStart) / 1000;

        console.log(`[Recalculate] ${runId}: Start=${trueStart}, End=${trueEnd}, Dur=${duration}`);

        // Write to run_meta
        const writeApi = client.getWriteApi(process.env.INFLUX_ORG, bucket);
        const point = new Point('run_meta')
            .tag('run_id', runId)
            // .timestamp(new Date(trueStart)) // Optional: keep metadata at start time? Or just letting Influx set it (now).
            // Better to NOT set timestamp so it updates the latest value for the Last() query to pick up.
            // But wait, GET /runs sorts by timestamp. If we update it now, the run "date" changes to NOW.
            // We want to preserve the Run's original timestamp (startTime).
            // So we should set the timestamp of the point to trueStart?
            // If we do that, we overwrite the old meta (if timestamp matches? No, only if tag set matches).
            // This is tricky. simpler: Set fields.
            .floatField('startTime', trueStart)
            .floatField('endTime', trueEnd)
            .floatField('duration', duration)
            .floatField('timestamp', trueStart); // Recover the timestamp field for sorting

        writeApi.writePoint(point);
        await writeApi.close();

        res.json({ message: 'Metadata recalculated', startTime: trueStart, endTime: trueEnd });

    } catch (error) {
        console.error('Error recalculating:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /projects/:id/runs/:runId/data - Upload parsed data batch
router.post('/projects/:id/runs/:runId/data', async (req, res) => {
    const { id: projectId, runId } = req.params;
    const rows = req.body;

    if (!Array.isArray(rows)) {
        return res.status(400).json({ error: 'Body must be an array of rows' });
    }

    try {
        await writeRunData(projectId, runId, rows);

        if (rows.length > 0) {
            // Use existing metadata logic? 
            // Ideally we do the Read-Modify-Write but for performance on every batch, maybe we don't.
            // But if we don't, we corrupt the data. 
            // So we MUST. Or we accept that metadata is only valid after a "finalize".
            // Compromise: Update metadata using [min(batchStart, oldStart), max(batchEnd, oldEnd)].
            // But "oldStart" requires a query.

            // Optimization: Client could send "isLastBatch" flag? 
            // Without it, we have to query. 
            // Let's assume the user will hit the "Recalculate" button if things get messed up, 
            // OR we fix it now by disabling the automatic partial overwrite of run_meta here 
            // and require a separate call to finalize? 

            // The cleanest fix for existing uploads is to NOT write run_meta on every batch if it destroys data.
            // But we need some metadata to show the run in the list.

            // Let's write `batch_meta`? No.

            // Let's just do the Recalc logic here? No, too slow.

            // TEMPORARY FIX: Only write `startTime` if it's smaller than current, etc?
            // We can't know current without query.

            // Let's just NOT write full `run_meta` here.
            // Only write if it's the FIRST batch? (How do we know?)

            // Maybe just log it.
            // We will rely on the user calling "Recalculate" or the Client doing it at the end.
            // We will implement `POST /projects/:id/runs/:runId/finalize` ?

            // For now, I will Comment out the run_meta update here to STOP CORRUPTION.
            // And assumes the client creates the run first (POST /runs creates meta).
            // But `POST /runs` sets timestamp to Now.

            // I'll leave the code commented out and tell the user to use Recalculate if needed, 
            // OR auto-trigger recalculate from frontend?

            // Actually, inserting the Recalculate Logic into the upload is safer even if slower (2 queries).
            // It's just a light metadata query.

            // Let's do the lightweight Recalculate here (Query existing meta, merge, write).
            // Querying `run_meta` with `last()` is fast.

            const bucket = `jmeter_${projectId}`;
            const metaQuery = `
                from(bucket: "${bucket}")
                  |> range(start: -10y)
                  |> filter(fn: (r) => r["_measurement"] == "run_meta")
                  |> filter(fn: (r) => r["run_id"] == "${runId}")
                  |> last()
                  |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
             `;
            const metaRows = await queryApi.collectRows(metaQuery);

            let oldStart = Infinity;
            let oldEnd = 0;
            let oldUsers = 0;

            if (metaRows.length > 0) {
                oldStart = Number(metaRows[0].startTime) || Infinity;
                oldEnd = Number(metaRows[0].endTime) || 0;
                oldUsers = Number(metaRows[0].users) || 0;
            }

            const timestamps = rows.map(r => Number(r.timeStamp));
            const batchStart = Math.min(...timestamps);
            const batchEnd = Math.max(...timestamps);
            const batchUsers = Math.max(...rows.map(r => Number(r.allThreads) || 0));

            const newStart = Math.min(oldStart, batchStart);
            const newEnd = Math.max(oldEnd, batchEnd);
            const newUsers = Math.max(oldUsers, batchUsers);
            const newDuration = (newEnd - newStart) / 1000;

            const writeApi = client.getWriteApi(process.env.INFLUX_ORG, bucket);
            const point = new Point('run_meta')
                .tag('run_id', runId)
                .floatField('startTime', newStart)
                .floatField('endTime', newEnd)
                .floatField('duration', newDuration)
                .intField('users', newUsers)
                // Maintain the original creation timestamp if possible, otherwise we might shift it.
                // If we don't set it, it's server time.
                // If we want it to be constant, we should have stored it.
                // For now, let's use newStart as the "timestamp" for sorting purposes in the UI.
                .floatField('timestamp', newStart);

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

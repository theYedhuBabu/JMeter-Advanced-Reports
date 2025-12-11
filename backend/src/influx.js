const { InfluxDB, Point } = require('@influxdata/influxdb-client');
const { InfluxDB: InfluxDBAdmin } = require('@influxdata/influxdb-client-apis');
require('dotenv').config();

const url = process.env.INFLUX_URL;
const token = process.env.INFLUX_TOKEN;
const org = process.env.INFLUX_ORG;

const client = new InfluxDB({ url, token, timeout: 600000 }); // 10 minutes timeout
const queryApi = client.getQueryApi(org);
const writeApi = client.getWriteApi(org, process.env.INFLUX_BUCKET);

// For admin operations like creating buckets, we might need a separate approach or use the same client if token has permissions.
// The standard client doesn't have createBucket methods directly exposed in the main class usually, 
// but we can use the BucketsAPI from @influxdata/influxdb-client-apis if needed.
// For now, let's assume we use the default bucket or create them via API.

const { BucketsAPI } = require('@influxdata/influxdb-client-apis');
const bucketsApi = new BucketsAPI(client);

async function createProjectBucket(projectId, projectName) {
    const bucketName = `jmeter_${projectId}`;
    try {
        // Check if bucket exists
        const buckets = await bucketsApi.getBuckets({ name: bucketName });
        if (buckets.buckets && buckets.buckets.length > 0) {
            console.log(`Bucket ${bucketName} already exists.`);
            return buckets.buckets[0];
        }

        // Create bucket
        // We need organization ID. Let's fetch it first or assume we have it.
        // For simplicity, we'll search for the org by name to get ID.
        const { OrgsAPI } = require('@influxdata/influxdb-client-apis');
        const orgsApi = new OrgsAPI(client);
        const orgs = await orgsApi.getOrgs({ name: org });

        if (!orgs.orgs || orgs.orgs.length === 0) {
            throw new Error(`Organization ${org} not found`);
        }
        const orgID = orgs.orgs[0].id;

        const bucket = await bucketsApi.postBuckets({
            body: {
                orgID,
                name: bucketName,
                description: projectName, // Store project name in description
                retentionRules: [] // Infinite retention
            }
        });
        console.log(`Created bucket ${bucketName} for project ${projectName}`);
        return bucket;
    } catch (error) {
        console.error('Error creating bucket:', error);
        throw error;
    }
}

async function listProjects() {
    // We can list buckets that start with jmeter_
    try {
        const buckets = await bucketsApi.getBuckets();
        return buckets.buckets
            .filter(b => b.name.startsWith('jmeter_'))
            .map(b => ({
                id: b.name.replace('jmeter_', ''),
                bucketId: b.id,
                name: b.description || b.name.replace('jmeter_', '') // Use description as name, fallback to ID
            }));
    } catch (error) {
        console.error('Error listing projects:', error);
        return [];
    }
}

async function writeRunData(projectId, runId, rows) {
    const bucket = `jmeter_${projectId}`;
    // Change precision to 'ns' (nanoseconds) to allow for high-throughput uniqueness
    const writeApi = client.getWriteApi(process.env.INFLUX_ORG, bucket, 'ns');

    try {
        const points = rows.map(row => {
            // JTL row format: timeStamp,elapsed,label,responseCode,responseMessage,threadName,dataType,success,failureMessage,bytes,sentBytes,grpThreads,allThreads,URL,Latency,IdleTime,Connect

            const timestampMs = Number(row.timeStamp);
            // Convert to nanoseconds (x 1,000,000)
            const timestampNs = BigInt(timestampMs) * 1000000n;
            // Add random jitter (0-999999 ns) to ensure uniqueness for points in same ms
            const jitter = BigInt(Math.floor(Math.random() * 1000000));
            const uniqueTimestamp = timestampNs + jitter;

            const point = new Point('jtl_data')
                .tag('run_id', runId)
                .tag('label', row.label || 'unknown')
                .tag('success', String(row.success))
                .tag('responseCode', String(row.responseCode))
                .tag('hostname', row.hostname || '')
                .stringField('threadName', row.threadName || '')
                .floatField('elapsed', Number(row.elapsed) || 0)
                .floatField('latency', Number(row.Latency) || 0)
                .floatField('connect', Number(row.Connect) || 0)
                .floatField('bytes', Number(row.bytes) || 0)
                .floatField('sentBytes', Number(row.sentBytes) || 0)
                .intField('allThreads', Number(row.allThreads) || 0)
                .stringField('url', row.URL || row.url || '')
                .timestamp(uniqueTimestamp); // Use BigInt nanosecond timestamp

            return point;
        });

        writeApi.writePoints(points);
        await writeApi.close();
        console.log(`Wrote ${points.length} points to ${bucket}`);
    } catch (error) {
        console.error('Error writing batch:', error);
        throw error;
    }
}

async function deleteProjectBucket(projectId) {
    const bucketName = `jmeter_${projectId}`;
    try {
        const buckets = await bucketsApi.getBuckets({ name: bucketName });
        if (buckets.buckets && buckets.buckets.length > 0) {
            await bucketsApi.deleteBucketsID({ bucketID: buckets.buckets[0].id });
            console.log(`Deleted bucket ${bucketName}`);
        }
    } catch (error) {
        console.error('Error deleting bucket:', error);
        throw error;
    }
}

async function deleteRunData(projectId, runId) {
    const bucket = `jmeter_${projectId}`;
    // Delete predicate
    // We need to delete from both measurements: jtl_data and run_meta
    // The DeleteAPI requires start and stop times. We'll use a wide range.
    const { DeleteAPI } = require('@influxdata/influxdb-client-apis');
    const deleteApi = new DeleteAPI(client);

    // We need the orgID again. 
    // Optimization: Store orgID globally or fetch once. For now, fetch again.
    const { OrgsAPI } = require('@influxdata/influxdb-client-apis');
    const orgsApi = new OrgsAPI(client);
    const orgs = await orgsApi.getOrgs({ name: org });
    if (!orgs.orgs || orgs.orgs.length === 0) throw new Error(`Organization ${org} not found`);
    const orgID = orgs.orgs[0].id;

    const buckets = await bucketsApi.getBuckets({ name: bucket });
    if (!buckets.buckets || buckets.buckets.length === 0) return; // Bucket doesn't exist, nothing to delete
    const bucketID = buckets.buckets[0].id;

    const predicate = `run_id="${runId}"`;

    try {
        await deleteApi.postDelete({
            body: {
                start: '1970-01-01T00:00:00Z',
                stop: '2100-01-01T00:00:00Z',
                predicate: predicate,
            },
            bucketID: bucketID,
            orgID: orgID
        });
        console.log(`Deleted data for run ${runId} in ${bucket}`);
    } catch (error) {
        console.error('Error deleting run data:', error);
        throw error;
    }
}

module.exports = {
    client,
    queryApi,
    writeApi,
    createProjectBucket,
    listProjects,
    writeRunData,
    deleteProjectBucket,
    deleteRunData
};

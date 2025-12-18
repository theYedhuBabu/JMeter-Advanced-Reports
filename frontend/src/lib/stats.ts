import _ from 'lodash';
import type { JtlRow, LabelStats, SummaryStats } from '../types';

export const calculatePercentile = (values: number[], percentile: number) => {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil((percentile / 100) * sorted.length) - 1;
    return sorted[index];
};

export const calculateStdDev = (values: number[]) => {
    if (values.length === 0) return 0;
    const avg = _.mean(values);
    const squareDiffs = values.map(value => Math.pow(value - avg, 2));
    const avgSquareDiff = _.mean(squareDiffs);
    return Math.sqrt(avgSquareDiff);
};

// Helper to determine if a row is a valid sample (not a Transaction Controller)
export const isValidSample = (row: JtlRow): boolean => {
    // JMeter HTML Report Logic: Filter out Transaction Controllers from Summary
    // 1. Check URL (heuristic: leaf samples usually have a URL, controllers do not)
    // 2. Check Response Message (Standard JMeter Transaction Controller message starts with "Number of samples in transaction")
    const isTransactionController = row.responseMessage && row.responseMessage.startsWith('Number of samples in transaction');
    const hasUrl = !!(row.url && row.url.trim() !== '' && row.url !== 'null');

    // If it explicitly looks like a transaction controller, exclude it.
    if (isTransactionController) return false;

    // Otherwise, enforce URL presence (unless we want to support non-HTTP samplers without URLs later)
    return hasUrl;
};

export const calculateStats = (data: JtlRow[], isDistributed: boolean = false): { summary: SummaryStats; labels: LabelStats[] } => {
    const validSamples = data.filter(isValidSample);

    // Fallback: If filtering removes everything (e.g. non-HTTP test), use all data to avoid 0 stats
    const summaryData = validSamples.length > 0 ? validSamples : data;

    const totalRequests = summaryData.length;
    const errors = summaryData.filter(row => !row.success).length;
    const errorRate = totalRequests > 0 ? (errors / totalRequests) * 100 : 0;
    const responseTimes = summaryData.map(row => row.elapsed);
    const avgResponseTime = responseTimes.length > 0 ? _.mean(responseTimes) : 0;

    // Calculate all percentiles
    const p10 = calculatePercentile(responseTimes, 10);
    const p25 = calculatePercentile(responseTimes, 25);
    const p50 = calculatePercentile(responseTimes, 50);
    const p75 = calculatePercentile(responseTimes, 75);
    const p90 = calculatePercentile(responseTimes, 90);
    const p95 = calculatePercentile(responseTimes, 95);
    const p99 = calculatePercentile(responseTimes, 99);

    const stdDev = calculateStdDev(responseTimes);
    const min = _.min(responseTimes) || 0;
    const max = _.max(responseTimes) || 0;

    // Throughput (requests per second)
    // Find time range from ALL data (to capture full test duration)
    const minTime = _.minBy(data, 'timeStamp')?.timeStamp || 0;
    const maxTime = _.maxBy(data, 'timeStamp')?.timeStamp || 0;
    const durationSeconds = (maxTime - minTime) / 1000;
    const throughput = durationSeconds > 0 ? totalRequests / durationSeconds : 0;

    // Calculate Max Users (Distributed Support) - Use ALL data
    let maxUsers = 0;

    if (isDistributed) {
        // Attempt to group by hostname first
        let injectorGroups = _.groupBy(data, row => row.hostname);

        // If no valid hostname (all "undefined"), try to regex threadName
        if (Object.keys(injectorGroups).length === 1 && Object.keys(injectorGroups)[0] === 'undefined') {
            injectorGroups = _.groupBy(data, row => {
                const match = row.threadName?.match(/^(.+?)-/);
                return match ? match[1] : 'unknown';
            });
        }

        maxUsers = Object.values(injectorGroups).reduce((sum, rows) => {
            const nodeMax = _.maxBy(rows, 'allThreads')?.allThreads || 0;
            return sum + nodeMax;
        }, 0);
    } else {
        // Single mode: Simple max of allThreads
        maxUsers = _.maxBy(data, 'allThreads')?.allThreads || 0;
    }

    const startTime = minTime;
    const endTime = maxTime;
    const duration = durationSeconds;

    const summary: SummaryStats = {
        totalRequests,
        errorRate,
        avgResponseTime,
        p10,
        p25,
        p50,
        p75,
        p90,
        p95,
        p99,
        throughput,
        stdDev,
        errors: _.countBy(summaryData.filter(row => !row.success), 'responseCode'),
        startTime,
        endTime,
        duration,
        maxUsers,
        min,
        max,
        totalSentBytes: _.sumBy(summaryData, 'sentBytes') || 0,
        totalReceivedBytes: _.sumBy(summaryData, 'bytes') || 0,
        sentKBps: (_.sumBy(summaryData, 'sentBytes') / 1024) / (durationSeconds || 1),
        receivedKBps: (_.sumBy(summaryData, 'bytes') / 1024) / (durationSeconds || 1)
    };

    const groupedByLabel = _.groupBy(data, 'label'); // Use all data for labels so Transaction Controllers appear in table
    const labels: LabelStats[] = Object.entries(groupedByLabel).map(([label, rows]) => {
        const times = rows.map(r => r.elapsed);
        const labelErrors = rows.filter(r => !r.success).length;
        const labelDuration = durationSeconds > 0 ? durationSeconds : 1; // Avoid division by zero, use global duration for consistency

        return {
            label,
            url: rows[0].URL || rows[0].url || '',
            count: rows.length,
            avg: _.mean(times),
            min: _.min(times) || 0,
            max: _.max(times) || 0,
            p10: calculatePercentile(times, 10),
            p25: calculatePercentile(times, 25),
            p50: calculatePercentile(times, 50),
            p75: calculatePercentile(times, 75),
            p90: calculatePercentile(times, 90),
            p95: calculatePercentile(times, 95),
            p99: calculatePercentile(times, 99),
            errorRate: (labelErrors / rows.length) * 100,
            errorCount: labelErrors,
            errors: _.countBy(rows.filter(r => !r.success), 'responseCode'), // Count errors by response code
            stdDev: calculateStdDev(times),
            tps: rows.length / labelDuration,
            sentKBps: (_.sumBy(rows, 'sentBytes') / 1024) / labelDuration,
            receivedKBps: (_.sumBy(rows, 'bytes') / 1024) / labelDuration,
            sum: _.sum(times),
            sumOfSquares: _.sum(times.map(t => t * t)),
            isValid: isValidSample(rows[0]) // Check if this label represents a valid sample (not a TC)
        };
    });

    return { summary, labels };
};

export const getInjectorKey = (row: JtlRow): string => {
    if (row.hostname) return row.hostname;

    const name = row.threadName || '';
    const match = name.match(/^(.*?)-[a-zA-Z]/);
    if (match) return match[1];

    return name.split('-')[0];
};

export const aggregateByTime = (data: JtlRow[], granularity: number, isDistributed: boolean = false, timezone: string = 'Local') => {
    // Filter data first to exclude transaction controllers
    const validData = data.filter(isValidSample);

    if (!validData.length) return [];

    const minTime = _.minBy(data, 'timeStamp')?.timeStamp || 0; // Use original data for time range
    const maxTime = _.maxBy(data, 'timeStamp')?.timeStamp || 0;
    const duration = maxTime - minTime;

    // Dynamic granularity adjustment to limit points to ~1000
    const targetPoints = 1000;
    let effectiveGranularity = granularity;
    if (duration / granularity > targetPoints) {
        effectiveGranularity = Math.ceil(duration / targetPoints);
        // Round to nearest nice number (e.g. 100, 500, 1000, 5000...)
        // Simple heuristic: round to nearest 100ms
        effectiveGranularity = Math.ceil(effectiveGranularity / 100) * 100;
    }

    const grouped = _.groupBy(validData, (row) => {
        return Math.floor((row.timeStamp - minTime) / effectiveGranularity) * effectiveGranularity;
    });

    return Object.entries(grouped).map(([timeOffset, rows]) => {
        const time = parseInt(timeOffset);
        const date = new Date(minTime + time);

        let formattedTime;
        if (timezone === 'Local') {
            formattedTime = date.toLocaleTimeString();
        } else if (timezone === 'UTC') {
            formattedTime = date.toLocaleTimeString('en-US', { timeZone: 'UTC' });
        } else {
            try {
                formattedTime = date.toLocaleTimeString('en-US', { timeZone: timezone });
            } catch (e) {
                console.warn(`Invalid timezone: ${timezone}, falling back to Local`);
                formattedTime = date.toLocaleTimeString();
            }
        }

        // Calculate Active Threads
        let avgThreads = 0;
        if (isDistributed) {
            // In distributed mode, group by injector
            const byInjector = _.groupBy(rows, getInjectorKey);

            // DEBUG: Log injector keys occasionally
            if (Math.random() < 0.001) {
                console.log('Distributed Mode Injectors:', Object.keys(byInjector));
            }

            avgThreads = _.sumBy(Object.values(byInjector), injectorRows => _.meanBy(injectorRows, 'allThreads') || 0);
        } else {
            // In local mode, just take the average of all rows (assuming allThreads is global)
            avgThreads = _.meanBy(rows, 'allThreads') || 0;
        }

        // Basic stats
        const point: any = {
            time,
            formattedTime,
            count: rows.length,
            throughput: rows.length / (effectiveGranularity / 1000),
            avgThreads,
            avgBytes: _.sumBy(rows, 'bytes') / (effectiveGranularity / 1000), // Bytes/sec
            avgSentBytes: _.sumBy(rows, 'sentBytes') / (effectiveGranularity / 1000), // Sent Bytes/sec
            errors: rows.filter(r => !r.success).length,
            errorRate: (rows.filter(r => !r.success).length / rows.length) * 100,
            totalAvg: _.meanBy(rows, 'elapsed') || 0, // Total Average Response Time
        };

        // Per label stats
        const byLabel = _.groupBy(rows, 'label');
        Object.entries(byLabel).forEach(([label, labelRows]) => {
            const times = labelRows.map(r => r.elapsed);
            point[label] = _.mean(times);
            point[`${label}_stdDev`] = calculateStdDev(times);
            point[`${label}_count`] = labelRows.length;
            point[`${label}_errors`] = labelRows.filter(r => !r.success).length;
            point[`${label}_latency`] = _.meanBy(labelRows, 'Latency');
            point[`${label}_connect`] = _.meanBy(labelRows, 'Connect');
        });

        return point;
    }).sort((a, b) => a.time - b.time);
};
export const calculateResponseTimeDetails = (data: JtlRow[], selectedLabels: string[] = []) => {
    // 1. Percentiles Curve
    const percentilesData = [];
    const labelsToUse = selectedLabels.length > 0
        ? selectedLabels
        : _.uniq(data.map(r => r.label));

    for (let p = 0; p <= 100; p += 5) {
        const point: any = { percentile: p };
        labelsToUse.forEach(label => {
            const labelRows = data.filter(r => r.label === label);
            const times = labelRows.map(r => r.elapsed);
            point[label] = calculatePercentile(times, p);
        });
        percentilesData.push(point);
    }

    // 2. Distribution (Histogram)
    const allTimes = data.map(r => r.elapsed);
    const min = _.min(allTimes) || 0;
    const max = _.max(allTimes) || 0;
    const bucketSize = (max - min) / 20 || 1; // Avoid division by zero

    const distributionData = Array.from({ length: 20 }, (_, i) => {
        const start = min + i * bucketSize;
        const end = start + bucketSize;
        return {
            range: `${Math.round(start)}-${Math.round(end)}`,
            start,
            end,
            count: 0
        };
    });

    data.forEach(row => {
        const bucketIndex = Math.min(
            Math.floor((row.elapsed - min) / bucketSize),
            19
        );
        if (bucketIndex >= 0) {
            distributionData[bucketIndex].count++;
        }
    });

    // 3. Comparison (Avg vs P90)
    const comparisonData = labelsToUse.map(label => {
        const rows = data.filter(r => r.label === label);
        const times = rows.map(r => r.elapsed);
        return {
            label,
            avg: _.mean(times),
            p90: calculatePercentile(times, 90)
        };
    });

    return { percentilesData, distributionData, comparisonData };
};

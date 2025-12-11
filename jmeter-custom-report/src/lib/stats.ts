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

export const calculateStats = (data: JtlRow[]): { summary: SummaryStats; labels: LabelStats[] } => {
    const totalRequests = data.length;
    const errors = data.filter(row => !row.success).length;
    const errorRate = (errors / totalRequests) * 100;
    const responseTimes = data.map(row => row.elapsed);
    const avgResponseTime = _.mean(responseTimes);
    const p90 = calculatePercentile(responseTimes, 90);
    const p95 = calculatePercentile(responseTimes, 95);
    const p99 = calculatePercentile(responseTimes, 99);
    const stdDev = calculateStdDev(responseTimes);

    // Throughput (requests per second)
    // Find time range
    const minTime = _.minBy(data, 'timeStamp')?.timeStamp || 0;
    const maxTime = _.maxBy(data, 'timeStamp')?.timeStamp || 0;
    const durationSeconds = (maxTime - minTime) / 1000;
    const throughput = durationSeconds > 0 ? totalRequests / durationSeconds : 0;

    const summary: SummaryStats = {
        totalRequests,
        errorRate,
        avgResponseTime,
        p90,
        p95,
        p99,
        throughput,
        stdDev,
        errors: _.countBy(data.filter(row => !row.success), 'responseCode')
    };

    const groupedByLabel = _.groupBy(data, 'label');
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
            p90: calculatePercentile(times, 90),
            p95: calculatePercentile(times, 95),
            p99: calculatePercentile(times, 99),
            errorRate: (labelErrors / rows.length) * 100,
            errorCount: labelErrors,
            errors: _.countBy(rows.filter(r => !r.success), 'responseCode'), // Count errors by response code
            stdDev: calculateStdDev(times),
            tps: rows.length / labelDuration,
            sentKBps: (_.sumBy(rows, 'sentBytes') / 1024) / labelDuration,
            receivedKBps: (_.sumBy(rows, 'bytes') / 1024) / labelDuration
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
    if (!data.length) return [];

    const minTime = _.minBy(data, 'timeStamp')?.timeStamp || 0;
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

    const grouped = _.groupBy(data, (row) => {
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

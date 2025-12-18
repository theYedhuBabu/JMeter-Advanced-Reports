import Papa from 'papaparse';
import type { JtlRow } from './types';
import { calculateStats, aggregateByTime, getInjectorKey } from './lib/stats';

// State for RunAnalysis
let currentData: JtlRow[] = [];

// State for CompareRuns
let baselineData: JtlRow[] = [];
let challengerData: JtlRow[] = [];

self.onmessage = (e: MessageEvent) => {
    const { type, payload } = e.data;

    switch (type) {
        case 'PARSE_FILE_STREAM': {
            const { file } = payload;
            let currentChunk: JtlRow[] = [];
            let rowCount = 0;

            // Store parser reference to resume later
            const streamingConfig = {
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                step: (results: any, parser: any) => {
                    const row = results.data;

                    // Basic validation
                    if (row.timeStamp && row.label) {
                        currentChunk.push(row);
                        rowCount++;
                    }

                    // Distributed mode detection on first few rows
                    if (rowCount < 100 && currentChunk.length > 0) {
                        // We could emit this early, or just wait. 
                        // For simplicity, let's just let the frontend parse it implicitly or assume false for now.
                        // Actually, we pass isDistributed in PARSE_COMPLETE in the non-streaming version.
                        // Here, we can perhaps send it with the first chunk.
                    }

                    if (currentChunk.length >= 2000) {
                        parser.pause();
                        self.postMessage({
                            type: 'PARSE_CHUNK',
                            payload: {
                                data: currentChunk,
                                progress: 0 // Frontend calculates progress based on file size if possible, or we just send chunks
                            }
                        });
                        currentChunk = [];
                    }
                },
                complete: () => {
                    // Send remaining
                    if (currentChunk.length > 0) {
                        self.postMessage({ type: 'PARSE_CHUNK', payload: { data: currentChunk } });
                    }
                    self.postMessage({ type: 'PARSE_COMPLETE', payload: { totalRows: rowCount } });
                },
                error: (error: any) => {
                    self.postMessage({ type: 'ERROR', payload: error });
                }
            };

            // We need to keep track of this parser to resume it
            // Store it in a global or closure scope reachable by NEXT_CHUNK
            // @ts-ignore
            self.activeStreamingParser = null; // Reset

            Papa.parse(file, {
                ...streamingConfig,
                step: (results: any, parser: any) => {
                    // Capture parser instance securely
                    // @ts-ignore
                    if (!self.activeStreamingParser) self.activeStreamingParser = parser;
                    streamingConfig.step(results, parser);
                }
            });
            break;
        }

        case 'NEXT_CHUNK': {
            // @ts-ignore
            if (self.activeStreamingParser) {
                // @ts-ignore
                self.activeStreamingParser.resume();
            }
            break;
        }

        case 'PARSE_FILE': {
            // ... existing non-streaming implementation ...
            const { file } = payload;
            Papa.parse(file, {
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                complete: (results) => {
                    const validData = (results.data as JtlRow[]).filter(row => row.timeStamp && row.label);
                    // ... existing detection logic ...
                    // Auto-detect distributed mode
                    const sample = validData.slice(0, 100);
                    const hasHostname = sample.some(row => !!row.hostname);
                    const hasIPPrefix = sample.some(row => row.threadName && /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(row.threadName));
                    const hasHyphenPrefix = sample.some(row => row.threadName && /^(.*?)-[a-zA-Z]/.test(row.threadName));
                    const isDistributed = hasHostname || hasIPPrefix || hasHyphenPrefix;

                    self.postMessage({ type: 'PARSE_COMPLETE', payload: { data: validData, isDistributed } });
                },
                error: (error) => {
                    self.postMessage({ type: 'ERROR', payload: error });
                }
            });
            break;
        }

        case 'INITIALIZE_DATA': {
            currentData = payload.data;
            // self.postMessage({ type: 'DATA_INITIALIZED' });
            break;
        }

        case 'APPEND_DATA': {
            const newData = payload.data;
            if (newData && newData.length > 0) {
                currentData = currentData.concat(newData);
            }
            break;
        }

        case 'CALCULATE_STATS': {
            if (!currentData || currentData.length === 0) {
                self.postMessage({ type: 'STATS_RESULT', payload: { summary: null, labels: [] } });
                return;
            }
            const { isDistributed: statsIsDistributed } = payload || {};
            const stats = calculateStats(currentData, statsIsDistributed);
            self.postMessage({ type: 'STATS_RESULT', payload: stats });
            break;
        }

        case 'AGGREGATE_TIME': {
            if (!currentData || currentData.length === 0) {
                self.postMessage({ type: 'AGGREGATE_RESULT', payload: [] });
                return;
            }
            const { granularity, isDistributed, timezone } = payload;
            const aggregated = aggregateByTime(currentData, granularity, isDistributed, timezone);
            self.postMessage({ type: 'AGGREGATE_RESULT', payload: aggregated });
            break;
        }


        // --- CompareRuns Handlers ---

        case 'INITIALIZE_COMPARE_DATA': {
            // If payload has data (legacy), use it. Otherwise just reset.
            if (payload.baseline) baselineData = payload.baseline;
            else baselineData = [];

            if (payload.challenger) challengerData = payload.challenger;
            else challengerData = [];
            break;
        }

        case 'APPEND_COMPARE_DATA': {
            const { type: target, data } = payload; // target: 'baseline' | 'challenger'
            if (target === 'baseline') {
                baselineData = baselineData.concat(data);
            } else if (target === 'challenger') {
                challengerData = challengerData.concat(data);
            }
            break;
        }

        case 'COMPARE_DATA_COMPLETE': {
            // Trigger a recalc of everything now that we have full data
            // We can reuse the existing logic by sending a self-message or just calling internal functions if we refactored.
            // But for now, the Frontend usually triggers CALCULATE_... after loading.
            // Let's just acknowledge or do nothing. The Frontend will call CALCULATE_COMPARE_STATS next.
            self.postMessage({ type: 'COMPARE_DATA_LOADED' });
            break;
        }

        case 'CALCULATE_COMPARE_STATS': {
            // Filter by label if needed
            const label = payload.selectedLabel;
            const dist = payload.isDistributed;

            const filterData = (d: JtlRow[]) => (label === 'all' ? d : d.filter(r => r.label === label));

            const bData = baselineData ? filterData(baselineData) : [];
            const cData = challengerData ? filterData(challengerData) : [];

            if (bData.length === 0 && cData.length === 0) {
                self.postMessage({ type: 'COMPARE_STATS_RESULT', payload: null });
                return;
            }

            self.postMessage({
                type: 'COMPARE_STATS_RESULT',
                payload: {
                    baseline: bData.length ? calculateStats(bData, dist) : null,
                    challenger: cData.length ? calculateStats(cData, dist) : null
                }
            });
            break;
        }

        case 'AGGREGATE_COMPARE_GRAPH': {
            const { granularity: gran, isDistributed: isDist, selectedLabel: selLabel } = payload;

            const filterDataGraph = (d: JtlRow[]) => (selLabel === 'all' ? d : d.filter(r => r.label === selLabel));

            const bGraphData = baselineData ? filterDataGraph(baselineData) : [];
            const cGraphData = challengerData ? filterDataGraph(challengerData) : [];

            // Bucketize Helper (Inline implementation for worker)
            const bucketize = (data: JtlRow[], prefix: string) => {
                if (data.length === 0) return [];
                // Sort by timestamp just in case
                // data.sort((a, b) => a.timeStamp - b.timeStamp); // Already sorted usually
                const start = data[0].timeStamp;

                // Group by time bucket
                // We use a Map for better performance than Lodash groupBy on large arrays
                const buckets = new Map<number, JtlRow[]>();

                data.forEach(d => {
                    const bucketTime = Math.floor((d.timeStamp - start) / gran) * gran;
                    if (!buckets.has(bucketTime)) buckets.set(bucketTime, []);
                    buckets.get(bucketTime)!.push(d);
                });

                const results: Record<string, number>[] = [];
                buckets.forEach((rows, timeOffset) => {
                    const bucketDuration = gran / 1000;

                    let avgThreads = 0;
                    if (isDist) {
                        // Distributed logic
                        const byInjector = new Map<string, JtlRow[]>();
                        rows.forEach(r => {
                            const key = getInjectorKey(r);
                            if (!byInjector.has(key)) byInjector.set(key, []);
                            byInjector.get(key)!.push(r);
                        });

                        let sumMax = 0;
                        byInjector.forEach(injRows => {
                            // average of allThreads for this injector in this second
                            const sumThreads = injRows.reduce((acc, r) => acc + r.allThreads, 0);
                            sumMax += (sumThreads / injRows.length);
                        });
                        avgThreads = sumMax;
                    } else {
                        const sumThreads = rows.reduce((acc, r) => acc + r.allThreads, 0);
                        avgThreads = sumThreads / rows.length;
                    }

                    const sumElapsed = rows.reduce((acc, r) => acc + r.elapsed, 0);
                    const errorCount = rows.filter(r => !r.success).length;

                    results.push({
                        time: parseInt(timeOffset.toString()) / 1000,
                        [`${prefix}_avg`]: sumElapsed / rows.length,
                        [`${prefix}_tps`]: rows.length / bucketDuration,
                        [`${prefix}_err`]: errorCount,
                        [`${prefix}_size`]: 0, // Not used strictly
                        [`${prefix}_threads`]: avgThreads
                    });
                });
                return results;
            };

            const baseBuckets = bucketize(bGraphData, 'base');
            const challBuckets = bucketize(cGraphData, 'chall');

            // Merge
            const allTimes = new Set([...baseBuckets.map(b => b.time), ...challBuckets.map(b => b.time)]);
            const sortedTimes = Array.from(allTimes).sort((a, b) => a - b);

            const merged = sortedTimes.map(t => {
                const base = baseBuckets.find(b => b.time === t) || {};
                const chall = challBuckets.find(b => b.time === t) || {};
                return { time: t, ...base, ...chall };
            });

            self.postMessage({ type: 'COMPARE_GRAPH_RESULT', payload: merged });
            break;
        }

        case 'CALCULATE_RT_DETAILS': {
            if (!currentData || currentData.length === 0) {
                self.postMessage({ type: 'RT_DETAILS_RESULT', payload: { percentilesData: [], distributionData: [], comparisonData: [] } });
                return;
            }
            const { selectedLabels } = payload;
            import('./lib/stats').then(({ calculateResponseTimeDetails }) => {
                const rtDetails = calculateResponseTimeDetails(currentData, selectedLabels);
                self.postMessage({ type: 'RT_DETAILS_RESULT', payload: rtDetails });
            });
            break;
        }

        default:
            console.warn('Unknown message type:', type);
    }
};

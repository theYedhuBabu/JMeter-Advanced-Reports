import Papa from 'papaparse';
import type { JtlRow } from './types';

self.onmessage = (e: MessageEvent) => {
    const { file } = e.data;

    Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
            const validData = (results.data as JtlRow[]).filter(row => row.timeStamp && row.label);

            // Auto-detect distributed mode
            // Check first 100 rows for hostname or IP-like prefixes in threadName
            const sample = validData.slice(0, 100);
            const hasHostname = sample.some(row => !!row.hostname);
            const hasIPPrefix = sample.some(row => row.threadName && /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(row.threadName));
            const hasHyphenPrefix = sample.some(row => row.threadName && /^(.*?)-[a-zA-Z]/.test(row.threadName));

            const isDistributed = hasHostname || hasIPPrefix || hasHyphenPrefix;

            self.postMessage({ type: 'complete', data: validData, isDistributed });
        },
        error: (error) => {
            self.postMessage({ type: 'error', error });
        }
    });
};

export interface JtlRow {
    timeStamp: number;
    elapsed: number;
    label: string;
    url: string;
    responseCode: string;
    responseMessage: string;
    threadName: string;
    dataType: string;
    success: boolean; // papaparse might parse as string "true"/"false" initially
    failureMessage: string;
    bytes: number;
    sentBytes: number;
    grpThreads: number;
    allThreads: number;
    URL: string;
    Latency: number;
    IdleTime: number;
    Connect: number;
    hostname?: string;
}

export interface AggregatedDataPoint {
    time: number; // timestamp bucket
    [label: string]: number | string; // dynamic keys for labels
}

export interface SummaryStats {
    totalRequests: number;
    errorRate: number;
    avgResponseTime: number;
    p10?: number;
    p25?: number;
    p50?: number;
    p75?: number;
    p90: number;
    p95: number;
    p99: number;
    throughput: number;
    stdDev: number;
    errors: Record<string, number>;
    startTime: number;
    endTime: number;
    duration: number;
    maxUsers: number;
    min?: number;
    max?: number;
    totalSentBytes: number;
    totalReceivedBytes: number;
    sentKBps: number;
    receivedKBps: number;
}

export interface LabelStats {
    label: string;
    url: string;
    count: number;
    avg: number;
    min: number;
    max: number;
    p10?: number;
    p25?: number;
    p50?: number;
    p75?: number;
    p90: number;
    p95: number;
    p99: number;
    errorRate: number;
    errorCount: number;
    errors: Record<string, number>; // Map of "Response Code" -> Count
    stdDev: number;
    tps: number;
    sentKBps: number;
    receivedKBps: number;
    sum: number;
    sumOfSquares: number;
    isValid: boolean;
}

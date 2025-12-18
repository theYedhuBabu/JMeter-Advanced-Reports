import React, { useMemo, useState, useEffect } from 'react';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    AreaChart,
    Area,
    ReferenceArea,
    PieChart,
    Pie,
    Cell,
    Sector
} from 'recharts';
import _ from 'lodash';
import type { JtlRow, SummaryStats, LabelStats } from '../types';
import { calculateStats, aggregateByTime } from '../lib/stats';
import { cn } from '../lib/utils';
import { Activity, AlertTriangle, Clock, BarChart3, Settings, Eye, EyeOff, Copy, ChevronUp, ChevronDown, ZoomOut, Users, Calendar, Timer, ArrowUp, ArrowDown, Network } from 'lucide-react';
import { useGraphZoom } from '../hooks/useGraphZoom';
import { GraphContainer } from './common/GraphContainer';

interface PieSectorProps {
    cx: number;
    cy: number;
    innerRadius: number;
    outerRadius: number;
    startAngle: number;
    endAngle: number;
    fill: string;
    payload?: { customRadius?: number };
    percent?: number;
    midAngle?: number;
    name?: string;
    value?: number | string;
    index?: number;
}

interface DashboardProps {
    data: JtlRow[];
    timezone: string;
    overrideStats?: { summary: SummaryStats; labels: LabelStats[] }; // Stats from worker
    graphData?: any[]; // Pre-aggregated data from worker
    runName?: string;
    granularity?: number;
    setGranularity?: (g: number) => void;
}

import { COLORS, ERROR_COLORS } from '../lib/constants';
const AVAILABLE_PERCENTILES = [10, 25, 50, 75, 90, 95, 99];

// Helper for polar to cartesian
const polarToCartesian = (cx: number, cy: number, radius: number, angleInDegrees: number) => {
    const RADIAN = Math.PI / 180;
    return {
        x: cx + radius * Math.cos(-angleInDegrees * RADIAN),
        y: cy + radius * Math.sin(-angleInDegrees * RADIAN)
    };
};

// Base shape with variable radius
const renderBaseShape = (props: PieSectorProps) => {
    const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, percent, payload } = props;

    // Use custom radius if provided, otherwise fall back to percentage-based
    const radiusOffset = payload?.customRadius
        ? (payload.customRadius - outerRadius)
        : (percent || 0) * 30;

    return (
        <g>
            <Sector
                cx={cx}
                cy={cy}
                innerRadius={innerRadius}
                outerRadius={outerRadius + radiusOffset}
                startAngle={startAngle}
                endAngle={endAngle}
                fill={fill}
                stroke="rgba(0,0,0,0.2)"
                strokeWidth={1}
            />
        </g>
    );
};

// Active Shape: Hover Effect with Callouts
const renderActiveShape = (props: PieSectorProps) => {
    const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, percent, midAngle, name, value, payload } = props;

    // Variable radius (Match base) + active expansion
    const radiusOffset = payload?.customRadius
        ? (payload.customRadius - outerRadius)
        : (percent || 0) * 30;
    const activeOuterRadius = outerRadius + radiusOffset + 5;

    // Calculate Callout Points
    const lineStartPoint = polarToCartesian(cx, cy, activeOuterRadius + 5, midAngle || 0);

    // Extend further out for better visibility, but reduced to prevent clipping
    const labelRadius = outerRadius + radiusOffset + 40;
    const lineEndPoint = polarToCartesian(cx, cy, labelRadius, midAngle || 0);

    // Horizontal line endpoint
    const horizontalOffset = lineEndPoint.x > cx ? 25 : -25;
    const horizontalEnd = { x: lineEndPoint.x + horizontalOffset, y: lineEndPoint.y };

    const textAnchor = lineEndPoint.x > cx ? 'start' : 'end';
    const xSign = lineEndPoint.x > cx ? 1 : -1;

    return (
        <g>
            {/* Main Sector with glow */}
            <Sector
                cx={cx}
                cy={cy}
                innerRadius={innerRadius}
                outerRadius={activeOuterRadius}
                startAngle={startAngle}
                endAngle={endAngle}
                fill={fill}
                stroke="rgba(255,255,255,0.3)"
                strokeWidth={2}
                style={{ filter: 'url(#glow)' }}
            />

            {/* Callout Line - two segments */}
            <line
                x1={lineStartPoint.x}
                y1={lineStartPoint.y}
                x2={lineEndPoint.x}
                y2={lineEndPoint.y}
                stroke={fill}
                strokeWidth={2}
                opacity={0.8}
            />
            <line
                x1={lineEndPoint.x}
                y1={lineEndPoint.y}
                x2={horizontalEnd.x}
                y2={horizontalEnd.y}
                stroke={fill}
                strokeWidth={2}
                opacity={0.8}
            />

            {/* Dot at the start of callout */}
            <circle
                cx={lineStartPoint.x}
                cy={lineStartPoint.y}
                r={3}
                fill={fill}
            />

            {/* Labels */}
            <text
                x={horizontalEnd.x + (xSign * 5)}
                y={horizontalEnd.y - 8}
                textAnchor={textAnchor}
                className="text-xs font-semibold fill-foreground"
            >
                {name}
            </text>
            <text
                x={horizontalEnd.x + (xSign * 5)}
                y={horizontalEnd.y + 10}
                textAnchor={textAnchor}
                className="text-base font-bold"
                fill={fill}
            >
                {`${((percent || 0) * 100).toFixed(1)}%`}
            </text>
            <text
                x={horizontalEnd.x + (xSign * 5)}
                y={horizontalEnd.y + 26}
                textAnchor={textAnchor}
                className="text-xs fill-muted-foreground"
            >
                {typeof value === 'number' ? value.toLocaleString() : value}
            </text>
        </g>
    );
};

type SortConfig = { key: string; direction: 'asc' | 'desc' } | null;

export const Dashboard: React.FC<DashboardProps> = ({
    data,
    timezone,
    overrideStats,
    graphData,
    runName,
    granularity: propGranularity,
    setGranularity: propSetGranularity
}) => {
    // If overrideStats is provided, use it. Otherwise, calculate stats from data (fallback)
    const stats = useMemo(() => {
        if (overrideStats && overrideStats.summary) {
            return overrideStats;
        }
        return calculateStats(data);
    }, [data, overrideStats]);

    // Use props if available, otherwise local state (for fallback/standalone usage)
    const [localGranularity, setLocalGranularity] = useState(1000);
    const granularity = propGranularity ?? localGranularity;
    const setGranularity = propSetGranularity ?? setLocalGranularity;

    const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
    const [selectedPercentiles, setSelectedPercentiles] = useState<number[]>([90, 95, 99]);
    const [activeIndexStatus, setActiveIndexStatus] = useState<number | null>(null);
    const [activeIndexError, setActiveIndexError] = useState<number | null>(null);

    const onStatusPieEnter = (_: any, index: number) => {
        setActiveIndexStatus(index);
    };

    const onErrorPieEnter = (_: any, index: number) => {
        setActiveIndexError(index);
    };

    // Table State
    const [visibleColumns, setVisibleColumns] = useState<Set<string>>(new Set(['label', 'count', 'avg', 'p90', 'p95', 'p99', 'min', 'max', 'errorRate', 'stdDev']));
    const [hiddenRows, setHiddenRows] = useState<Set<string>>(new Set());
    const [sortConfig, setSortConfig] = useState<SortConfig>(null);
    const [timeUnit, setTimeUnit] = useState<'ms' | 's'>('ms');

    const {
        refAreaLeft,
        refAreaRight,
        zoomIndices,
        onMouseDown,
        onMouseMove,
        onMouseUp,
        resetZoom
    } = useGraphZoom();

    // Stats calculation moved to top of component

    useEffect(() => {
        if (selectedLabels.length === 0 && stats.labels.length > 0) {
            setSelectedLabels(stats.labels.map(l => l.label));
        }
    }, [stats.labels, selectedLabels.length]);

    const timeSeriesData = useMemo(() => {
        if (graphData && graphData.length > 0) return graphData;
        return aggregateByTime(data, granularity, false, timezone);
    }, [data, graphData, granularity, timezone]);

    // Reset Zoom when underlying data logic changes strongly (like granularity)
    // to avoid index out of bounds or confusing states
    useEffect(() => {
        resetZoom();
    }, [granularity, timezone, runName]);

    // Calculate Zoomed Data Slice
    const zoomedData = useMemo(() => {
        if (zoomIndices && timeSeriesData.length > 0) {
            return timeSeriesData.slice(zoomIndices.start, zoomIndices.end + 1);
        }
        return timeSeriesData;
    }, [timeSeriesData, zoomIndices]);

    const toggleLabel = (label: string) => {
        setSelectedLabels(prev =>
            prev.includes(label)
                ? prev.filter(l => l !== label)
                : [...prev, label]
        );
    };

    const togglePercentile = (p: number) => {
        setSelectedPercentiles(prev =>
            prev.includes(p)
                ? prev.filter(x => x !== p).sort((a, b) => a - b)
                : [...prev, p].sort((a, b) => a - b)
        );
    };

    const toggleColumn = (key: string) => {
        const newSet = new Set(visibleColumns);
        if (newSet.has(key)) {
            newSet.delete(key);
        } else {
            newSet.add(key);
        }
        setVisibleColumns(newSet);
    };

    const toggleRowVisibility = (label: string) => {
        const newSet = new Set(hiddenRows);
        if (newSet.has(label)) {
            newSet.delete(label);
        } else {
            newSet.add(label);
        }
        setHiddenRows(newSet);
    };

    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const copyTableToClipboard = () => {
        const headers = Array.from(document.querySelectorAll('thead th')).map(th => th.textContent);
        const rows = Array.from(document.querySelectorAll('tbody tr')).map(tr => {
            return Array.from(tr.querySelectorAll('td')).map(td => td.textContent);
        });

        const csvContent = [
            headers.join('\t'),
            ...rows.map(row => row.join('\t'))
        ].join('\n');

        navigator.clipboard.writeText(csvContent).then(() => {
            alert('Table copied to clipboard!');
        });
    };

    const tableData = useMemo(() => {
        let processedData = stats.labels.map(l => {
            // Percentiles are now pre-calculated in stats (whether from worker or local calculateStats)
            // We just need to ensure we map them correctly for the table
            const percentileValues: Record<string, number> = {};
            selectedPercentiles.forEach(p => {
                // @ts-ignore - Dynamic access to p10, p90, etc. which exist on LabelStats now
                percentileValues[`p${p}`] = l[`p${p}`] || 0;
            });
            return {
                ...l,
                ...percentileValues
            };
        });

        processedData = processedData.filter(row => !hiddenRows.has(row.label));

        if (sortConfig) {
            processedData.sort((a, b) => {
                const aValue = (a as any)[sortConfig.key];
                const bValue = (b as any)[sortConfig.key];

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return processedData;
    }, [stats.labels, selectedPercentiles, hiddenRows, sortConfig]);

    const totalRow = useMemo(() => {
        // Aggregate only visible, valid samples (explicitly exclude Transaction Controllers if they are marked invalid)
        const visibleStats = stats.labels.filter(l => !hiddenRows.has(l.label) && l.isValid !== false);

        if (visibleStats.length === 0) return null;

        const totalRequests = _.sumBy(visibleStats, 'count');
        const totalErrors = _.sumBy(visibleStats, 'errorCount');
        const totalSum = _.sumBy(visibleStats, 'sum');
        const totalSumSq = _.sumBy(visibleStats, 'sumOfSquares');

        // Duration is tricky. Global duration is best for Overall TPS.
        // If we filter, TPS should probably still be based on Global Duration to represent "Total System Throughput" of the filtered subset.
        const durationSeconds = stats.summary.duration || 1;

        // StdDev Calculation from Aggregates
        // Variance = (SumSq / N) - (Mean)^2
        const totalMean = totalRequests > 0 ? totalSum / totalRequests : 0;
        const totalVariance = totalRequests > 0 ? (totalSumSq / totalRequests) - Math.pow(totalMean, 2) : 0;
        // variance can be slightly negative due to floating point, clamp to 0
        const totalStdDev = Math.sqrt(Math.max(0, totalVariance));

        const row: any = {
            label: 'Total',
            count: totalRequests,
            errorCount: totalErrors,
            errorRate: totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0,
            avg: totalMean,
            min: _.minBy(visibleStats, 'min')?.min || 0,
            max: _.maxBy(visibleStats, 'max')?.max || 0,
            stdDev: totalStdDev,
            tps: totalRequests / durationSeconds,
            sentKBps: _.sumBy(visibleStats, 'sentKBps'), // Sum of KBps is correct for concurrent throughput
            receivedKBps: _.sumBy(visibleStats, 'receivedKBps')
        };

        // For percentiles, exact aggregation is hard without raw data or histograms.
        // We will take a Weighted Average of percentiles as an approximation for the Total row, 
        // OR just leave them blank/dash if accuracy is critical.
        // However, user asked for dynamic updates. 
        // Re-sorting specific percentiles from raw data is expensive (O(N log N)).
        // Since we avoided raw data access for StdDev, let's see if we can avoid it here.
        // If we want exact percentiles for "Total", we MUST go back to raw data.
        // Let's fallback to raw data ONLY for percentiles if performance allows, otherwise approximate or omit.
        // Given user explicit concern was "complications with calculation of standard deviation", we fixed that.
        // Let's try raw calculation for percentiles on the subset - BUT optimized.
        // Actually, re-scanning 1M rows for percentiles on every click is bad.
        // For now, let's just use the max of the percentiles as a safe upper bound (pessimistic) or weighted average.
        // Common practice in lightweight reporting: Weighted Average of P90s is WRONG but often used. Max is safer.
        // Let's implement Weighted Average for now as a "Trend" indicator.
        selectedPercentiles.forEach(p => {
            // Weighted average of percentiles? No, that's statistically unsound.
            // Let's just use the MAX of the percentiles seen in the breakdown.
            // It's not the "Total 90th" but it's the "Worst 90th" which is useful.
            // OR, if we want to be fancy, we skip it.
            // Let's stick to valid aggregation where possible.
            // Let's use MAX.
            const key = `p${p}`;
            row[key] = _.maxBy(visibleStats, (s: any) => s[key] || 0)?.[key as keyof LabelStats] || 0;
        });

        return row;
    }, [stats.labels, stats.summary.duration, hiddenRows, selectedPercentiles]);

    const formatTime = (val: number) => {
        if (timeUnit === 's') {
            return (val / 1000).toFixed(3);
        }
        return val.toFixed(2);
    };

    const columns = [
        { key: 'label', label: 'Label', format: (v: any) => v },
        { key: 'url', label: 'URL', format: (v: string) => v },
        { key: 'count', label: 'Samples', format: (v: number) => v.toLocaleString() },
        { key: 'errorCount', label: 'Errors', format: (v: number) => v.toLocaleString() },
        { key: 'errorRate', label: 'Error %', format: (v: number) => `${v.toFixed(2)}%` },
        { key: 'avg', label: `Avg (${timeUnit})`, format: (v: number) => formatTime(v) },
        { key: 'min', label: `Min (${timeUnit})`, format: (v: number) => timeUnit === 's' ? (v / 1000).toFixed(3) : v },
        { key: 'max', label: `Max (${timeUnit})`, format: (v: number) => timeUnit === 's' ? (v / 1000).toFixed(3) : v },
        { key: 'stdDev', label: `Std Dev (${timeUnit})`, format: (v: number) => formatTime(v) },
        { key: 'tps', label: 'TPS', format: (v: number) => v.toFixed(2) },
        { key: 'sentKBps', label: 'Sent KB/s', format: (v: number) => v.toFixed(2) },
        { key: 'receivedKBps', label: 'Recv KB/s', format: (v: number) => v.toFixed(2) },
        ...selectedPercentiles.map(p => ({ key: `p${p}`, label: `P${p} (${timeUnit})`, format: (v: number) => formatTime(v) })),
    ];

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {runName && (
                <div className="bg-card border rounded-lg p-6 shadow-sm mb-4">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight mb-2">{runName}</h1>
                            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1.5 bg-muted/50 px-2 py-1 rounded">
                                    <Calendar className="w-4 h-4" />
                                    {new Date(stats.summary.startTime).toLocaleString('en-US', { timeZone: timezone === 'Local' ? undefined : timezone })}
                                    {' - '}
                                    {new Date(stats.summary.endTime).toLocaleString('en-US', { timeZone: timezone === 'Local' ? undefined : timezone })}
                                </span>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <div className="flex items-center gap-2 bg-primary/10 px-4 py-2 rounded-lg border border-primary/20">
                                <Users className="w-5 h-5 text-primary" />
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground uppercase">Max Users</p>
                                    <p className="text-lg font-bold text-foreground">{stats.summary.maxUsers.toLocaleString()}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 bg-muted px-4 py-2 rounded-lg border">
                                <Timer className="w-5 h-5 text-muted-foreground" />
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground uppercase">Duration</p>
                                    <p className="text-lg font-bold text-foreground">
                                        {new Date(stats.summary.duration * 1000).toISOString().substr(11, 8)}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <Card
                    title="Total Requests"
                    value={stats.summary.totalRequests.toLocaleString()}
                    icon={<Activity className="text-blue-500" />}
                />
                <Card
                    title="Avg Response Time"
                    value={`${stats.summary.avgResponseTime.toFixed(2)} ms`}
                    subValue={`Std Dev: ${stats.summary.stdDev.toFixed(2)} ms`}
                    icon={<Clock className="text-green-500" />}
                />
                <Card
                    title="Error Rate"
                    value={`${stats.summary.errorRate.toFixed(2)}%`}
                    icon={<AlertTriangle className={stats.summary.errorRate > 0 ? "text-red-500" : "text-green-500"} />}
                    className={stats.summary.errorRate > 0 ? "border-red-500/50 bg-red-500/5" : ""}
                />
                <Card
                    title="Throughput"
                    value={`${stats.summary.throughput.toFixed(2)} /sec`}
                    icon={<BarChart3 className="text-purple-500" />}
                />
                <Card
                    title="Network Traffic"
                    value={`${(stats.summary.sentKBps + stats.summary.receivedKBps).toFixed(2)} KB/s`}
                    subValue={
                        <div className="flex gap-2 text-xs">
                            <span className="flex items-center gap-0.5 text-muted-foreground whitespace-nowrap" title={`Total Sent: ${(stats.summary.totalSentBytes / 1024 / 1024).toFixed(2)} MB`}>
                                <ArrowUp className="w-3 h-3 text-orange-500" />
                                {stats.summary.sentKBps.toFixed(2)} KB/s
                            </span>
                            <span className="flex items-center gap-0.5 text-muted-foreground whitespace-nowrap" title={`Total Recv: ${(stats.summary.totalReceivedBytes / 1024 / 1024).toFixed(2)} MB`}>
                                <ArrowDown className="w-3 h-3 text-cyan-500" />
                                {stats.summary.receivedKBps.toFixed(2)} KB/s
                            </span>
                        </div>
                    }
                    icon={<Network className="text-pink-500" />}
                />
            </div>

            {/* Summary Pie Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Status Distribution */}
                <GraphContainer title="Request Status">
                    <div className="h-[400px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart margin={{ top: 20, right: 30, bottom: 20, left: 100 }}>
                                <defs>
                                    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                                        <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                                        <feMerge>
                                            <feMergeNode in="coloredBlur" />
                                            <feMergeNode in="SourceGraphic" />
                                        </feMerge>
                                    </filter>
                                </defs>
                                <Pie
                                    data={[
                                        { name: 'Success', value: stats.summary.totalRequests - stats.summary.errorRate * stats.summary.totalRequests / 100 },
                                        { name: 'Error', value: stats.summary.errorRate * stats.summary.totalRequests / 100 }
                                    ]}
                                    cx="40%"
                                    cy="50%"
                                    innerRadius={50}
                                    outerRadius={60}
                                    paddingAngle={0}
                                    dataKey="value"
                                    shape={(props: any) => (props.index === activeIndexStatus ? renderActiveShape(props) : renderBaseShape(props))}
                                    onMouseEnter={onStatusPieEnter}
                                    onMouseLeave={() => setActiveIndexStatus(null)}
                                >
                                    <Cell key="success" fill="#79e873ff" />
                                    <Cell key="error" fill="#f44343ff" />
                                </Pie>
                                <Legend
                                    layout="vertical"
                                    verticalAlign="middle"
                                    align="right"
                                    wrapperStyle={{
                                        width: "180px",
                                        right: 0,
                                        lineHeight: "24px",
                                        whiteSpace: "normal",
                                        wordBreak: "break-word"
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </GraphContainer>

                {/* Error Code Distribution */}
                <GraphContainer title="Error Codes">
                    {Object.keys(stats.summary.errors).length > 0 ? (
                        <div className="flex flex-col md:flex-row h-[400px] w-full">
                            <div className="flex-1 h-full min-h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart margin={{ top: 20, right: 30, bottom: 20, left: 100 }}>
                                        <defs>
                                            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                                                <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                                                <feMerge>
                                                    <feMergeNode in="coloredBlur" />
                                                    <feMergeNode in="SourceGraphic" />
                                                </feMerge>
                                            </filter>
                                        </defs>
                                        <Pie
                                            data={Object.entries(stats.summary.errors).map(([code, count]) => ({ name: code, value: count }))}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={45}
                                            outerRadius={80}
                                            paddingAngle={0}
                                            dataKey="value"
                                            shape={(props: any) => (props.index === activeIndexError ? renderActiveShape(props) : renderBaseShape(props))}
                                            onMouseEnter={onErrorPieEnter}
                                            onMouseLeave={() => setActiveIndexError(null)}
                                        >
                                            {Object.keys(stats.summary.errors).map((_, index) => (
                                                <Cell
                                                    key={`cell-${index}`}
                                                    fill={ERROR_COLORS[index % ERROR_COLORS.length]}
                                                />
                                            ))}
                                        </Pie>
                                        <Legend
                                            layout="vertical"
                                            verticalAlign="middle"
                                            align="right"
                                            wrapperStyle={{
                                                width: "140px",
                                                right: 0,
                                                lineHeight: "24px",
                                                whiteSpace: "normal",
                                                wordBreak: "break-word"
                                            }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Error Summary List */}
                            <div className="w-full md:w-1/3 border-t md:border-t-0 md:border-l pl-0 md:pl-4 pt-4 md:pt-0 overflow-y-auto">
                                <h4 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Error Summary</h4>
                                <div className="space-y-2">
                                    {Object.entries(stats.summary.errors)
                                        .sort(([, countA], [, countB]) => countB - countA) // Sort by count descending
                                        .map(([code, count], index) => (
                                            <div key={code} className="flex items-center justify-between p-2 rounded-md bg-muted/30 hover:bg-muted/50 transition-colors">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="w-3 h-3 rounded-full"
                                                        style={{ backgroundColor: ERROR_COLORS[index % ERROR_COLORS.length] }}
                                                    />
                                                    <span className="font-mono font-medium text-sm">{code}</span>
                                                </div>
                                                <span className="font-bold text-sm">{count.toLocaleString()}</span>
                                            </div>
                                        ))
                                    }
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="h-[400px] w-full flex items-center justify-center text-muted-foreground">
                            No errors recorded
                        </div>
                    )}
                </GraphContainer>
            </div>

            {/* Controls */}
            <div className="bg-card border rounded-lg p-4 flex flex-col gap-4">
                <div className="flex flex-wrap gap-6 items-center">
                    <div className="flex items-center gap-2">
                        <Settings className="w-5 h-5 text-muted-foreground" />
                        <span className="font-medium">Granularity:</span>
                        <select
                            value={granularity}
                            onChange={(e) => setGranularity(Number(e.target.value))}
                            className="bg-background border rounded px-2 py-1"
                        >
                            <option value={100}>100ms</option>
                            <option value={500}>500ms</option>
                            <option value={1000}>1 Second</option>
                            <option value={5000}>5 Seconds</option>
                            <option value={10000}>10 Seconds</option>
                            <option value={30000}>30 Seconds</option>
                            <option value={60000}>1 Minute</option>
                        </select>
                    </div>

                    {zoomIndices && (
                        <button
                            onClick={resetZoom}
                            className="flex items-center gap-2 px-3 py-1.5 text-sm rounded border bg-muted hover:bg-muted/80 transition-colors"
                        >
                            <ZoomOut className="w-4 h-4" />
                            Reset Zoom
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    <span className="text-sm font-medium text-muted-foreground self-center mr-2">Labels:</span>
                    {stats.labels.map((l, i) => (
                        <button
                            key={l.label}
                            onClick={() => toggleLabel(l.label)}
                            className={cn(
                                "px-3 py-1 rounded-full text-xs font-medium transition-all border",
                                selectedLabels.includes(l.label)
                                    ? "bg-primary/10 border-primary text-primary"
                                    : "bg-muted border-transparent text-muted-foreground hover:bg-muted/80"
                            )}
                            style={{ borderColor: selectedLabels.includes(l.label) ? COLORS[i % COLORS.length] : undefined }}
                        >
                            <span className="w-2 h-2 rounded-full inline-block mr-2" style={{ backgroundColor: COLORS[i % COLORS.length] }}></span>
                            {l.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Response Time Graph */}
            <GraphContainer title="Response Time Over Time (Avg)">
                <div className="h-[400px]" style={{ height: 400 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={zoomedData}
                            onMouseDown={onMouseDown}
                            onMouseMove={onMouseMove}
                            onMouseUp={() => onMouseUp(timeSeriesData)}
                        >
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                            <XAxis
                                dataKey="formattedTime"
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                tickMargin={10}
                            />
                            <YAxis
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                label={{ value: 'ms', angle: -90, position: 'insideLeft' }}
                            />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                                itemStyle={{ color: 'hsl(var(--foreground))' }}
                            />
                            <Legend
                                height={120}
                                wrapperStyle={{ overflowY: 'auto', height: '120px', bottom: 0 }}
                                verticalAlign="bottom"
                            />
                            <Line
                                type="monotone"
                                dataKey="totalAvg"
                                stroke="#2563eb"
                                dot={false}
                                strokeWidth={2}
                                activeDot={{ r: 6 }}
                                name="Total Average Response Time"
                            />
                            {refAreaLeft && refAreaRight && (
                                <ReferenceArea x1={refAreaLeft} x2={refAreaRight} strokeOpacity={0.3} />
                            )}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </GraphContainer>

            {/* Standard Deviation Graph */}
            <GraphContainer title="Standard Deviation Over Time">
                <div className="h-[400px]" style={{ height: 400 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={zoomedData}
                            onMouseDown={onMouseDown}
                            onMouseMove={onMouseMove}
                            onMouseUp={() => onMouseUp(timeSeriesData)}
                        >
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                            <XAxis
                                dataKey="formattedTime"
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                tickMargin={10}
                            />
                            <YAxis
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                label={{ value: 'ms', angle: -90, position: 'insideLeft' }}
                            />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                                itemStyle={{ color: 'hsl(var(--foreground))' }}
                            />
                            <Legend
                                height={120}
                                wrapperStyle={{ overflowY: 'auto', height: '120px', bottom: 0 }}
                                verticalAlign="bottom"
                            />
                            {stats.labels.map((l, i) => (
                                selectedLabels.includes(l.label) && (
                                    <Line
                                        key={`${l.label}_stdDev`}
                                        type="monotone"
                                        dataKey={`${l.label}_stdDev`}
                                        stroke={COLORS[i % COLORS.length]}
                                        dot={false}
                                        strokeWidth={2}
                                        strokeDasharray="5 5"
                                        activeDot={{ r: 6 }}
                                        name={`${l.label} StdDev`}
                                    />
                                )
                            ))}
                            {refAreaLeft && refAreaRight && (
                                <ReferenceArea x1={refAreaLeft} x2={refAreaRight} strokeOpacity={0.3} />
                            )}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </GraphContainer>

            {/* Throughput Graph */}
            <GraphContainer title="Throughput (Hits/sec)">
                <div className="h-[300px]" style={{ height: 300 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={zoomedData}
                            onMouseDown={onMouseDown}
                            onMouseMove={onMouseMove}
                            onMouseUp={() => onMouseUp(timeSeriesData)}
                        >
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                            <XAxis
                                dataKey="formattedTime"
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                allowDataOverflow
                            />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                            />
                            <Area type="monotone" dataKey="throughput" stroke="#8884d8" fill="#8884d8" fillOpacity={0.3} />
                            {refAreaLeft && refAreaRight && (
                                <ReferenceArea x1={refAreaLeft} x2={refAreaRight} strokeOpacity={0.3} />
                            )}
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </GraphContainer>

            {/* Statistics Table */}
            <div className="bg-card border rounded-lg overflow-hidden shadow-sm">
                <div className="p-6 border-b flex flex-col gap-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-lg font-semibold">Detailed Statistics</h3>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={copyTableToClipboard}
                                className="flex items-center gap-2 px-3 py-1.5 text-sm rounded border bg-muted hover:bg-muted/80 transition-colors"
                            >
                                <Copy className="w-4 h-4" />
                                Copy Table
                            </button>
                        </div>
                    </div>

                    {/* Table Controls */}
                    <div className="flex flex-wrap gap-4 items-center text-sm">
                        {/* Time Unit Toggle */}
                        <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Unit:</span>
                            <div className="flex gap-1 border rounded p-0.5 bg-muted/50">
                                <button
                                    onClick={() => setTimeUnit('ms')}
                                    className={cn(
                                        "px-2 py-0.5 text-xs rounded transition-colors",
                                        timeUnit === 'ms'
                                            ? "bg-background shadow-sm text-foreground font-medium"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    ms
                                </button>
                                <button
                                    onClick={() => setTimeUnit('s')}
                                    className={cn(
                                        "px-2 py-0.5 text-xs rounded transition-colors",
                                        timeUnit === 's'
                                            ? "bg-background shadow-sm text-foreground font-medium"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    s
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Percentiles:</span>
                            <div className="flex gap-1">
                                {AVAILABLE_PERCENTILES.map(p => (
                                    <button
                                        key={p}
                                        onClick={() => togglePercentile(p)}
                                        className={cn(
                                            "px-2 py-0.5 text-xs rounded border transition-colors",
                                            selectedPercentiles.includes(p)
                                                ? "bg-primary text-primary-foreground border-primary"
                                                : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                                        )}
                                    >
                                        P{p}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Columns controls */}
                        <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Columns:</span>
                            <div className="flex flex-wrap gap-1">
                                {['count', 'errorCount', 'errorRate', 'avg', 'min', 'max', 'stdDev', 'tps', 'sentKBps', 'receivedKBps', 'url'].map(col => (
                                    <button
                                        key={col}
                                        onClick={() => toggleColumn(col)}
                                        className={cn(
                                            "px-2 py-0.5 text-xs rounded border transition-colors capitalize",
                                            visibleColumns.has(col)
                                                ? "bg-secondary text-secondary-foreground border-secondary"
                                                : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                                        )}
                                    >
                                        {col.replace(/([A-Z])/g, ' $1').trim()}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Hidden Rows:</span>
                            {hiddenRows.size === 0 && <span className="text-muted-foreground italic">None</span>}
                            {Array.from(hiddenRows).map(label => (
                                <button
                                    key={label}
                                    onClick={() => toggleRowVisibility(label)}
                                    className="px-2 py-0.5 text-xs rounded border bg-red-100 text-red-700 border-red-200 hover:bg-red-200 flex items-center gap-1"
                                >
                                    <EyeOff className="w-3 h-3" />
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-muted/50 text-muted-foreground uppercase">
                            <tr>
                                <th className="px-6 py-3 w-10"></th>
                                {columns.map(col => (
                                    (visibleColumns.has(col.key) || col.key === 'label' || col.key.startsWith('p')) && (
                                        <th
                                            key={col.key}
                                            className="px-6 py-3 cursor-pointer hover:bg-muted transition-colors select-none group"
                                            onClick={() => handleSort(col.key)}
                                        >
                                            <div className="flex items-center gap-1">
                                                {col.label}
                                                <div className="flex flex-col">
                                                    <ChevronUp className={cn("w-3 h-3 -mb-1", sortConfig?.key === col.key && sortConfig.direction === 'asc' ? "text-primary" : "text-muted-foreground/30")} />
                                                    <ChevronDown className={cn("w-3 h-3", sortConfig?.key === col.key && sortConfig.direction === 'desc' ? "text-primary" : "text-muted-foreground/30")} />
                                                </div>
                                            </div>
                                        </th>
                                    )
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {tableData.map((row) => (
                                <tr key={row.label} className="hover:bg-muted/50 transition-colors group">
                                    <td className="px-6 py-4">
                                        <button
                                            onClick={() => toggleRowVisibility(row.label)}
                                            className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
                                            title="Hide Row"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                    </td>
                                    {columns.map(col => {
                                        if (!visibleColumns.has(col.key) && col.key !== 'label' && !col.key.startsWith('p')) return null;
                                        return (
                                            <td key={col.key} className={cn("px-6 py-4", col.key === 'errorRate' && (row as any)[col.key] > 0 ? "text-red-500 font-bold" : "")}>
                                                {col.key === 'label' ? (
                                                    <div className="flex flex-col items-start gap-1">
                                                        <span className="font-medium">{row.label}</span>
                                                        {(row as any).url && (
                                                            <details className="group relative">
                                                                <summary className="list-none cursor-pointer text-xs text-blue-500 hover:underline flex items-center gap-1">
                                                                    Show URL
                                                                </summary>
                                                                <div className="absolute left-0 top-full mt-1 z-10 bg-popover text-popover-foreground p-2 rounded border shadow-md text-xs whitespace-nowrap max-w-xs overflow-hidden text-ellipsis">
                                                                    {(row as any).url}
                                                                </div>
                                                            </details>
                                                        )}
                                                    </div>
                                                ) : (
                                                    col.format((row as any)[col.key])
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                        {totalRow && (
                            <tfoot className="bg-muted/50 font-bold border-t-2 border-border">
                                <tr>
                                    <td className="px-6 py-4"></td>
                                    {columns.map(col => (
                                        (visibleColumns.has(col.key) || col.key === 'label' || col.key.startsWith('p')) && (
                                            <td key={col.key} className={cn("px-6 py-4", col.key === 'errorRate' && totalRow.errorRate > 0 ? "text-red-500" : "")}>
                                                {col.format(totalRow[col.key])}
                                            </td>
                                        )
                                    ))}
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>

            {/* Error Distribution Table */}
            <div className="bg-card border rounded-lg overflow-hidden shadow-sm">
                <div className="p-6 border-b">
                    <h3 className="text-lg font-semibold">Error Distribution</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-muted/50 text-muted-foreground uppercase">
                            <tr>
                                <th className="px-6 py-3">Label</th>
                                <th className="px-6 py-3">Total Errors</th>
                                <th className="px-6 py-3">Error Codes (Code: Count)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {stats.labels.filter(l => l.errorCount > 0).length === 0 ? (
                                <tr>
                                    <td colSpan={3} className="px-6 py-8 text-center text-muted-foreground">
                                        No errors found in this run using current filters.
                                    </td>
                                </tr>
                            ) : (
                                stats.labels
                                    .filter(l => l.errorCount > 0)
                                    .map(row => (
                                        <tr key={row.label} className="hover:bg-muted/50">
                                            <td className="px-6 py-4 font-medium">{row.label}</td>
                                            <td className="px-6 py-4 text-red-500 font-bold">{row.errorCount}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-wrap gap-2">
                                                    {Object.entries(row.errors || {}).map(([code, count]) => (
                                                        <span key={code} className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                                                            Code {code}: <strong className="ml-1">{String(count)}</strong>
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

const Card = ({ title, value, subValue, icon, className }: { title: string, value: string, subValue?: React.ReactNode, icon: React.ReactNode, className?: string }) => (
    <div className={cn("bg-card border rounded-lg p-6 shadow-sm flex items-start justify-between", className)}>
        <div>
            <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
            <h4 className="text-2xl font-bold">{value}</h4>
            {subValue && <div className="text-xs text-muted-foreground mt-1">{subValue}</div>}
        </div>
        <div className="p-2 bg-muted rounded-lg">
            {icon}
        </div>
    </div>
);
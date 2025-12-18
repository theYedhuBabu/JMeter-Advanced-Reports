import React from 'react';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer
} from 'recharts';
import { ExpandableGraph } from '../common/ExpandableGraph';

interface OverTimeProps {
    data: any[]; // Aggregated time series points
    granularity: number;
    setGranularity: (g: number) => void;
    selectedLabels: string[];
    colors: string[];
    // isDistributed?: boolean; // No longer needed
    timezone: string;
    setTimezone: (tz: string) => void;
}

export const OverTime: React.FC<OverTimeProps> = ({
    data: timeSeriesData, // Aliased to existing variable name
    granularity,
    setGranularity,
    selectedLabels,
    colors,
    timezone,
    setTimezone
}) => {
    // const timeSeriesData = useMemo(() => { ... }, [...]); // Removed internal aggregation
    // Data is now passed as aggregated points

    if (!timeSeriesData || timeSeriesData.length === 0) {
        return <div className="p-8 text-center text-muted-foreground">No data available for the selected period.</div>;
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Response Times Over Time */}
            <ExpandableGraph
                title="Response Times Over Time"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip
                            contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                            wrapperStyle={{ zIndex: 1000 }}
                            formatter={(value: number, name: string) => [(value / 1000).toFixed(2) + 's', name]}
                        />
                        <Legend
                            height={100}
                            wrapperStyle={{ overflowY: 'auto', height: '100px' }}
                            verticalAlign="bottom"
                        />
                        {selectedLabels.map((label, i) => (
                            <Line
                                key={label}
                                type="monotone"
                                dataKey={label}
                                stroke={colors[i % colors.length]}
                                dot={false}
                                name={label}
                                connectNulls
                                strokeWidth={2}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Active Threads Over Time */}
            <ExpandableGraph
                title="Active Threads Over Time"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend
                            height={60}
                            wrapperStyle={{ overflowY: 'auto', height: '60px' }}
                            verticalAlign="bottom"
                        />
                        <Line type="monotone" dataKey="avgThreads" stroke="#8884d8" dot={false} name="Active Threads" strokeWidth={2} />
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Bytes Throughput Over Time */}
            <ExpandableGraph
                title="Bytes Throughput Over Time"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Bytes/sec', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend
                            height={60}
                            wrapperStyle={{ overflowY: 'auto', height: '60px' }}
                            verticalAlign="bottom"
                        />
                        <Line type="monotone" dataKey="avgBytes" stroke="#10b981" dot={false} name="Bytes Received/sec" strokeWidth={2} />
                        <Line type="monotone" dataKey="avgSentBytes" stroke="#3b82f6" dot={false} name="Bytes Sent/sec" strokeWidth={2} />
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Latencies Over Time */}
            <ExpandableGraph
                title="Latencies Over Time"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend
                            height={100}
                            wrapperStyle={{ overflowY: 'auto', height: '100px' }}
                            verticalAlign="bottom"
                        />
                        {selectedLabels.map((label, i) => (
                            <Line
                                key={label}
                                type="monotone"
                                dataKey={`${label}_latency`}
                                stroke={colors[i % colors.length]}
                                dot={false}
                                name={`${label} Latency`}
                                connectNulls
                                strokeWidth={2}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Connect Time Over Time */}
            <ExpandableGraph
                title="Connect Time Over Time"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend
                            height={100}
                            wrapperStyle={{ overflowY: 'auto', height: '100px' }}
                            verticalAlign="bottom"
                        />
                        {selectedLabels.map((label, i) => (
                            <Line
                                key={label}
                                type="monotone"
                                dataKey={`${label}_connect`}
                                stroke={colors[i % colors.length]}
                                dot={false}
                                name={`${label} Connect Time`}
                                connectNulls
                                strokeWidth={2}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>
        </div>
    );
};

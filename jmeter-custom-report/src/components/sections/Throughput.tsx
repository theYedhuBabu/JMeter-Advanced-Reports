import React, { useMemo } from 'react';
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
    Area
} from 'recharts';
import type { JtlRow } from '../../types';
import { aggregateByTime } from '../../lib/stats';
import { ExpandableGraph } from '../common/ExpandableGraph';

interface ThroughputProps {
    data: JtlRow[];
    granularity: number;
    setGranularity: (g: number) => void;
    timezone: string;
    setTimezone: (tz: string) => void;
}

export const Throughput: React.FC<ThroughputProps> = ({
    data,
    granularity,
    setGranularity,
    timezone,
    setTimezone
}) => {
    const timeSeriesData = useMemo(() => aggregateByTime(data, granularity, false, timezone), [data, granularity, timezone]);

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Hits Per Second */}
            <ExpandableGraph
                title="Hits Per Second"
                timezone={timezone}
                onTimezoneChange={setTimezone}
                granularity={granularity}
                onGranularityChange={setGranularity}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={timeSeriesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Hits/sec', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                        <Legend verticalAlign="bottom" height={36} />
                        <Area type="monotone" dataKey="throughput" stroke="#8884d8" fill="#8884d8" fillOpacity={0.3} name="Hits/sec" />
                    </AreaChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Transactions Per Second (Success vs Failure) */}
            <ExpandableGraph
                title="Transactions Per Second"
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
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                        <Legend verticalAlign="bottom" height={36} />
                        <Line type="monotone" dataKey="throughput" stroke="#10b981" dot={false} name="Total TPS" strokeWidth={2} />
                        <Line type="monotone" dataKey="errorRate" stroke="#ef4444" dot={false} name="Error Rate (%)" strokeWidth={2} />
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>
        </div>
    );
};

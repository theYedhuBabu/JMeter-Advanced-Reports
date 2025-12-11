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

interface ErrorsProps {
    data: any[]; // Aggregated data
    granularity: number;
    setGranularity: (g: number) => void;
    selectedLabels: string[];
    colors: string[];
    timezone: string;
    setTimezone: (tz: string) => void;
}

export const Errors: React.FC<ErrorsProps> = ({
    data: timeSeriesData,
    granularity,
    setGranularity,
    selectedLabels,
    colors,
    timezone,
    setTimezone
}) => {
    // Aggregation removed

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Errors Over Time */}
            <ExpandableGraph
                title="Errors Over Time"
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
                        <Legend verticalAlign="bottom" height={60} wrapperStyle={{ overflowY: 'auto', height: '60px' }} />
                        {selectedLabels.map((label, i) => (
                            <Line
                                key={label}
                                type="step"
                                dataKey={`${label}_errors`}
                                stroke={colors[i % colors.length]}
                                dot={false}
                                name={`${label} Errors`}
                                strokeWidth={2}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Error Rate Over Time (%) */}
            <ExpandableGraph
                title="Error Rate Over Time (%)"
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
                        <Tooltip
                            contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                            wrapperStyle={{ zIndex: 1000 }}
                            formatter={(value: number) => Number(value).toFixed(2)}
                        />
                        <Legend verticalAlign="bottom" height={60} wrapperStyle={{ overflowY: 'auto', height: '60px' }} />
                        <Line type="monotone" dataKey="errorRate" stroke="#ef4444" dot={false} name="Total Error Rate %" strokeWidth={2} />
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>
        </div>
    );
};

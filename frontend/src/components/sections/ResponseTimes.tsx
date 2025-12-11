import React from 'react';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    BarChart,
    Bar
} from 'recharts';
import { ExpandableGraph } from '../common/ExpandableGraph';

interface ResponseTimesProps {
    percentilesData: any[];
    distributionData: any[];
    comparisonData: any[];
    selectedLabels: string[];
    colors: string[];
}

export const ResponseTimes: React.FC<ResponseTimesProps> = ({
    percentilesData,
    distributionData,
    comparisonData,
    selectedLabels,
    colors
}) => {
    // Props are now pre-calculated by the worker
    if (!percentilesData || percentilesData.length === 0) {
        return <div className="p-8 text-center text-muted-foreground">No data available.</div>;
    }


    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Response Time Percentiles */}
            <ExpandableGraph title="Response Time Percentiles">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={percentilesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="percentile" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Percentile', position: 'insideBottom', offset: -5 }} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend height={100} wrapperStyle={{ overflowY: 'auto', height: '100px' }} />
                        {selectedLabels.map((label, i) => (
                            <Line
                                key={label}
                                type="monotone"
                                dataKey={label}
                                stroke={colors[i % colors.length]}
                                dot={false}
                                name={label}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Response Time Distribution */}
            <ExpandableGraph title="Response Time Distribution">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={distributionData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="range" stroke="hsl(var(--muted-foreground))" fontSize={10} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend height={60} wrapperStyle={{ overflowY: 'auto', height: '60px' }} />
                        <Bar dataKey="count" fill="#8884d8" name="Count" />
                    </BarChart>
                </ResponsiveContainer>
            </ExpandableGraph>

            {/* Avg vs P90 Comparison */}
            <ExpandableGraph title="Average vs 90th Percentile by Endpoint">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} wrapperStyle={{ zIndex: 1000 }} />
                        <Legend height={60} wrapperStyle={{ overflowY: 'auto', height: '60px' }} />
                        <Bar dataKey="avg" fill="#3b82f6" name="Average" />
                        <Bar dataKey="p90" fill="#f59e0b" name="90th Percentile" />
                    </BarChart>
                </ResponsiveContainer>
            </ExpandableGraph>
        </div>
    );
};

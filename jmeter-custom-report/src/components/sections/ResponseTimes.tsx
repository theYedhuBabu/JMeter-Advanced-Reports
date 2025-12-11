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
    BarChart,
    Bar
} from 'recharts';
import _ from 'lodash';
import type { JtlRow } from '../../types';
import { calculatePercentile } from '../../lib/stats';
import { ExpandableGraph } from '../common/ExpandableGraph';

interface ResponseTimesProps {
    data: JtlRow[];
    selectedLabels: string[];
    colors: string[];
}

export const ResponseTimes: React.FC<ResponseTimesProps> = ({ data, selectedLabels, colors }) => {

    // Percentiles Data (0 to 100)
    const percentilesData = useMemo(() => {
        const points = [];
        for (let p = 0; p <= 100; p += 5) { // Step by 5 for performance
            const point: any = { percentile: p };
            selectedLabels.forEach(label => {
                const labelRows = data.filter(r => r.label === label);
                const times = labelRows.map(r => r.elapsed);
                point[label] = calculatePercentile(times, p);
            });
            points.push(point);
        }
        return points;
    }, [data, selectedLabels]);

    // Distribution Data (Histogram)
    const distributionData = useMemo(() => {
        const allTimes = data.map(r => r.elapsed);
        const min = _.min(allTimes) || 0;
        const max = _.max(allTimes) || 0;
        const bucketSize = (max - min) / 20; // 20 buckets

        const buckets = Array.from({ length: 20 }, (_, i) => {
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
                buckets[bucketIndex].count++;
            }
        });

        return buckets;
    }, [data]);

    // Comparison Data (Avg vs P90)
    const comparisonData = useMemo(() => {
        const grouped = _.groupBy(data, 'label');
        return Object.entries(grouped).map(([label, rows]) => {
            // Filter by selected labels if any are selected
            if (selectedLabels.length > 0 && !selectedLabels.includes(label)) return null;

            const times = rows.map(r => r.elapsed);
            return {
                label,
                avg: _.mean(times),
                p90: calculatePercentile(times, 90)
            };
        }).filter(Boolean); // Remove nulls
    }, [data, selectedLabels]);

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Response Time Percentiles */}
            <ExpandableGraph title="Response Time Percentiles">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={percentilesData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="percentile" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Percentile', position: 'insideBottom', offset: -5 }} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                        <Legend />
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
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                        <Legend />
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
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                        <Legend />
                        <Bar dataKey="avg" fill="#3b82f6" name="Average" />
                        <Bar dataKey="p90" fill="#f59e0b" name="90th Percentile" />
                    </BarChart>
                </ResponsiveContainer>
            </ExpandableGraph>
        </div>
    );
};

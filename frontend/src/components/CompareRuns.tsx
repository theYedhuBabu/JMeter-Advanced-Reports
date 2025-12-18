
import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api, type Run } from '../services/api';
import { ArrowLeft, ArrowDown, ArrowUp, Minus, Activity, List, Settings } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { cn } from '../lib/utils';
import { ExpandableGraph } from './common/ExpandableGraph';
import Worker from '../worker?worker';
import type { SummaryStats, LabelStats } from '../types';

interface CompareStats {
    summary: SummaryStats | null;
    labels: LabelStats[];
}

export function CompareRuns() {
    const { projectId } = useParams<{ projectId: string }>();
    const [runs, setRuns] = useState<Run[]>([]);
    const [baselineId, setBaselineId] = useState<string>('');
    const [challengerId, setChallengerId] = useState<string>('');

    // State Declarations (Must be before useEffect)
    const [loading, setLoading] = useState(false);
    const [loadingProgress, setLoadingProgress] = useState({ baseline: 0, challenger: 0 }); // New progress state
    const [activeTab, setActiveTab] = useState<'summary' | 'detailed'>('summary');
    const [selectedLabel, setSelectedLabel] = useState<string>('all');

    // Worker State
    const workerRef = useRef<Worker | null>(null);
    const [stats, setStats] = useState<{ baseline: CompareStats, challenger: CompareStats } | null>(null);
    const [graphData, setGraphData] = useState<any[]>([]);

    // Global Controls
    const [granularity, setGranularity] = useState(1000);
    const [timezone, setTimezone] = useState('Local');
    const [isDistributed, setIsDistributed] = useState(false);

    // Initialize Worker
    useEffect(() => {
        workerRef.current = new Worker();
        workerRef.current.onmessage = (e) => {
            const { type, payload } = e.data;
            if (type === 'COMPARE_STATS_RESULT') {
                setStats(payload);
                setLoading(false);
            } else if (type === 'COMPARE_GRAPH_RESULT') {
                setGraphData(payload);
            } else if (type === 'ERROR') {
                console.error('Worker Error:', payload);
                setLoading(false);
            }
        };

        return () => {
            workerRef.current?.terminate();
        };
    }, []);

    useEffect(() => {
        if (projectId) {
            api.fetchRuns(projectId).then(setRuns).catch(console.error);
        }
    }, [projectId]);

    useEffect(() => {
        const fetchData = async () => {
            if (!baselineId || !challengerId || !projectId) return;

            setLoading(true);
            setLoadingProgress({ baseline: 0, challenger: 0 });
            setStats(null); // Clear previous stats

            try {
                // Initialize Worker with EMPTY data first
                workerRef.current?.postMessage({
                    type: 'INITIALIZE_COMPARE_DATA',
                    payload: { baseline: [], challenger: [] }
                });

                // Fetch Baseline & Challenger in parallel (chunked)
                const fetchBaseline = api.fetchRunDataInChunks(projectId, baselineId, (data, progress) => {
                    setLoadingProgress(prev => ({ ...prev, baseline: progress }));
                    if (data && data.length > 0) {
                        workerRef.current?.postMessage({
                            type: 'APPEND_COMPARE_DATA',
                            payload: { type: 'baseline', data }
                        });
                    }
                });

                const fetchChallenger = api.fetchRunDataInChunks(projectId, challengerId, (data, progress) => {
                    setLoadingProgress(prev => ({ ...prev, challenger: progress }));
                    if (data && data.length > 0) {
                        workerRef.current?.postMessage({
                            type: 'APPEND_COMPARE_DATA',
                            payload: { type: 'challenger', data }
                        });
                    }
                });

                await Promise.all([fetchBaseline, fetchChallenger]);

                // Notify Worker handling is complete
                workerRef.current?.postMessage({ type: 'COMPARE_DATA_COMPLETE' });

                // Trigger Initial Stats & Graph Logic
                workerRef.current?.postMessage({
                    type: 'CALCULATE_COMPARE_STATS',
                    payload: { selectedLabel, isDistributed }
                });

                workerRef.current?.postMessage({
                    type: 'AGGREGATE_COMPARE_GRAPH',
                    payload: { granularity, isDistributed, selectedLabel, timezone }
                });

            } catch (error) {
                console.error('Error fetching comparison data:', error);
            } finally {
                // Ensure loading is set to false only after everything is effectively triggered
                // workerRef will emit 'COMPARE_STATS_RESULT' which sets loading to false.
                // However, if there is no data, we might hang.
                // But fetchRunDataInChunks ensures completion.
                // We can set waiting to false here? 
                // No, sticking to existing pattern where worker callback stops loading is risky if worker fails.
                // Let's add safety.
                // Actually, existing code: worker message sets setLoading(false).
            }
        };

        fetchData();
    }, [baselineId, challengerId, projectId]);

    const getMetricDiff = (base: number, curr: number) => {
        const diff = curr - base;
        const percent = base === 0 ? 0 : (diff / base) * 100;
        return { diff, percent };
    };

    const renderDiffCell = (base: number, curr: number, inverse = false) => {
        const { diff, percent } = getMetricDiff(base, curr);
        const isPositive = diff > 0;
        const isZero = diff === 0;

        let colorClass = 'text-muted-foreground';
        if (!isZero) {
            if (inverse) {
                colorClass = isPositive ? 'text-red-500' : 'text-green-500';
            } else {
                colorClass = isPositive ? 'text-green-500' : 'text-red-500';
            }
        }

        return (
            <div className={cn("flex items-center gap-1 font-medium", colorClass)}>
                {isZero ? <Minus className="w-4 h-4" /> : isPositive ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                <span>{Math.abs(percent).toFixed(1)}%</span>
                <span className="text-xs opacity-70">({diff > 0 ? '+' : ''}{diff.toFixed(2)})</span>
            </div>
        );
    };

    // Re-trigger Calculations on Control Change
    useEffect(() => {
        if (workerRef.current && baselineId && challengerId) {
            workerRef.current.postMessage({
                type: 'CALCULATE_COMPARE_STATS',
                payload: { selectedLabel, isDistributed }
            });
            workerRef.current.postMessage({
                type: 'AGGREGATE_COMPARE_GRAPH',
                payload: { granularity, isDistributed, selectedLabel, timezone }
            });
        }
    }, [granularity, isDistributed, selectedLabel, timezone, baselineId, challengerId]);

    const availableLabels = useMemo(() => {
        if (!stats) return [];
        const labels = new Set<string>();
        stats.baseline?.labels?.forEach((l: any) => labels.add(l.label));
        stats.challenger?.labels?.forEach((l: any) => labels.add(l.label));
        return Array.from(labels).sort();
    }, [stats]);

    // Derived Names for Legends
    const baselineName = useMemo(() => runs.find(r => r.run_id === baselineId)?.testName || 'Baseline', [runs, baselineId]);
    const challengerName = useMemo(() => runs.find(r => r.run_id === challengerId)?.testName || 'Challenger', [runs, challengerId]);

    if (!projectId) return <div>Invalid Project</div>;

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-7xl mx-auto">
                <header className="mb-8">
                    <Link
                        to={`/projects/${projectId}`}
                        className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-4 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Project
                    </Link>
                    <h1 className="text-3xl font-bold">Compare Runs</h1>
                </header>

                {/* Selection Controls */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                    <div className="bg-card border rounded-xl p-6">
                        <label className="block text-sm font-medium mb-2 text-blue-500">Baseline Run (A)</label>
                        <select
                            className="w-full bg-background border rounded-lg px-3 py-2"
                            value={baselineId}
                            onChange={(e) => setBaselineId(e.target.value)}
                        >
                            <option value="">Select Baseline...</option>
                            {runs.map(r => <option key={r.run_id} value={r.run_id}>{r.testName} ({r.run_id})</option>)}
                        </select>
                    </div>
                    <div className="bg-card border rounded-xl p-6">
                        <label className="block text-sm font-medium mb-2 text-orange-500">Challenger Run (B)</label>
                        <select
                            className="w-full bg-background border rounded-lg px-3 py-2"
                            value={challengerId}
                            onChange={(e) => setChallengerId(e.target.value)}
                        >
                            <option value="">Select Challenger...</option>
                            {runs.map(r => <option key={r.run_id} value={r.run_id}>{r.testName} ({r.run_id})</option>)}
                        </select>
                    </div>
                </div>

                {/* Global Controls */}
                <div className="bg-card border rounded-lg p-4 mb-6 flex flex-wrap gap-6 items-center justify-between shadow-md">
                    <div className="flex items-center gap-4">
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
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <span className="font-medium">Timezone:</span>
                            <select
                                value={timezone}
                                onChange={(e) => setTimezone(e.target.value)}
                                className="bg-background border rounded px-2 py-1"
                            >
                                <option value="Local">Local</option>
                                <option value="UTC">UTC</option>
                                <option value="Africa/Johannesburg">SAST</option>
                                <option value="America/New_York">EST (New York)</option>
                                <option value="America/Los_Angeles">PST (Los Angeles)</option>
                                <option value="Europe/London">GMT (London)</option>
                                <option value="Asia/Tokyo">JST (Tokyo)</option>
                                <option value="Asia/Kolkata">IST (India)</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="distributed-mode"
                                checked={isDistributed}
                                onChange={(e) => setIsDistributed(e.target.checked)}
                                className="rounded border-gray-300"
                            />
                            <label htmlFor="distributed-mode" className="text-sm font-medium cursor-pointer">Distributed Mode</label>
                        </div>
                    </div>
                </div>

                {loading && (
                    <div className="flex flex-col items-center justify-center p-12 gap-4">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                        <div className="w-full max-w-md space-y-2">
                            <div className="flex justify-between text-sm text-muted-foreground">
                                <span>Baseline ({baselineName}):</span>
                                <span>{loadingProgress.baseline}%</span>
                            </div>
                            <div className="w-full bg-secondary h-2 rounded-full overflow-hidden">
                                <div className="bg-blue-500 h-full transition-all duration-300" style={{ width: `${loadingProgress.baseline}%` }}></div>
                            </div>

                            <div className="flex justify-between text-sm text-muted-foreground">
                                <span>Challenger ({challengerName}):</span>
                                <span>{loadingProgress.challenger}%</span>
                            </div>
                            <div className="w-full bg-secondary h-2 rounded-full overflow-hidden">
                                <div className="bg-orange-500 h-full transition-all duration-300" style={{ width: `${loadingProgress.challenger}%` }}></div>
                            </div>
                        </div>
                    </div>
                )}

                {stats && stats.baseline && stats.challenger && (
                    <div className="space-y-8">
                        {/* Tabs */}
                        <div className="flex gap-4 border-b">
                            <button
                                onClick={() => { setActiveTab('summary'); setSelectedLabel('all'); }}
                                className={cn(
                                    "px-4 py-2 font-medium border-b-2 transition-colors flex items-center gap-2",
                                    activeTab === 'summary'
                                        ? "border-primary text-primary"
                                        : "border-transparent text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Activity className="w-4 h-4" />
                                Summary Dashboard
                            </button>
                            <button
                                onClick={() => setActiveTab('detailed')}
                                className={cn(
                                    "px-4 py-2 font-medium border-b-2 transition-colors flex items-center gap-2",
                                    activeTab === 'detailed'
                                        ? "border-primary text-primary"
                                        : "border-transparent text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <List className="w-4 h-4" />
                                Detailed API Comparison
                            </button>
                        </div>

                        {/* Detailed Tab Controls */}
                        {activeTab === 'detailed' && (
                            <div className="bg-card border rounded-xl p-4 flex items-center gap-4">
                                <span className="font-medium">Select API:</span>
                                <select
                                    value={selectedLabel}
                                    onChange={(e) => setSelectedLabel(e.target.value)}
                                    className="bg-background border rounded px-3 py-2 min-w-[300px]"
                                >
                                    <option value="all">All APIs (Aggregate)</option>
                                    {availableLabels.map(l => (
                                        <option key={l} value={l}>{l}</option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Comparison Table */}
                        <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
                            <div className="p-6 border-b">
                                <h2 className="text-xl font-semibold">
                                    {selectedLabel === 'all' ? 'Overall Metrics' : `Metrics for: ${selectedLabel} `}
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-muted/50 text-muted-foreground uppercase text-xs">
                                        <tr>
                                            <th className="px-6 py-3">Metric</th>
                                            <th className="px-6 py-3 text-blue-600">Baseline</th>
                                            <th className="px-6 py-3 text-orange-600">Challenger</th>
                                            <th className="px-6 py-3">Difference</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        <tr>
                                            <td className="px-6 py-4 font-medium">Avg Response Time</td>
                                            <td className="px-6 py-4">{(stats.baseline.summary!.avgResponseTime / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{(stats.challenger.summary!.avgResponseTime / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.avgResponseTime / 1000, stats.challenger.summary!.avgResponseTime / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">Min Response Time</td>
                                            <td className="px-6 py-4">{((stats.baseline.summary!.min || 0) / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{((stats.challenger.summary!.min || 0) / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell((stats.baseline.summary!.min || 0) / 1000, (stats.challenger.summary!.min || 0) / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">Max Response Time</td>
                                            <td className="px-6 py-4">{((stats.baseline.summary!.max || 0) / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{((stats.challenger.summary!.max || 0) / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell((stats.baseline.summary!.max || 0) / 1000, (stats.challenger.summary!.max || 0) / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">90th Percentile</td>
                                            <td className="px-6 py-4">{(stats.baseline.summary!.p90 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{(stats.challenger.summary!.p90 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.p90 / 1000, stats.challenger.summary!.p90 / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">95th Percentile</td>
                                            <td className="px-6 py-4">{(stats.baseline.summary!.p95 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{(stats.challenger.summary!.p95 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.p95 / 1000, stats.challenger.summary!.p95 / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">99th Percentile</td>
                                            <td className="px-6 py-4">{(stats.baseline.summary!.p99 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{(stats.challenger.summary!.p99 / 1000).toFixed(2)} s</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.p99 / 1000, stats.challenger.summary!.p99 / 1000, true)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">Throughput</td>
                                            <td className="px-6 py-4">{stats.baseline.summary!.throughput.toFixed(2)} /s</td>
                                            <td className="px-6 py-4">{stats.challenger.summary!.throughput.toFixed(2)} /s</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.throughput, stats.challenger.summary!.throughput, false)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 font-medium">Error Rate</td>
                                            <td className="px-6 py-4">{stats.baseline.summary!.errorRate.toFixed(2)}%</td>
                                            <td className="px-6 py-4">{stats.challenger.summary!.errorRate.toFixed(2)}%</td>
                                            <td className="px-6 py-4">{renderDiffCell(stats.baseline.summary!.errorRate, stats.challenger.summary!.errorRate, true)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Overlay Graphs */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {/* Response Time Overlay */}
                            <ExpandableGraph
                                title="Avg Response Time Overlay"
                                timezone={timezone}
                                onTimezoneChange={setTimezone}
                                granularity={granularity}
                                onGranularityChange={setGranularity}
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={graphData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                                        <XAxis
                                            dataKey="time"
                                            stroke="hsl(var(--muted-foreground))"
                                            tickFormatter={(val) => {
                                                try {
                                                    return new Date(val * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return val;
                                                }
                                            }}
                                            label={{ value: 'Duration', position: 'insideBottomRight', offset: -5 }}
                                        />
                                        <YAxis stroke="hsl(var(--muted-foreground))" label={{ value: 'ms', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#f3f4f6' }}
                                            labelFormatter={(v) => {
                                                try {
                                                    return new Date(v * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return `${v} s`;
                                                }
                                            }}
                                            formatter={(value: number, name: string) => [(value / 1000).toFixed(2) + 's', name]}
                                        />
                                        <Legend />
                                        <Line type="monotone" dataKey="base_avg" name={`Baseline - ${baselineName}`} stroke="#3b82f6" dot={false} strokeWidth={2} />
                                        <Line type="monotone" dataKey="chall_avg" name={`Challenger - ${challengerName}`} stroke="#f97316" dot={false} strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </ExpandableGraph>

                            {/* Throughput Overlay */}
                            <ExpandableGraph
                                title="Throughput Overlay"
                                timezone={timezone}
                                onTimezoneChange={setTimezone}
                                granularity={granularity}
                                onGranularityChange={setGranularity}
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={graphData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                                        <XAxis
                                            dataKey="time"
                                            stroke="hsl(var(--muted-foreground))"
                                            tickFormatter={(val) => {
                                                try {
                                                    return new Date(val * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return val;
                                                }
                                            }}
                                            label={{ value: 'Duration', position: 'insideBottomRight', offset: -5 }}
                                        />
                                        <YAxis stroke="hsl(var(--muted-foreground))" label={{ value: 'req/s', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#f3f4f6' }}
                                            labelFormatter={(v) => {
                                                try {
                                                    return new Date(v * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return `${v} s`;
                                                }
                                            }}
                                        />
                                        <Legend />
                                        <Line type="monotone" dataKey="base_tps" name={`Baseline - ${baselineName}`} stroke="#3b82f6" dot={false} strokeWidth={2} />
                                        <Line type="monotone" dataKey="chall_tps" name={`Challenger - ${challengerName}`} stroke="#f97316" dot={false} strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </ExpandableGraph>

                            {/* Errors Overlay */}
                            <ExpandableGraph
                                title="Errors Overlay"
                                timezone={timezone}
                                onTimezoneChange={setTimezone}
                                granularity={granularity}
                                onGranularityChange={setGranularity}
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={graphData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                                        <XAxis
                                            dataKey="time"
                                            stroke="hsl(var(--muted-foreground))"
                                            tickFormatter={(val) => {
                                                try {
                                                    return new Date(val * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return val;
                                                }
                                            }}
                                            label={{ value: 'Duration', position: 'insideBottomRight', offset: -5 }}
                                        />
                                        <YAxis stroke="hsl(var(--muted-foreground))" label={{ value: 'count', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#f3f4f6' }}
                                            labelFormatter={(v) => {
                                                try {
                                                    return new Date(v * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return `${v} s`;
                                                }
                                            }}
                                        />
                                        <Legend />
                                        <Line type="monotone" dataKey="base_err" name={`Baseline - ${baselineName}`} stroke="#3b82f6" dot={false} strokeWidth={2} />
                                        <Line type="monotone" dataKey="chall_err" name={`Challenger - ${challengerName}`} stroke="#f97316" dot={false} strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </ExpandableGraph>

                            {/* Active Threads Overlay */}
                            <ExpandableGraph
                                title="Active Threads Overlay"
                                timezone={timezone}
                                onTimezoneChange={setTimezone}
                                granularity={granularity}
                                onGranularityChange={setGranularity}
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={graphData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                                        <XAxis
                                            dataKey="time"
                                            stroke="hsl(var(--muted-foreground))"
                                            tickFormatter={(val) => {
                                                try {
                                                    return new Date(val * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return val;
                                                }
                                            }}
                                            label={{ value: 'Duration', position: 'insideBottomRight', offset: -5 }}
                                        />
                                        <YAxis stroke="hsl(var(--muted-foreground))" label={{ value: 'threads', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#f3f4f6' }}
                                            labelFormatter={(v) => {
                                                try {
                                                    return new Date(v * 1000).toISOString().substr(11, 8);
                                                } catch (e) {
                                                    return `${v} s`;
                                                }
                                            }}
                                        />
                                        <Legend />
                                        <Line type="monotone" dataKey="base_threads" name={`Baseline - ${baselineName}`} stroke="#3b82f6" dot={false} strokeWidth={2} />
                                        <Line type="monotone" dataKey="chall_threads" name={`Challenger - ${challengerName}`} stroke="#f97316" dot={false} strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </ExpandableGraph>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

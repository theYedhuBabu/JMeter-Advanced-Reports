import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { Layout } from './Layout';
import { Dashboard } from './Dashboard';
import { OverTime } from './sections/OverTime';
import { Throughput } from './sections/Throughput';
import { ResponseTimes } from './sections/ResponseTimes';
import { Errors } from './sections/Errors';
import { cn } from '../lib/utils';
import { Settings, ArrowLeft } from 'lucide-react';


const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export function RunAnalysis() {
    const { projectId, runId } = useParams<{ projectId: string; runId: string }>();
    const navigate = useNavigate();

    const [currentSection, setCurrentSection] = useState('dashboard');
    const [loading, setLoading] = useState(true);
    const [analyzing, setAnalyzing] = useState(false); // New state for worker activity
    const [workerReady, setWorkerReady] = useState(false); // Track worker initialization
    const [error, setError] = useState('');
    const [runName, setRunName] = useState(runId);

    // Data States
    const [stats, setStats] = useState<{ summary: any; labels: any[] }>({ summary: null, labels: [] });
    const [graphData, setGraphData] = useState<any[]>([]); // Aggregated data for graphs
    const [rtDetails, setRtDetails] = useState<{ percentilesData: any[]; distributionData: any[]; comparisonData: any[] }>({ percentilesData: [], distributionData: [], comparisonData: [] });

    // Worker Ref
    const workerRef = useRef<Worker | null>(null);

    // Global Controls State
    const [granularity, setGranularity] = useState(1000); // ms
    const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
    const [isDistributed, setIsDistributed] = useState(false);
    const [timezone, setTimezone] = useState('Local');
    const [darkMode, setDarkMode] = useState(true);

    const toggleDarkMode = () => {
        setDarkMode(!darkMode);
        if (darkMode) {
            document.documentElement.classList.remove('dark');
        } else {
            document.documentElement.classList.add('dark');
        }
    };

    // Initialize dark mode
    useEffect(() => {
        document.documentElement.classList.add('dark');
    }, []);

    // Initialize Worker
    useEffect(() => {
        try {
            workerRef.current = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });

            workerRef.current.onerror = (e) => {
                console.error('[RunAnalysis] Worker Error:', e);
                // Don't necessarily stop everything, but log it
            };

            workerRef.current.onmessage = (e) => {
                const { type, payload } = e.data;
                console.log('[RunAnalysis] Worker Message:', type);

                if (type === 'STATS_RESULT') {
                    setStats(payload);
                    setAnalyzing(false);
                } else if (type === 'AGGREGATE_RESULT') {
                    setGraphData(payload);
                    setAnalyzing(false);
                } else if (type === 'RT_DETAILS_RESULT') {
                    setRtDetails(payload);
                }
            };

            setWorkerReady(true);
            console.log('[RunAnalysis] Worker Initialized');
        } catch (err) {
            console.error('[RunAnalysis] Worker Init Failed:', err);
            setError('Failed to initialize background worker');
            setLoading(false);
        }

        return () => {
            workerRef.current?.terminate();
        };
    }, []);

    // Load Data & Initialize Worker
    useEffect(() => {
        if (projectId && runId && workerReady) {
            console.log('[RunAnalysis] Triggering loadData', { projectId, runId });
            loadData(projectId, runId);
        } else {
            console.log('[RunAnalysis] Waiting dependencies', { projectId, runId, workerReady });
        }
    }, [projectId, runId, workerReady]);

    const loadData = async (pid: string, rid: string) => {
        try {
            console.log('[RunAnalysis] Fetching data...');
            setLoading(true);
            const [rows, runs] = await Promise.all([
                api.fetchRunData(pid, rid),
                api.fetchRuns(pid)
            ]);
            console.log('[RunAnalysis] Data fetched', { rows: rows.length, runs: runs.length });

            // Send data to worker
            workerRef.current?.postMessage({
                type: 'INITIALIZE_DATA',
                payload: { data: rows }
            });
            console.log('[RunAnalysis] Sent INITIALIZE_DATA to worker');

            // Trigger initial stats calculation
            setAnalyzing(true);
            workerRef.current?.postMessage({ type: 'CALCULATE_STATS' });

            // Trigger initial aggregation
            workerRef.current?.postMessage({
                type: 'AGGREGATE_TIME',
                payload: { granularity, isDistributed, timezone }
            });

            const currentRun = runs.find(r => r.run_id === rid);
            if (currentRun?.testName) {
                setRunName(currentRun.testName);
            }
        } catch (err) {
            console.error('Error loading run data:', err);
            setError('Failed to load run data');
        } finally {
            setLoading(false);
        }
    };

    // Re-run Aggregation when controls change
    useEffect(() => {
        if (!loading && workerRef.current) {
            // setAnalyzing(true); // Optional: show loading indicator for graphs
            workerRef.current.postMessage({
                type: 'AGGREGATE_TIME',
                payload: { granularity, isDistributed, timezone }
            });

            // Also re-calculate summary stats (maxUsers depends on isDistributed)
            workerRef.current.postMessage({
                type: 'CALCULATE_STATS',
                payload: { isDistributed }
            });
        }
    }, [granularity, isDistributed, timezone, loading]);

    // Initialize selected labels once stats are loaded
    useEffect(() => {
        if (selectedLabels.length === 0 && stats.labels.length > 0) {
            setSelectedLabels(stats.labels.map((l: any) => l.label));
        }
    }, [stats.labels]);


    useEffect(() => {
        if (!loading && workerRef.current && currentSection === 'response-times') {
            workerRef.current.postMessage({
                type: 'CALCULATE_RT_DETAILS',
                payload: { selectedLabels }
            });
        }
    }, [currentSection, selectedLabels, loading]);

    const toggleLabel = (label: string) => {
        setSelectedLabels(prev =>
            prev.includes(label)
                ? prev.filter(l => l !== label)
                : [...prev, label]
        );
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-background text-foreground">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-muted-foreground">Loading run data...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-background text-foreground">
                <div className="text-center text-red-500">
                    <p className="text-xl font-bold mb-2">Error</p>
                    <p>{error}</p>
                    <button
                        onClick={() => navigate(`/projects/${projectId}`)}
                        className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90"
                    >
                        Back to Project
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-foreground">
            <header className="border-b bg-card px-6 py-4 flex justify-between items-center sticky top-0 z-20 shadow-sm">
                <div className="flex items-center gap-4">
                    <Link to={`/projects/${projectId}`} className="flex items-center text-primary hover:underline gap-1">
                        <ArrowLeft className="w-4 h-4" />
                        Back to Project
                    </Link>
                    <div>
                        <h1 className="text-xl font-bold">{runName}</h1>
                        <p className="text-xs text-muted-foreground">{runId}</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <button onClick={toggleDarkMode} className="p-2 rounded-full hover:bg-muted">
                        {darkMode ? '☀️' : '🌙'}
                    </button>
                </div>
            </header>

            <Layout
                currentSection={currentSection}
                onSectionChange={setCurrentSection}
                darkMode={darkMode}
                toggleDarkMode={toggleDarkMode}
                fileName={runName} // Pass run name as file name logic reused
                onNewFile={() => { }} // No-op
            >
                {/* Global Controls */}
                <div className="bg-card border rounded-lg p-4 mb-6 flex flex-col gap-4 sticky top-16 z-10 shadow-md">
                    <div className="flex flex-wrap gap-6 items-center justify-between">
                        <div className="flex items-center gap-4">
                            <h2 className="text-lg font-semibold capitalize flex items-center gap-2">
                                {currentSection.replace('-', ' ')}
                                {analyzing && <span className="text-xs text-muted-foreground animate-pulse">(Updating...)</span>}
                            </h2>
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

                    {currentSection !== 'dashboard' && currentSection !== 'response-times' && (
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
                        </div>
                    )}

                    {currentSection !== 'dashboard' && (
                        <div className="flex flex-wrap gap-2">
                            <span className="text-sm font-medium text-muted-foreground self-center mr-2">Labels:</span>
                            {stats.labels.map((l: any, i: number) => (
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
                    )}
                </div>

                {currentSection === 'dashboard' && <Dashboard
                    data={[]}
                    timezone={timezone}
                    overrideStats={stats}
                    graphData={graphData} // Pass pre-aggregated data
                    runName={runName}
                    granularity={granularity}
                    setGranularity={setGranularity}
                />}

                {currentSection === 'over-time' && <OverTime
                    data={graphData}
                    granularity={granularity}
                    setGranularity={setGranularity}
                    selectedLabels={selectedLabels}
                    colors={COLORS}
                    timezone={timezone}
                    setTimezone={setTimezone}
                />}

                {currentSection === 'throughput' && <Throughput
                    data={graphData}
                    granularity={granularity}
                    setGranularity={setGranularity}
                    timezone={timezone}
                    setTimezone={setTimezone}
                />}

                {currentSection === 'response-times' && <ResponseTimes
                    percentilesData={rtDetails.percentilesData}
                    distributionData={rtDetails.distributionData}
                    comparisonData={rtDetails.comparisonData}
                    selectedLabels={selectedLabels}
                    colors={COLORS}
                />}

                {currentSection === 'errors' && <Errors
                    data={graphData}
                    granularity={granularity}
                    setGranularity={setGranularity}
                    selectedLabels={selectedLabels}
                    colors={COLORS}
                    timezone={timezone}
                    setTimezone={setTimezone}
                />}
            </Layout>
        </div>
    );
}

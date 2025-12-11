import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { Dashboard } from './Dashboard';
import { Layout } from './Layout';
import { OverTime } from './sections/OverTime';
import { Throughput } from './sections/Throughput';
import { ResponseTimes } from './sections/ResponseTimes';
import { Errors } from './sections/Errors';
import type { JtlRow } from '../types';
import { calculateStats } from '../lib/stats';
import { cn } from '../lib/utils';
import { Settings, ArrowLeft } from 'lucide-react';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export function RunAnalysis() {
    const { projectId, runId } = useParams<{ projectId: string; runId: string }>();
    const [data, setData] = useState<JtlRow[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [darkMode, setDarkMode] = useState(true);
    const [currentSection, setCurrentSection] = useState('dashboard');
    const [runName, setRunName] = useState('');

    // Global Controls State
    const [granularity, setGranularity] = useState(1000); // ms
    const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
    const [isDistributed, setIsDistributed] = useState(false);
    const [timezone, setTimezone] = useState('Local');

    useEffect(() => {
        if (projectId && runId) {
            loadData(projectId, runId);
        }
    }, [projectId, runId]);

    const loadData = async (pid: string, rid: string) => {
        try {
            setLoading(true);
            const [rows, runs] = await Promise.all([
                api.fetchRunData(pid, rid),
                api.fetchRuns(pid)
            ]);
            setData(rows as JtlRow[]);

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

    const stats = useMemo(() => data ? calculateStats(data) : { summary: null, labels: [] }, [data]);

    // Initialize selected labels
    useMemo(() => {
        if (selectedLabels.length === 0 && stats.labels.length > 0) {
            setSelectedLabels(stats.labels.map(l => l.label));
        }
    }, [stats.labels]);

    const toggleDarkMode = () => {
        setDarkMode(!darkMode);
        if (darkMode) {
            document.documentElement.classList.remove('dark');
        } else {
            document.documentElement.classList.add('dark');
        }
    };

    const toggleLabel = (label: string) => {
        setSelectedLabels(prev =>
            prev.includes(label)
                ? prev.filter(l => l !== label)
                : [...prev, label]
        );
    };

    // Initialize dark mode class on mount
    useState(() => {
        document.documentElement.classList.add('dark');
    });

    if (loading) {
        return (
            <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-muted-foreground">Loading run data from InfluxDB...</p>
                </div>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
                <div className="text-center max-w-md p-6 border rounded-xl bg-card">
                    <h2 className="text-xl font-bold text-red-500 mb-2">Error Loading Data</h2>
                    <p className="text-muted-foreground mb-4">{error || 'No data found'}</p>
                    <Link to={`/projects/${projectId}`} className="text-primary hover:underline">
                        Return to Project
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <Layout
            currentSection={currentSection}
            onSectionChange={setCurrentSection}
            darkMode={darkMode}
            toggleDarkMode={toggleDarkMode}
            fileName={`${runId} (${projectId})`}
            onNewFile={() => { }} // No-op for now, or could redirect to project
        >
            {/* Global Controls for Graphs */}
            <div className="bg-card border rounded-lg p-4 mb-6 flex flex-col gap-4 sticky top-0 z-10 shadow-md">
                <div className="flex flex-wrap gap-6 items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link to={`/projects/${projectId}`} className="text-muted-foreground hover:text-foreground">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <h2 className="text-lg font-semibold capitalize">{currentSection.replace('-', ' ')}</h2>
                        {data.length > 0 && (
                            <span className="text-sm text-muted-foreground">
                                {data.length.toLocaleString()} samples
                            </span>
                        )}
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
                {currentSection !== 'dashboard' && (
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


            {currentSection === 'dashboard' && <Dashboard data={data} timezone={timezone} runName={runName} />}
            {currentSection === 'over-time' && <OverTime
                data={data}
                granularity={granularity}
                setGranularity={setGranularity}
                selectedLabels={selectedLabels}
                colors={COLORS}
                isDistributed={isDistributed}
                timezone={timezone}
                setTimezone={setTimezone}
            />}
            {currentSection === 'throughput' && <Throughput
                data={data}
                granularity={granularity}
                setGranularity={setGranularity}
                timezone={timezone}
                setTimezone={setTimezone}
            />}
            {currentSection === 'response-times' && <ResponseTimes data={data} selectedLabels={selectedLabels} colors={COLORS} />}
            {currentSection === 'errors' && <Errors
                data={data}
                granularity={granularity}
                setGranularity={setGranularity}
                selectedLabels={selectedLabels}
                colors={COLORS}
                timezone={timezone}
                setTimezone={setTimezone}
            />}
        </Layout>
    );
}

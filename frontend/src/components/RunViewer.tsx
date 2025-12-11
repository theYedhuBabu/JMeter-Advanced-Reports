import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileUpload } from './FileUpload';
import { Dashboard } from './Dashboard';
import { Layout } from './Layout';
import { ArrowLeft, Settings } from 'lucide-react';
import { OverTime } from './sections/OverTime';
import { Throughput } from './sections/Throughput';
import { ResponseTimes } from './sections/ResponseTimes';
import { Errors } from './sections/Errors';
import type { JtlRow } from '../types';
import { calculateStats, aggregateByTime, calculateResponseTimeDetails } from '../lib/stats';
import { cn } from '../lib/utils';

import { COLORS } from '../lib/constants';

export function RunViewer() {
    const [data, setData] = useState<JtlRow[] | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [darkMode, setDarkMode] = useState(true);
    const [currentSection, setCurrentSection] = useState('dashboard');

    // Global Controls State
    const [granularity, setGranularity] = useState(1000); // ms
    const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
    const [isDistributed, setIsDistributed] = useState(false);
    const [timezone, setTimezone] = useState('Local');

    const stats = useMemo(() => data ? calculateStats(data) : { summary: null, labels: [] }, [data]);

    // Calculate aggregated data for graphs (client-side for RunViewer)
    const graphData = useMemo(() => {
        if (!data || data.length === 0) return [];
        return aggregateByTime(data, granularity, isDistributed, timezone);
    }, [data, granularity, isDistributed, timezone]);

    // Calculate Response Time Details
    const rtDetails = useMemo(() => {
        if (!data || data.length === 0) return { percentilesData: [], distributionData: [], comparisonData: [] };
        return calculateResponseTimeDetails(data, selectedLabels);
    }, [data, selectedLabels]);

    // Initialize selected labels
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (selectedLabels.length === 0 && stats.labels.length > 0) {
            setSelectedLabels(stats.labels.map(l => l.label));
        }
    }, [stats.labels, selectedLabels.length]);

    const handleFileUpload = (file: File) => {
        setLoading(true);
        setFileName(file.name);

        const worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });

        worker.onmessage = (e) => {
            const { type, payload } = e.data;

            if (type === 'PARSE_COMPLETE') {
                const { data, isDistributed } = payload;
                setIsDistributed(isDistributed);
                setData(data);
                setLoading(false);
                worker.terminate();
            } else if (type === 'ERROR') {
                console.error('Error parsing file:', payload);
                setLoading(false);
                worker.terminate();
            }
        };

        worker.postMessage({ type: 'PARSE_FILE', payload: { file } });
    };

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
    useEffect(() => {
        document.documentElement.classList.add('dark');
    }, []);

    if (!data) {
        return (
            <div className="min-h-screen bg-background text-foreground p-8">
                <header className="mb-8">
                    <Link
                        to="/"
                        className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-4 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Home
                    </Link>
                    <div className="flex justify-between items-center">
                        <h1 className="text-3xl font-bold">Legacy Run Viewer</h1>
                        <button onClick={toggleDarkMode} className="p-2 rounded-full hover:bg-muted">
                            {darkMode ? '☀️' : '🌙'}
                        </button>
                    </div>
                </header>
                {loading ? (
                    <div className="flex items-center justify-center h-[50vh]">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                    </div>
                ) : (
                    <FileUpload onFileUpload={handleFileUpload} />
                )}
            </div>
        );
    }

    return (
        <Layout
            currentSection={currentSection}
            onSectionChange={setCurrentSection}
            darkMode={darkMode}
            toggleDarkMode={toggleDarkMode}
            fileName={fileName}
            onNewFile={() => setData(null)}
            backLink="/"
            backLabel="Back to Home"
        >
            {/* Global Controls for Graphs */}
            <div className="bg-card border rounded-lg p-4 mb-6 flex flex-col gap-4 sticky top-0 z-10 shadow-md">
                <div className="flex flex-wrap gap-6 items-center justify-between">
                    <div className="flex items-center gap-4">
                        <h2 className="text-lg font-semibold capitalize">{currentSection.replace('-', ' ')}</h2>
                        {data.length > 0 && (
                            <span className="text-sm text-muted-foreground">
                                {data.length.toLocaleString()} samples
                                {isDistributed && <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">Distributed</span>}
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
                    {stats.labels.map((l: { label: string }, i: number) => (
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


            {currentSection === 'dashboard' && <Dashboard data={data} timezone={timezone} />}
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
    );
}

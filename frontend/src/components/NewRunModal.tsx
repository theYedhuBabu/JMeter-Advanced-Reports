import { useState, useRef } from 'react';
import { api } from '../services/api';
import { X, Upload, CheckCircle, AlertCircle } from 'lucide-react';
import type { JtlRow } from '../types';

interface NewRunModalProps {
    projectId: string;
    onClose: () => void;
    onSuccess: () => void;
}

export function NewRunModal({ projectId, onClose, onSuccess }: NewRunModalProps) {
    const [testName, setTestName] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [status, setStatus] = useState<'idle' | 'parsing' | 'uploading' | 'complete' | 'error'>('idle');
    const [progress, setProgress] = useState(0);
    const [errorMsg, setErrorMsg] = useState('');
    const [stats, setStats] = useState<{ totalRows: number; uploadedRows: number }>({ totalRows: 0, uploadedRows: 0 });

    const workerRef = useRef<Worker | null>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
            setErrorMsg('');
        }
    };

    const [createdRunId, setCreatedRunId] = useState<string | null>(null);

    const startUpload = async () => {
        if (!file || !testName) return;

        setStatus('parsing');
        setProgress(0);
        setStats({ totalRows: 0, uploadedRows: 0 });

        // 1. Create Run Metadata (if not already created)
        let runId = createdRunId;
        if (!runId) {
            try {
                const res = await api.createRun(projectId, {
                    testName,
                    fileName: file.name,
                    fileSize: file.size,
                    uploadDate: Date.now()
                });
                runId = res.runId;
                setCreatedRunId(runId);
            } catch (err) {
                console.error('Failed to create run:', err);
                setStatus('error');
                setErrorMsg('Failed to initialize run');
                return;
            }
        }

        // 2. Upload Raw File (Optional/Parallel - doing it first for simplicity)
        try {
            await api.uploadRunFile(projectId, runId!, file);
        } catch (err) {
            console.error('Failed to upload raw file:', err);
        }

        // 3. Parse and Upload Data in Streams
        workerRef.current = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });

        workerRef.current.onmessage = async (e) => {
            const { type, payload } = e.data;

            if (type === 'PARSE_CHUNK') {
                const { data } = payload;
                const chunkRows = data as JtlRow[];

                setStatus('uploading');

                try {
                    // Upload the chunk
                    await api.uploadRunData(projectId, runId!, chunkRows);

                    setStats(prev => {
                        const newUploaded = prev.uploadedRows + chunkRows.length;
                        // Estimate progress based on file size if possible, or just raw count
                        // Since we don't know total rows yet, we can't show perfect %, 
                        // but we can show count.
                        return { totalRows: prev.totalRows + chunkRows.length, uploadedRows: newUploaded };
                    });

                    // Update progress bar (Approximate based on file size vs bytes processed? Hard with parser. 
                    // Let's just use an indeterminate or fake progress for now, or just show the count)
                    // Or we could map uploadedRows to an estimated total.
                    // For now, let's increment a small amount or rely on the text.
                    setProgress(prev => Math.min(prev + 1, 95));

                    // Request next chunk
                    workerRef.current?.postMessage({ type: 'NEXT_CHUNK' });

                } catch (err) {
                    console.error('Error uploading chunk:', err);
                    setStatus('error');
                    setErrorMsg('Failed to upload data chunk');
                    workerRef.current?.terminate();
                }

            } else if (type === 'PARSE_COMPLETE') {
                setStats(prev => ({ ...prev, totalRows: prev.uploadedRows })); // Finalize count
                setProgress(100);

                // Recalculate metadata
                try {
                    await api.recalculateRun(projectId, runId!);
                    setStatus('complete');
                    setTimeout(() => {
                        onSuccess();
                        onClose();
                    }, 1500);
                } catch (err) {
                    console.error('Error recalculating:', err);
                    // Still success?
                    setStatus('complete'); // Treat as complete but warn
                }
                workerRef.current?.terminate();

            } else if (type === 'ERROR') {
                setStatus('error');
                setErrorMsg(payload || 'Error parsing file');
                workerRef.current?.terminate();
            }
        };

        // Start streaming
        workerRef.current.postMessage({ type: 'PARSE_FILE_STREAM', payload: { file } });
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-background border rounded-xl shadow-xl w-full max-w-md p-6 relative">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
                    disabled={status === 'parsing' || status === 'uploading'}
                >
                    <X className="w-5 h-5" />
                </button>

                <h2 className="text-xl font-bold mb-6">Upload New Run</h2>

                {status === 'idle' && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Test Name</label>
                            <input
                                type="text"
                                value={testName}
                                onChange={(e) => setTestName(e.target.value)}
                                className="w-full bg-background border rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary focus:outline-none"
                                placeholder="e.g., Load Test 500 Users"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium mb-1">JTL File</label>
                            <div className="border-2 border-dashed rounded-lg p-6 text-center hover:bg-muted/50 transition-colors relative">
                                <input
                                    type="file"
                                    accept=".jtl,.csv"
                                    onChange={handleFileChange}
                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                />
                                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                                    <Upload className="w-8 h-8" />
                                    <span className="text-sm">{file ? file.name : 'Click or Drag JTL file here'}</span>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={startUpload}
                            disabled={!file || !testName}
                            className="w-full bg-primary text-primary-foreground py-2 rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
                        >
                            Start Upload
                        </button>
                    </div>
                )}

                {(status === 'parsing' || status === 'uploading') && (
                    <div className="text-center py-8">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                        <h3 className="font-semibold mb-2">
                            {status === 'parsing' ? 'Parsing JTL File...' : 'Uploading Data...'}
                        </h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            {status === 'uploading'
                                ? `${stats.uploadedRows.toLocaleString()} / ${stats.totalRows.toLocaleString()} rows`
                                : 'Please wait...'}
                        </p>
                        <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                            <div
                                className="bg-primary h-full transition-all duration-300"
                                style={{ width: `${progress}%` }}
                            ></div>
                        </div>
                    </div>
                )}

                {status === 'complete' && (
                    <div className="text-center py-8 text-green-600 dark:text-green-400">
                        <CheckCircle className="w-16 h-16 mx-auto mb-4" />
                        <h3 className="text-xl font-bold mb-2">Upload Complete!</h3>
                        <p className="text-sm">Redirecting...</p>
                    </div>
                )}

                {status === 'error' && (
                    <div className="text-center py-8 text-red-600 dark:text-red-400">
                        <AlertCircle className="w-16 h-16 mx-auto mb-4" />
                        <h3 className="text-xl font-bold mb-2">Upload Failed</h3>
                        <p className="text-sm mb-6">{errorMsg}</p>
                        <button
                            onClick={() => setStatus('idle')}
                            className="bg-secondary text-secondary-foreground px-4 py-2 rounded-lg text-sm font-medium"
                        >
                            Try Again
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

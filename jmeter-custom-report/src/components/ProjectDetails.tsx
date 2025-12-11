import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api, type Run } from '../services/api';
import { ArrowLeft, Play, Calendar, Users, Clock, Trash2 } from 'lucide-react';
import { NewRunModal } from './NewRunModal';

export function ProjectDetails() {
    const { projectId } = useParams<{ projectId: string }>();
    const [runs, setRuns] = useState<Run[]>([]);
    const [loading, setLoading] = useState(true);
    const [showUploadModal, setShowUploadModal] = useState(false);

    useEffect(() => {
        if (projectId) {
            loadRuns(projectId);
        }
    }, [projectId]);

    const loadRuns = async (id: string) => {
        try {
            const data = await api.fetchRuns(id);
            setRuns(data);
        } catch (error) {
            console.error('Error loading runs:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteRun = async (e: React.MouseEvent, runId: string) => {
        e.preventDefault(); // Prevent link navigation
        if (!confirm('Are you sure you want to delete this run? This action cannot be undone.')) return;

        try {
            if (projectId) {
                await api.deleteRun(projectId, runId);
                setRuns(runs.filter(r => r.run_id !== runId));
            }
        } catch (error) {
            console.error('Error deleting run:', error);
            alert('Failed to delete run');
        }
    };

    if (!projectId) return <div>Invalid Project ID</div>;

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-6xl mx-auto">
                <header className="mb-8">
                    <Link
                        to="/"
                        className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-4 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Projects
                    </Link>
                    <div className="flex justify-between items-end">
                        <div>
                            <h1 className="text-3xl font-bold capitalize mb-2">{projectId}</h1>
                            <p className="text-muted-foreground">Project Overview</p>
                        </div>
                        <div className="flex gap-3">
                            <Link
                                to={`/projects/${projectId}/compare`}
                                className="bg-secondary text-secondary-foreground px-4 py-2 rounded-lg font-medium hover:bg-secondary/90 transition-colors flex items-center gap-2"
                            >
                                <ArrowLeft className="w-4 h-4 rotate-180" /> {/* Reusing ArrowLeft for icon */}
                                Compare Runs
                            </Link>
                            <button
                                className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-medium hover:bg-primary/90 transition-colors flex items-center gap-2"
                                onClick={() => setShowUploadModal(true)}
                            >
                                <Play className="w-4 h-4" />
                                New Run
                            </button>
                        </div>
                    </div>
                </header>

                {loading ? (
                    <div className="flex justify-center p-12">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                ) : runs.length === 0 ? (
                    <div className="text-center p-12 border-2 border-dashed rounded-xl text-muted-foreground bg-card">
                        No runs found for this project.
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {runs.map((run) => (
                            <Link
                                key={run.run_id}
                                to={`/projects/${projectId}/runs/${run.run_id}`}
                                className="block group"
                            >
                                <div className="flex items-center justify-between bg-card border rounded-lg p-6 hover:shadow-md transition-all group-hover:border-primary/50">
                                    <div className="flex-grow">
                                        <div className="flex justify-between items-start mb-4">
                                            <div>
                                                <h3 className="text-xl font-semibold mb-1 group-hover:text-primary transition-colors">{run.testName || 'Untitled Test'}</h3>
                                                <p className="text-sm text-muted-foreground font-mono">{run.run_id}</p>
                                            </div>
                                            <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium dark:bg-green-900/30 dark:text-green-400">
                                                Completed
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                            <div className="flex items-center gap-1">
                                                <Calendar className="w-4 h-4" />
                                                {run.timestamp ? new Date(run.timestamp).toLocaleDateString() : 'N/A'}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Clock className="w-4 h-4" />
                                                {run.duration ? `${(run.duration / 60).toFixed(1)}m` : 'N/A'}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Users className="w-4 h-4" />
                                                {run.users || 'N/A'} Users
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        onClick={(e) => handleDeleteRun(e, run.run_id)}
                                        className="text-muted-foreground hover:text-red-500 transition-colors p-2 opacity-0 group-hover:opacity-100"
                                        title="Delete Run"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}

                {showUploadModal && (
                    <NewRunModal
                        projectId={projectId}
                        onClose={() => setShowUploadModal(false)}
                        onSuccess={() => loadRuns(projectId)}
                    />
                )}
            </div>
        </div>
    );
}

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, type Project } from '../services/api';
import { Plus, Server, ArrowRight, Trash2, Sun, Moon } from 'lucide-react';

interface LandingPageProps {
    isDarkMode: boolean;
    toggleTheme: () => void;
}

export function LandingPage({ isDarkMode, toggleTheme }: LandingPageProps) {
    const [projects, setProjects] = useState<Project[]>([]);
    const [newProjectName, setNewProjectName] = useState('');
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        loadProjects();
    }, []);

    const loadProjects = async () => {
        try {
            const data = await api.fetchProjects();
            setProjects(data);
        } catch (error) {
            console.error('Error loading projects:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newProjectName.trim()) return;

        setCreating(true);
        try {
            const project = await api.createProject(newProjectName);
            setProjects([...projects, project]);
            setNewProjectName('');
        } catch (error) {
            console.error('Error creating project:', error);
        } finally {
            setCreating(false);
        }
    };

    const handleDeleteProject = async (e: React.MouseEvent, projectId: string) => {
        e.preventDefault(); // Prevent link navigation
        if (!confirm('Are you sure you want to delete this project? This action cannot be undone.')) return;

        try {
            await api.deleteProject(projectId);
            setProjects(projects.filter(p => p.id !== projectId));
        } catch (error) {
            console.error('Error deleting project:', error);
            alert('Failed to delete project');
        }
    };

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-4xl mx-auto">
                <header className="flex justify-between items-center mb-12">
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
                        JMeter Custom Report Dashboard - QB PTCoE
                    </h1>
                    <div className="flex items-center gap-4">
                        <button
                            onClick={toggleTheme}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        >
                            {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                        </button>
                        <Link
                            to="/viewer"
                            className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors flex items-center gap-2"
                        >
                            Legacy Viewer <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </header>

                <div className="grid gap-8">
                    <section className="bg-card border rounded-xl p-6 shadow-sm">
                        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                            <Plus className="w-5 h-5" />
                            New Project
                        </h2>
                        <form onSubmit={handleCreateProject} className="flex gap-4">
                            <input
                                type="text"
                                value={newProjectName}
                                onChange={(e) => setNewProjectName(e.target.value)}
                                placeholder="Enter project name..."
                                className="flex-1 bg-background border rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary focus:outline-none"
                            />
                            <button
                                type="submit"
                                disabled={creating || !newProjectName.trim()}
                                className="bg-primary text-primary-foreground px-6 py-2 rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
                            >
                                {creating ? 'Creating...' : 'Create Project'}
                            </button>
                        </form>
                    </section>

                    <section>
                        <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                            <Server className="w-5 h-5" />
                            Your Projects
                        </h2>
                        {loading ? (
                            <div className="flex justify-center p-12">
                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                            </div>
                        ) : projects.length === 0 ? (
                            <div className="text-center p-12 border-2 border-dashed rounded-xl text-muted-foreground">
                                No projects found. Create one to get started.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {projects.map((project) => (
                                    <Link
                                        key={project.id}
                                        to={`/projects/${project.id}`}
                                        className="block group"
                                    >
                                        <div className="bg-card border rounded-xl p-6 hover:shadow-md transition-all hover:border-primary/50 h-full">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h3 className="text-lg font-semibold mb-2 group-hover:text-primary transition-colors">
                                                        {project.name}
                                                    </h3>
                                                    <p className="text-sm text-muted-foreground">
                                                        ID: {project.id}
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={(e) => handleDeleteProject(e, project.id)}
                                                    className="text-muted-foreground hover:text-red-500 transition-colors p-1"
                                                    title="Delete Project"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </div >
        </div >
    );
}

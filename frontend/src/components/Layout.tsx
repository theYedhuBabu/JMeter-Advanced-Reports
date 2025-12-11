import React from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, Clock, Activity, BarChart2, AlertOctagon, Moon, Sun, Upload, ArrowLeft } from 'lucide-react';
import { cn } from '../lib/utils';

interface LayoutProps {
    children: React.ReactNode;
    currentSection: string;
    onSectionChange: (section: string) => void;
    darkMode: boolean;
    toggleDarkMode: () => void;
    fileName?: string;
    onNewFile: () => void;
    backLink?: string;
    backLabel?: string;
}

const SECTIONS = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'over-time', label: 'Over Time', icon: Clock },
    { id: 'throughput', label: 'Throughput', icon: Activity },
    { id: 'response-times', label: 'Response Times', icon: BarChart2 },
    { id: 'errors', label: 'Errors', icon: AlertOctagon },
];

export const Layout: React.FC<LayoutProps> = ({
    children,
    currentSection,
    onSectionChange,
    darkMode,
    toggleDarkMode,
    fileName,
    onNewFile,
    backLink,
    backLabel
}) => {
    return (
        <div className="min-h-screen bg-background text-foreground flex">
            {/* Sidebar */}
            <aside className="w-64 border-r bg-card flex flex-col sticky top-0 h-screen">
                <div className="p-6 border-b">
                    {backLink && (
                        <Link to={backLink} className="flex items-center text-sm text-muted-foreground hover:text-primary mb-4 transition-colors">
                            <ArrowLeft className="w-4 h-4 mr-2" />
                            {backLabel || 'Back'}
                        </Link>
                    )}
                    <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
                        JMeter Analytics -
                    </h1>
                    {fileName && (
                        <p className="text-xs text-muted-foreground mt-2 truncate" title={fileName}>
                            {fileName}
                        </p>
                    )}
                </div>

                <nav className="flex-1 p-4 space-y-2">
                    {SECTIONS.map((section) => {
                        const Icon = section.icon;
                        return (
                            <button
                                key={section.id}
                                onClick={() => onSectionChange(section.id)}
                                className={cn(
                                    "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                                    currentSection === section.id
                                        ? "bg-primary/10 text-primary"
                                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                            >
                                <Icon className="w-5 h-5" />
                                {section.label}
                            </button>
                        );
                    })}
                </nav>

                <div className="p-4 border-t space-y-2">
                    <button
                        onClick={onNewFile}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                        <Upload className="w-5 h-5" />
                        Upload New File
                    </button>
                    <button
                        onClick={toggleDarkMode}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                        {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                        {darkMode ? 'Light Mode' : 'Dark Mode'}
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-auto">
                <div className="p-8 max-w-[1600px] mx-auto">
                    {children}
                </div>
            </main>
        </div>
    );
};

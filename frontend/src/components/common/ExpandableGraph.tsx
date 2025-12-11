import { useState, useRef, useEffect } from 'react';
import { Maximize2, X, ZoomIn, ZoomOut, Download, Copy } from 'lucide-react';
import html2canvas from 'html2canvas';
import { cn } from '../../lib/utils';

interface ExpandableGraphProps {
    title: string;
    children: React.ReactNode; // The graph component itself
    timezone?: string;
    onTimezoneChange?: (tz: string) => void;
    granularity?: number;
    onGranularityChange?: (g: number) => void;
    className?: string;
}

export function ExpandableGraph({
    title,
    children,
    timezone,
    onTimezoneChange,
    granularity,
    onGranularityChange,
    className
}: ExpandableGraphProps) {
    const [isExpanded, setIsExpanded] = useState(false);
    const [zoomLevel, setZoomLevel] = useState(100); // Percentage
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const collapsedGraphRef = useRef<HTMLDivElement>(null);

    // Reset zoom when closing
    useEffect(() => {
        if (!isExpanded) {
            setZoomLevel(100);
        }
    }, [isExpanded]);

    const handleZoomIn = () => {
        setZoomLevel(prev => Math.min(prev + 50, 500)); // Max 500%
    };

    const handleZoomOut = () => {
        setZoomLevel(prev => Math.max(prev - 50, 100)); // Min 100%
    };

    const captureGraph = async () => {
        const element = isExpanded ? scrollContainerRef.current : collapsedGraphRef.current;
        if (!element) return null;

        // For expanded view, we might want to capture the inner content div to avoid scrollbars
        const target = isExpanded ? (element.firstChild as HTMLElement) || element : element;

        const isDark = document.documentElement.classList.contains('dark');
        const backgroundColor = isDark ? '#020817' : '#ffffff';

        return await html2canvas(target, {
            backgroundColor,
            scale: 2,
            ignoreElements: (el) => el.tagName === 'BUTTON' // Optional: ignore buttons if they are inside the capture area
        });
    };

    const handleDownload = async () => {
        try {
            const canvas = await captureGraph();
            if (!canvas) return;

            const link = document.createElement('a');
            link.download = `${title.toLowerCase().replace(/\s+/g, '_')}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (error) {
            console.error('Error downloading graph:', error);
            alert('Failed to download graph.');
        }
    };

    const handleCopy = async () => {
        try {
            const canvas = await captureGraph();
            if (!canvas) return;

            canvas.toBlob(blob => {
                if (blob) {
                    navigator.clipboard.write([
                        new ClipboardItem({ 'image/png': blob })
                    ]).then(() => {
                        alert('Graph copied to clipboard!');
                    }).catch(err => {
                        console.error('Failed to copy to clipboard:', err);
                        alert('Failed to copy to clipboard.');
                    });
                }
            }, 'image/png');
        } catch (error) {
            console.error('Error copying graph:', error);
            alert('Failed to copy graph.');
        }
    };

    if (isExpanded) {
        return (
            <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b bg-card shadow-sm">
                    <h2 className="text-xl font-bold">{title}</h2>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-4">
                            {onTimezoneChange && timezone && (
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium whitespace-nowrap">Timezone:</span>
                                    <select
                                        value={timezone}
                                        onChange={(e) => onTimezoneChange(e.target.value)}
                                        className="bg-background border rounded px-2 py-1 text-sm"
                                    >
                                        <option value="Local">Local</option>
                                        <option value="UTC">UTC</option>
                                        <option value="Africa/Johannesburg">SAST</option>
                                        <option value="America/New_York">EST</option>
                                        <option value="America/Los_Angeles">PST</option>
                                        <option value="Europe/London">GMT</option>
                                        <option value="Asia/Tokyo">JST</option>
                                        <option value="Asia/Kolkata">IST</option>
                                    </select>
                                </div>
                            )}
                            {onGranularityChange && granularity && (
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium whitespace-nowrap">Granularity:</span>
                                    <select
                                        value={granularity}
                                        onChange={(e) => onGranularityChange(Number(e.target.value))}
                                        className="bg-background border rounded px-2 py-1 text-sm"
                                    >
                                        <option value={100}>100ms</option>
                                        <option value={500}>500ms</option>
                                        <option value={1000}>1s</option>
                                        <option value={5000}>5s</option>
                                        <option value={10000}>10s</option>
                                        <option value={30000}>30s</option>
                                        <option value={60000}>1m</option>
                                    </select>
                                </div>
                            )}
                        </div>
                        <div className="h-6 w-px bg-border mx-2" />
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleCopy}
                                className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                                title="Copy to Clipboard"
                            >
                                <Copy className="w-5 h-5" />
                            </button>
                            <button
                                onClick={handleDownload}
                                className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                                title="Download as PNG"
                            >
                                <Download className="w-5 h-5" />
                            </button>
                            <div className="h-6 w-px bg-border mx-2" />
                            <button
                                onClick={handleZoomOut}
                                disabled={zoomLevel <= 100}
                                className="p-2 rounded hover:bg-muted disabled:opacity-50"
                                title="Zoom Out"
                            >
                                <ZoomOut className="w-5 h-5" />
                            </button>
                            <span className="text-sm font-mono w-12 text-center">{zoomLevel}%</span>
                            <button
                                onClick={handleZoomIn}
                                disabled={zoomLevel >= 500}
                                className="p-2 rounded hover:bg-muted disabled:opacity-50"
                                title="Zoom In"
                            >
                                <ZoomIn className="w-5 h-5" />
                            </button>
                        </div>
                        <button
                            onClick={() => setIsExpanded(false)}
                            className="p-2 rounded hover:bg-red-100 hover:text-red-600 transition-colors ml-4"
                            title="Close"
                        >
                            <X className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                {/* Graph Container */}
                <div
                    className="flex-1 overflow-auto p-4 bg-background"
                    ref={scrollContainerRef}
                >
                    <div
                        style={{ width: `${zoomLevel}%`, height: '100%', minHeight: '500px' }}
                        className="transition-all duration-300 ease-in-out"
                    >
                        {children}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={cn("bg-card border rounded-xl p-6 shadow-sm flex flex-col h-full", className)}>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">{title}</h3>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleCopy}
                        className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                        title="Copy to Clipboard"
                    >
                        <Copy className="w-4 h-4" />
                    </button>
                    <button
                        onClick={handleDownload}
                        className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                        title="Download as PNG"
                    >
                        <Download className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => setIsExpanded(true)}
                        className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors ml-2"
                        title="Expand Graph"
                    >
                        <Maximize2 className="w-5 h-5" />
                    </button>
                </div>
            </div>
            <div className="w-full h-[400px] min-h-[300px]" ref={collapsedGraphRef}>
                {children}
            </div>
        </div>
    );
}

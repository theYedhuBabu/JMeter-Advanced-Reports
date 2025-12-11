
import React, { useRef } from 'react';
import { Download, Copy } from 'lucide-react';
import html2canvas from 'html2canvas';

interface GraphContainerProps {
    title: string;
    children: React.ReactNode;
    className?: string;
    rightContent?: React.ReactNode; // For extra controls like granularity
}

export const GraphContainer: React.FC<GraphContainerProps> = ({ title, children, className, rightContent }) => {
    const graphRef = useRef<HTMLDivElement>(null);

    const getThemeBackgroundColor = () => {
        const isDark = document.documentElement.classList.contains('dark');
        return isDark ? '#020817' : '#ffffff';
    };

    const handleDownload = async () => {
        if (!graphRef.current) return;
        try {
            const canvas = await html2canvas(graphRef.current, {
                backgroundColor: getThemeBackgroundColor(), // Use explicit background based on theme
                scale: 2 // Improve quality
            });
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
        if (!graphRef.current) return;
        try {
            const canvas = await html2canvas(graphRef.current, {
                backgroundColor: getThemeBackgroundColor(), // Use explicit background based on theme
                scale: 2
            });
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

    return (
        <div className={`bg-card border rounded-lg p-6 shadow-sm ${className || ''}`}>
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold">{title}</h3>
                <div className="flex items-center gap-2">
                    {rightContent}
                    <div className="h-6 w-px bg-border mx-2"></div>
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
                </div>
            </div>
            <div ref={graphRef} className="bg-background p-2 rounded">
                {children}
            </div>
        </div>
    );
};

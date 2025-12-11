import React, { useCallback } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '../lib/utils';

interface FileUploadProps {
    onFileUpload: (file: File) => void;
}

export const FileUpload: React.FC<FileUploadProps> = ({ onFileUpload }) => {
    const handleDrop = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                onFileUpload(e.dataTransfer.files[0]);
            }
        },
        [onFileUpload]
    );

    const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            onFileUpload(e.target.files[0]);
        }
    };

    return (
        <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            className={cn(
                "border-2 border-dashed border-muted-foreground/25 rounded-lg p-12 text-center hover:bg-muted/50 transition-colors cursor-pointer flex flex-col items-center justify-center gap-4 h-[50vh]"
            )}
        >
            <input
                type="file"
                accept=".jtl,.csv"
                className="hidden"
                id="file-upload"
                onChange={handleChange}
                data-testid="file-upload-input"
            />
            <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center gap-2">
                <div className="p-4 bg-primary/10 rounded-full">
                    <Upload className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Upload JTL File</h3>
                <p className="text-muted-foreground">Drag and drop or click to select</p>
            </label>
        </div>
    );
};

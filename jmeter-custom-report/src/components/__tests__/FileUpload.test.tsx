import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FileUpload } from '../FileUpload';

describe('FileUpload Component', () => {
    it('renders upload prompt correctly', () => {
        render(<FileUpload onFileUpload={vi.fn()} />);
        expect(screen.getByText('Upload JTL File')).toBeInTheDocument();
        expect(screen.getByText('Drag and drop or click to select')).toBeInTheDocument();
    });

    it('calls onFileUpload when a file is selected via input', async () => {
        const handleFileUpload = vi.fn();
        render(<FileUpload onFileUpload={handleFileUpload} />);

        const file = new File(['dummy content'], 'test.jtl', { type: 'text/csv' });
        const input = screen.getByTestId('file-upload-input');

        // Use fireEvent for hidden input change
        fireEvent.change(input, { target: { files: [file] } });

        await waitFor(() => {
            expect(handleFileUpload).toHaveBeenCalledWith(file);
        });
    });

    it('calls onFileUpload when a file is dropped', async () => {
        const handleFileUpload = vi.fn();
        render(<FileUpload onFileUpload={handleFileUpload} />);

        const file = new File(['dummy content'], 'drop.jtl', { type: 'text/csv' });
        const dropZone = screen.getByText('Upload JTL File').closest('div'); // Get the wrapper div

        if (!dropZone) throw new Error('Drop zone not found');

        fireEvent.drop(dropZone, {
            dataTransfer: {
                files: [file],
                items: [{ kind: 'file', type: 'text/csv', getAsFile: () => file }],
                types: ['Files']
            }
        });

        await waitFor(() => {
            expect(handleFileUpload).toHaveBeenCalledWith(file);
        });
    });
});

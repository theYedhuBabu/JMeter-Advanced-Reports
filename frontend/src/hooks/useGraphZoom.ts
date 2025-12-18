import { useState } from 'react';

export const useGraphZoom = () => {
    const [refAreaLeft, setRefAreaLeft] = useState<string | number | null>(null);
    const [refAreaRight, setRefAreaRight] = useState<string | number | null>(null);
    const [zoomIndices, setZoomIndices] = useState<{ start: number; end: number } | null>(null);

    const onMouseDown = (e: any) => {
        if (e && e.activeLabel) {
            setRefAreaLeft(e.activeLabel);
        }
    };

    const onMouseMove = (e: any) => {
        if (refAreaLeft && e && e.activeLabel) {
            setRefAreaRight(e.activeLabel);
        }
    };

    const onMouseUp = (data: any[], timeKey: string = 'formattedTime') => {
        if (refAreaLeft && refAreaRight) {
            let left = refAreaLeft;
            let right = refAreaRight;

            // Ensure left is smaller than right based on index in data
            const leftIndex = data.findIndex(d => d[timeKey] === left);
            const rightIndex = data.findIndex(d => d[timeKey] === right);

            if (leftIndex > -1 && rightIndex > -1) {
                const start = Math.min(leftIndex, rightIndex);
                const end = Math.max(leftIndex, rightIndex);

                if (start !== end) {
                    setZoomIndices({ start, end });
                }
            }
        }
        setRefAreaLeft(null);
        setRefAreaRight(null);
    };

    const resetZoom = () => {
        setZoomIndices(null);
        setRefAreaLeft(null);
        setRefAreaRight(null);
    };

    return {
        refAreaLeft,
        refAreaRight,
        zoomIndices,
        onMouseDown,
        onMouseMove,
        onMouseUp,
        resetZoom
    };
};

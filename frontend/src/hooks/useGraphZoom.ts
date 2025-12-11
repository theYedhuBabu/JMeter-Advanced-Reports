import { useState } from 'react';

export const useGraphZoom = () => {
    const [refAreaLeft, setRefAreaLeft] = useState<string | number | null>(null);
    const [refAreaRight, setRefAreaRight] = useState<string | number | null>(null);
    const [zoomDomain, setZoomDomain] = useState<{ x: [number, number] } | null>(null);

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

            if (leftIndex > rightIndex) {
                [left, right] = [right, left];
            }

            if (leftIndex !== rightIndex) {
                // We are zooming by index/category (formattedTime string), so we set the domain to the values
                // But Recharts categorical axis domain works best with indices or the exact string values if they are unique.
                // Since formattedTime might not be unique if granularity is small (though it should be), 
                // it's safer to rely on the data index or just the values if they are unique.
                // However, Recharts XAxis type="category" (default for strings) handles domain as [startVal, endVal].
                setZoomDomain({ x: [left as any, right as any] });
            }
        }
        setRefAreaLeft(null);
        setRefAreaRight(null);
    };

    const resetZoom = () => {
        setZoomDomain(null);
        setRefAreaLeft(null);
        setRefAreaRight(null);
    };

    return {
        refAreaLeft,
        refAreaRight,
        zoomDomain,
        onMouseDown,
        onMouseMove,
        onMouseUp,
        resetZoom
    };
};

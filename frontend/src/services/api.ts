const API_URL = 'http://localhost:3000';

export interface Project {
    id: string;
    name: string;
    bucketId?: string;
}

export interface Run {
    run_id: string;
    timestamp: number;
    testName?: string;
    environment?: string;
    duration?: number;
    users?: number;
    startTime?: number;
    endTime?: number;
}

export const api = {
    async fetchProjects(): Promise<Project[]> {
        const response = await fetch(`${API_URL}/projects`);
        if (!response.ok) throw new Error('Failed to fetch projects');
        return response.json();
    },

    async createProject(name: string): Promise<Project> {
        const response = await fetch(`${API_URL}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
        });
        if (!response.ok) throw new Error('Failed to create project');
        return response.json();
    },

    async fetchRuns(projectId: string): Promise<Run[]> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs`);
        if (!response.ok) throw new Error('Failed to fetch runs');
        return response.json();
    },

    async createRun(projectId: string, metadata: any): Promise<any> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(metadata),
        });
        if (!response.ok) throw new Error('Failed to create run');
        return response.json();
    },

    async fetchRunData(projectId: string, runId: string, start?: number, end?: number): Promise<any[]> {
        let url = `${API_URL}/projects/${projectId}/runs/${runId}/data`;
        if (start !== undefined && end !== undefined) {
            url += `?start=${start}&end=${end}`;
        }
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch run data');
        return response.json();
    },

    async uploadRunData(projectId: string, runId: string, rows: any[]): Promise<any> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}/data`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rows),
        });
        if (!response.ok) throw new Error('Failed to upload data batch');
        return response.json();
    },

    async uploadRunFile(projectId: string, runId: string, file: File): Promise<any> {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}/file`, {
            method: 'POST',
            body: formData,
        });
        if (!response.ok) throw new Error('Failed to upload file');
        return response.json();
    },

    async deleteProject(projectId: string): Promise<void> {
        const response = await fetch(`${API_URL}/projects/${projectId}`, {
            method: 'DELETE',
        });
        if (!response.ok) throw new Error('Failed to delete project');
    },

    async deleteRun(projectId: string, runId: string): Promise<void> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}`, {
            method: 'DELETE',
        });
        if (!response.ok) throw new Error('Failed to delete run');
    },

    async recalculateRun(projectId: string, runId: string): Promise<any> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}/recalculate`, {
            method: 'POST',
        });
        if (!response.ok) throw new Error('Failed to recalculate run metadata');
        return response.json();
    },

    async fetchRunRange(projectId: string, runId: string): Promise<{ startTime: number; endTime: number; duration: number }> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}/range`);
        if (!response.ok) {
            console.warn('Failed to fetch run range, falling back to metadata');
            return { startTime: 0, endTime: 0, duration: 0 };
        }
        return response.json();
    },

    async fetchRunDataInChunks(
        projectId: string,
        runId: string,
        onChunk: (data: any[], progress: number) => void,
        chunkSizeMinutes: number = 1
    ): Promise<void> {
        // 1. Get total time range
        const { startTime, endTime } = await this.fetchRunRange(projectId, runId);
        if (!startTime || !endTime) {
            // Fallback to simple fetch if no range
            const data = await this.fetchRunData(projectId, runId);
            onChunk(data, 100);
            return;
        }

        const duration = endTime - startTime;
        const chunkMs = chunkSizeMinutes * 60 * 1000;
        let currentStart = startTime;

        while (currentStart < endTime) {
            let currentEnd = currentStart + chunkMs;
            if (currentEnd > endTime) currentEnd = endTime;

            // Fetch chunk
            const data = await this.fetchRunData(projectId, runId, currentStart, currentEnd);

            // Calculate progress
            const progress = Math.min(100, Math.round(((currentEnd - startTime) / duration) * 100));

            onChunk(data, progress);

            currentStart = currentEnd;
        }
    }
};

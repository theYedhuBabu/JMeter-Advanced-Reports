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

    async fetchRunData(projectId: string, runId: string): Promise<any[]> {
        const response = await fetch(`${API_URL}/projects/${projectId}/runs/${runId}/data`);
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
    }
};

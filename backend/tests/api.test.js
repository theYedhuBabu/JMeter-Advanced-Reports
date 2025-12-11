const request = require('supertest');
const app = require('../src/index');
const { listProjects, createProjectBucket } = require('../src/influx');

const fs = require('fs');
const path = require('path');

// Mock the influx module
jest.mock('../src/influx', () => ({
    listProjects: jest.fn(),
    createProjectBucket: jest.fn(),
    queryApi: {
        collectRows: jest.fn(),
    },
    client: {
        getWriteApi: jest.fn(() => ({
            writePoint: jest.fn(),
            close: jest.fn(),
        })),
    },
    writeRunData: jest.fn(),
    deleteProjectBucket: jest.fn(),
    deleteRunData: jest.fn(),
}));

describe('API Projects', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('GET /projects should return a list of projects', async () => {
        const mockProjects = [{ id: 'p1', name: 'Project 1' }];
        listProjects.mockResolvedValue(mockProjects);

        const res = await request(app).get('/projects');
        expect(res.statusCode).toEqual(200);
        expect(res.body).toEqual(mockProjects);
    });

    it('POST /projects should create a new project', async () => {
        createProjectBucket.mockResolvedValue();
        const newProject = { name: 'New Project' };

        const res = await request(app).post('/projects').send(newProject);
        expect(res.statusCode).toEqual(201);
        expect(res.body.name).toEqual('New Project');
        expect(createProjectBucket).toHaveBeenCalled();
    });

    it('POST /projects/:id/runs/:runId/file should upload a file', async () => {
        const projectId = 'test-project';
        const runId = 'test-run';

        // Create a temporary file to upload
        const tempFilePath = path.join(__dirname, 'temp.jtl');
        fs.writeFileSync(tempFilePath, 'sample content');

        const res = await request(app)
            .post(`/projects/${projectId}/runs/${runId}/file`)
            .attach('file', tempFilePath);

        // Clean up
        fs.unlinkSync(tempFilePath);
        // Also clean up uploaded file in uploads dir if created (mocked or real)
        // Since we are mocking influx but not fs/multer completely, file might land in uploads.
        // For unit test safety, we might want to clean up uploads/test-project/test-run.jtl logic too.
        // But for now verify response.

        expect(res.statusCode).toEqual(200);
        expect(res.body.message).toEqual('File uploaded successfully');
    });
});


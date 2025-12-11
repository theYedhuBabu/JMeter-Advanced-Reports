#!/bin/bash

echo "Testing POST /projects..."
curl -X POST http://localhost:3000/projects \
  -H "Content-Type: application/json" \
  -d '{"name": "DemoProject"}'
echo -e "\n"

echo "Testing GET /projects..."
curl http://localhost:3000/projects
echo -e "\n"

echo "Testing POST /projects/demoproject/runs..."
curl -X POST http://localhost:3000/projects/demoproject/runs \
  -H "Content-Type: application/json" \
  -d '{"runId": "run-123", "testName": "LoadTest1", "users": 100}'
echo -e "\n"

echo "Testing GET /projects/demoproject/runs..."
curl http://localhost:3000/projects/demoproject/runs
echo -e "\n"

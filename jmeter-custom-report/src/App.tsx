import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LandingPage } from './components/LandingPage';
import { ProjectDetails } from './components/ProjectDetails';
import { RunViewer } from './components/RunViewer';
import { RunAnalysis } from './components/RunAnalysis';
import { CompareRuns } from './components/CompareRuns';

function App() {
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage isDarkMode={isDarkMode} toggleTheme={toggleTheme} />} />
        <Route path="/projects/:projectId" element={<ProjectDetails />} />
        <Route path="/projects/:projectId/runs/:runId" element={<RunAnalysis />} />
        <Route path="/projects/:projectId/compare" element={<CompareRuns />} />
        <Route path="/viewer" element={<RunViewer />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

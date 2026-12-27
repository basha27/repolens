import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ToastProvider } from './components/Toast';
import { ComparePage } from './pages/ComparePage';
import { DocsPage } from './pages/DocsPage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { ReportPage } from './pages/ReportPage';
import { ScanPage } from './pages/ScanPage';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-[#0A1018] text-[#EFECE4]">
            <Header />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/scan" element={<ScanPage />} />
                <Route path="/report/:scanId" element={<ReportPage />} />
                <Route path="/sample-report" element={<ReportPage isSample />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/compare/:scanId1/:scanId2" element={<ComparePage />} />
                <Route path="/docs" element={<DocsPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </ToastProvider>
    </MotionConfig>
  );
}

export default App;

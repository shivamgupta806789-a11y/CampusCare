import React, { useState } from 'react';
import StudentDashboard from './components/StudentDashboard';
import ComplaintForm from './components/ComplaintForm';
import ComplaintTracker from './components/ComplaintTracker';
import {
  generateTrackingId,
  loadComplaints,
  resetDemoComplaints,
  saveComplaints,
} from './utils/storage';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [complaints, setComplaints] = useState(() => loadComplaints());
  const [toast, setToast] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(window.__campusCareToastTimer);
    window.__campusCareToastTimer = window.setTimeout(() => setToast(null), 4500);
  };

  const handleSubmitComplaint = (payload) => {
    const id = generateTrackingId(complaints);
    const now = new Date().toISOString();

    const newComplaint = {
      id,
      ...payload,
      isSample: false,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
      resolutionNote: '',
    };

    const next = [newComplaint, ...complaints];
    const result = saveComplaints(next);
    if (!result.ok) {
      return result;
    }

    setComplaints(next);
    setHighlightedId(id);
    setActiveTab('track');
    showToast(`Complaint ${id} submitted with status Pending.`);
    return { ok: true, id };
  };

  const handleUpdateComplaint = (id, patch) => {
    const next = complaints.map((item) =>
      item.id === id
        ? { ...item, ...patch, updatedAt: new Date().toISOString() }
        : item
    );
    saveComplaints(next);
    setComplaints(next);
    showToast(`Updated complaint ${id}.`);
  };

  const handleDeleteComplaint = (id) => {
    const next = complaints.filter((item) => item.id !== id);
    saveComplaints(next);
    setComplaints(next);
    showToast(`Deleted complaint ${id}.`);
  };

  const handleResetDemo = () => {
    const seeded = resetDemoComplaints();
    setComplaints(seeded);
    setHighlightedId(null);
    showToast('Restored sample demo complaints.');
  };

  const handleInspectComplaint = (id) => {
    setHighlightedId(id);
    setActiveTab('track');
  };

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand brand-btn"
            onClick={() => setActiveTab('dashboard')}
          >
            <div className="brand-mark" aria-hidden="true">CC</div>
            <div>
              <h1>CampusCare</h1>
              <p>Smart Campus Issue Reporting &amp; Resolution</p>
            </div>
          </button>

          <div className="header-right">
            <span className="demo-badge" title="Client-side NLP & localStorage demo persistence">
              Demo Mode • Local Storage
            </span>

            <nav className="tab-nav" aria-label="Primary navigation">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
                onClick={() => setActiveTab('dashboard')}
              >
                Dashboard
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'report' ? 'active' : ''}`}
                onClick={() => setActiveTab('report')}
              >
                + Report Issue
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'track' ? 'active' : ''}`}
                onClick={() => setActiveTab('track')}
              >
                Track ({complaints.length})
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main className="main-content">
        {toast && (
          <div className="toast-banner" role="status">
            <span>{toast}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <StudentDashboard
            complaints={complaints}
            onNavigateReport={() => setActiveTab('report')}
            onNavigateTrack={() => setActiveTab('track')}
            onInspectComplaint={handleInspectComplaint}
          />
        )}

        {activeTab === 'report' && (
          <ComplaintForm onSubmitComplaint={handleSubmitComplaint} />
        )}

        {activeTab === 'track' && (
          <ComplaintTracker
            complaints={complaints}
            highlightedId={highlightedId}
            onUpdateComplaint={handleUpdateComplaint}
            onDeleteComplaint={handleDeleteComplaint}
            onResetDemo={handleResetDemo}
            onNavigateReport={() => setActiveTab('report')}
          />
        )}
      </main>
    </div>
  );
}

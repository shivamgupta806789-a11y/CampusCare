import React, { useMemo } from 'react';

function statusClass(status) {
  switch (status) {
    case 'Pending':
      return 'status-pending';
    case 'Assigned':
      return 'status-assigned';
    case 'In Progress':
      return 'status-progress';
    case 'Resolved':
      return 'status-resolved';
    default:
      return '';
  }
}

export default function StudentDashboard({
  complaints,
  onNavigateReport,
  onNavigateTrack,
  onInspectComplaint,
}) {
  const stats = useMemo(() => {
    const total = complaints.length;
    const pendingStrict = complaints.filter((c) => c.status === 'Pending').length;
    const active = complaints.filter((c) => c.status !== 'Resolved').length;
    const resolved = complaints.filter((c) => c.status === 'Resolved').length;
    const liveCount = complaints.filter((c) => !c.isSample).length;
    const sampleCount = complaints.filter((c) => c.isSample).length;
    return { total, pendingStrict, active, resolved, liveCount, sampleCount };
  }, [complaints]);

  const recentComplaints = useMemo(() => {
    return [...complaints]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);
  }, [complaints]);

  return (
    <div className="dashboard-wrap">
      {/* Hero Welcome Card */}
      <section className="card hero-card">
        <div className="hero-content">
          <span className="eyebrow">Student Maintenance Portal</span>
          <h2>Welcome back to CampusCare</h2>
          <p>
            Report facility issues across classrooms, labs, and hostels with photo evidence.
            Our built-in writing assistant checks for abusive language and formats clear
            maintenance tickets automatically.
          </p>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={onNavigateReport}
          >
            + Report an Issue
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onNavigateTrack}
          >
            Track All Complaints
          </button>
        </div>
      </section>

      {/* Summary KPI Cards */}
      <section className="stats-grid stats-grid-3" aria-label="Complaint summary statistics">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Complaints</span>
            <span className="stat-dot dot-navy" />
          </div>
          <strong className="stat-value">{stats.total}</strong>
          <span className="stat-sub">
            {stats.liveCount} your submission{stats.liveCount === 1 ? '' : 's'} • {stats.sampleCount} sample
          </span>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Pending Complaints</span>
            <span className="stat-dot dot-amber" />
          </div>
          <strong className="stat-value stat-amber">{stats.active}</strong>
          <span className="stat-sub">
            {stats.pendingStrict} awaiting assignment • {stats.active - stats.pendingStrict} active
          </span>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Resolved Complaints</span>
            <span className="stat-dot dot-green" />
          </div>
          <strong className="stat-value stat-green">{stats.resolved}</strong>
          <span className="stat-sub">Completed &amp; verified by campus staff</span>
        </div>
      </section>

      {/* Recent Complaints */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3>Recent Complaints</h3>
            <p className="card-subtitle">
              Latest activity across campus buildings ({stats.liveCount} submitted by you, {stats.sampleCount} sample)
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onNavigateTrack}
          >
            View All in Tracker →
          </button>
        </div>

        {recentComplaints.length === 0 ? (
          <div className="empty-state">
            <p>No complaints logged yet.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onNavigateReport}>
              Report Your First Issue
            </button>
          </div>
        ) : (
          <div className="recent-list">
            {recentComplaints.map((item) => (
              <div key={item.id} className="recent-row">
                <div className="recent-main">
                  <div className="recent-badges">
                    <span className="tracking-id">{item.id}</span>
                    <span className={`badge-origin ${item.isSample ? 'origin-sample' : 'origin-live'}`}>
                      {item.isSample ? 'Sample Data' : 'Your Submission'}
                    </span>
                    <span className="badge-category">{item.category}</span>
                  </div>
                  <h4 className="recent-title">{item.title}</h4>
                  <p className="recent-meta">
                    {item.location} • Submitted{' '}
                    {new Date(item.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                </div>

                <div className="recent-right">
                  <span className={`badge-status ${statusClass(item.status)}`}>
                    {item.status}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onInspectComplaint(item.id)}
                  >
                    View
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

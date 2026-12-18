import React, { useMemo, useState } from 'react';
import { CATEGORIES, STATUS_FLOW } from '../utils/storage';

function formatSubmissionDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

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

export default function ComplaintTracker({
  complaints,
  highlightedId,
  onUpdateComplaint,
  onDeleteComplaint,
  onResetDemo,
  onNavigateReport,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [originFilter, setOriginFilter] = useState('All');
  const [modalPhoto, setModalPhoto] = useState(null);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');

  const stats = useMemo(() => {
    return {
      total: complaints.length,
      pending: complaints.filter((c) => c.status === 'Pending').length,
      assigned: complaints.filter((c) => c.status === 'Assigned').length,
      inProgress: complaints.filter((c) => c.status === 'In Progress').length,
      resolved: complaints.filter((c) => c.status === 'Resolved').length,
    };
  }, [complaints]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (originFilter === 'Live' && c.isSample) return false;
      if (originFilter === 'Sample' && !c.isSample) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [complaints, search, statusFilter, categoryFilter, originFilter]);

  const startEditingNote = (complaint) => {
    setEditingNoteId(complaint.id);
    setNoteDraft(complaint.resolutionNote || '');
  };

  const saveNote = (id) => {
    onUpdateComplaint(id, { resolutionNote: noteDraft.trim() });
    setEditingNoteId(null);
  };

  return (
    <div className="tracker-wrap">
      <div className="tracker-header-row">
        <div>
          <h2>Complaint Tracking</h2>
          <p className="card-subtitle">
            Track live submissions alongside clearly labeled sample campus tickets.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onNavigateReport}>
          + Report an Issue
        </button>
      </div>

      {/* 4-Status Summary Strip */}
      <div className="stats-grid stats-grid-4">
        <div className="stat-card">
          <span className="stat-label">Pending</span>
          <strong className="stat-value stat-amber">{stats.pending}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Assigned</span>
          <strong className="stat-value stat-navy">{stats.assigned}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">In Progress</span>
          <strong className="stat-value stat-teal">{stats.inProgress}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Resolved</span>
          <strong className="stat-value stat-green">{stats.resolved}</strong>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card filter-bar">
        <input
          type="search"
          className="search-input"
          placeholder="Search by Complaint ID (e.g. CC-2026-101), title, location, or keyword..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="filter-controls">
          <select
            aria-label="Filter by origin"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
          >
            <option value="All">All Entries</option>
            <option value="Live">Your Submissions Only</option>
            <option value="Sample">Sample Data Only</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            {STATUS_FLOW.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onResetDemo}
          >
            Reset Demo Data
          </button>
        </div>
      </div>

      {/* Complaint Cards */}
      {filtered.length === 0 ? (
        <div className="card empty-state">
          <p>No complaints match your current filters.</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSearch('');
              setStatusFilter('All');
              setCategoryFilter('All');
              setOriginFilter('All');
            }}
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="complaints-list">
          {filtered.map((item) => {
            const isHighlighted = highlightedId === item.id;
            const currentStepIdx = STATUS_FLOW.indexOf(item.status);

            return (
              <article
                key={item.id}
                className={`card complaint-card ${isHighlighted ? 'highlighted-card' : ''}`}
              >
                <div className="complaint-top">
                  <div className="complaint-id-row">
                    <span className="tracking-id">{item.id}</span>
                    <span className={`badge-origin ${item.isSample ? 'origin-sample' : 'origin-live'}`}>
                      {item.isSample ? 'Sample Data' : 'Your Submission'}
                    </span>
                    <span className="badge-category">{item.category}</span>
                    <span className={`badge-status ${statusClass(item.status)}`}>
                      {item.status}
                    </span>
                    {item.wasRewritten && (
                      <span className="badge-tag">
                        {item.aiSource === 'gemini' ? 'Gemini AI Rewrite' : 'Fallback Rewrite'}
                      </span>
                    )}
                    {item.wasModerated && (
                      <span className="badge-moderated">
                        Moderated ({item.moderatedCount || 1} term
                        {(item.moderatedCount || 1) > 1 ? 's' : ''} sanitized)
                      </span>
                    )}
                  </div>
                  <span className="timestamp">
                    Submitted: {formatSubmissionDate(item.createdAt)}
                  </span>
                </div>

                <div className="complaint-body">
                  {item.photoDataUrl ? (
                    <button
                      type="button"
                      className="thumb-button"
                      onClick={() =>
                        setModalPhoto({
                          src: item.photoDataUrl,
                          title: `${item.id} — ${item.title}`,
                        })
                      }
                      title="Click to enlarge photograph"
                    >
                      <img
                        src={item.photoDataUrl}
                        alt={`Evidence for ${item.id}`}
                        className="complaint-thumb"
                      />
                    </button>
                  ) : (
                    <div className="no-photo-box" aria-label="No photograph attached">
                      <span>No Photo</span>
                    </div>
                  )}

                  <div className="complaint-content">
                    <h3>{item.title}</h3>
                    <p className="complaint-meta">Location: {item.location}</p>
                    <p className="complaint-desc">{item.description}</p>

                    {item.wasModerated && (
                      <p className="audit-safe-note">
                        Sanitized locally before submission (categories:{' '}
                        {item.moderatedCategories?.join(', ') || 'inappropriate language'}). Raw
                        unfiltered text was not stored.
                      </p>
                    )}
                  </div>
                </div>

                <div className="complaint-footer">
                  <div className="stepper" aria-label="Complaint status progress">
                    {STATUS_FLOW.map((step, idx) => (
                      <div
                        key={step}
                        className={`step-item ${idx <= currentStepIdx ? 'done' : ''}`}
                      >
                        <span className="step-dot" />
                        <span className="step-label">{step}</span>
                      </div>
                    ))}
                  </div>

                  <div className="admin-controls">
                    <label className="inline-label">
                      Update Status:
                      <select
                        value={item.status}
                        onChange={(e) =>
                          onUpdateComplaint(item.id, { status: e.target.value })
                        }
                      >
                        {STATUS_FLOW.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startEditingNote(item)}
                    >
                      {item.resolutionNote ? 'Edit Note' : 'Add Note'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => onDeleteComplaint(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {editingNoteId === item.id ? (
                  <div className="note-editor">
                    <input
                      type="text"
                      placeholder="Enter campus staff assignment or resolution note..."
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => saveNote(item.id)}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingNoteId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : item.resolutionNote ? (
                  <div className="resolution-note">
                    <strong>Campus Update:</strong> {item.resolutionNote}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {modalPhoto && (
        <div
          className="modal-backdrop"
          onClick={() => setModalPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label={modalPhoto.title}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{modalPhoto.title}</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalPhoto(null)}
              >
                Close
              </button>
            </div>
            <img src={modalPhoto.src} alt={modalPhoto.title} className="modal-image" />
          </div>
        </div>
      )}
    </div>
  );
}

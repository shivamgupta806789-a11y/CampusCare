import React, { useMemo, useRef, useState } from 'react';
import { CATEGORIES, compressImageToDataUrl } from '../utils/storage';
import {
  detectAndRemoveAbuse,
  moderateComplaint,
} from '../utils/moderationAndRewrite';
import {
  processComplaintWithAI,
  runLocalModerationCheck,
} from '../services/aiService';

const SAMPLE_PRESETS = {
  informal: {
    label: 'Sample: Informal',
    title: 'Classroom ceiling fan not working',
    category: 'Electrical',
    building: 'Academic Block A',
    floor: '2nd Floor',
    room: 'Room 204',
    rawText:
      'The classroom fan is not working. This is so annoying. Nobody ever fixes anything.',
  },
  abusive: {
    label: 'Sample: Abusive',
    title: 'Leaking washroom tap and wet floor',
    category: 'Plumbing',
    building: 'Hostel Block C',
    floor: '3rd Floor',
    room: 'Washroom 3B',
    rawText:
      'what the hell is wrong with the stupid maintenance team?! the washroom tap is leaking badly and the floor is always wet. fix this garbage or i will ruin this place!',
  },
};

export default function ComplaintForm({ onSubmitComplaint }) {
  const fileInputRef = useRef(null);
  const descriptionRef = useRef(null);
  const improvedRef = useRef(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [room, setRoom] = useState('');
  const [rawText, setRawText] = useState('');
  const [tone, setTone] = useState('professional');

  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Ephemeral session-only AI Assistant state (never persisted to localStorage)
  const [sessionOriginal, setSessionOriginal] = useState('');
  const [moderationResult, setModerationResult] = useState(null);
  const [aiResponse, setAiResponse] = useState(null);
  const [improvedDraft, setImprovedDraft] = useState('');
  const [isEditingManually, setIsEditingManually] = useState(false);
  const [acceptedImproved, setAcceptedImproved] = useState(false);
  const [variationIndex, setVariationIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [submitError, setSubmitError] = useState('');

  // Track cumulative moderation metadata safely (counts & categories only, never raw text)
  const [sessionModerationMeta, setSessionModerationMeta] = useState({
    wasModerated: false,
    moderatedCount: 0,
    moderatedCategories: [],
  });

  const liveModeration = useMemo(() => detectAndRemoveAbuse(rawText), [rawText]);

  const combinedLocation = useMemo(() => {
    return [building.trim(), floor.trim(), room.trim()].filter(Boolean).join(', ');
  }, [building, floor, room]);

  const mergeModerationMeta = (mod) => {
    if (!mod?.hadModerationAction) return;
    setSessionModerationMeta((prev) => ({
      wasModerated: true,
      moderatedCount: Math.max(prev.moderatedCount, mod.flaggedCount || 0),
      moderatedCategories: Array.from(
        new Set([...prev.moderatedCategories, ...(mod.detectedCategories || [])])
      ),
    }));
  };

  const handlePhotoFile = async (file) => {
    setPhotoError('');
    try {
      const processed = await compressImageToDataUrl(file);
      setPhoto({ ...processed, name: file.name });
    } catch (err) {
      setPhotoError(err.message || 'Could not process selected image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handlePhotoFile(file);
  };

  const handleRemovePhoto = () => {
    setPhoto(null);
    setPhotoError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSample = (presetKey) => {
    const preset = SAMPLE_PRESETS[presetKey];
    if (!preset) return;
    setTitle(preset.title);
    setCategory(preset.category);
    setBuilding(preset.building);
    setFloor(preset.floor);
    setRoom(preset.room);
    setRawText(preset.rawText);
    setSessionOriginal('');
    setModerationResult(null);
    setAiResponse(null);
    setImprovedDraft('');
    setIsEditingManually(false);
    setAcceptedImproved(false);
    setVariationIndex(0);
    setAssistantError('');
    setSubmitError('');
    setSessionModerationMeta({
      wasModerated: false,
      moderatedCount: 0,
      moderatedCategories: [],
    });
  };

  const handleCheckDescription = () => {
    setAssistantError('');
    setSubmitError('');
    const result = runLocalModerationCheck(
      rawText,
      { building, floor, room },
      category
    );

    if (result.moderation.isEmpty) {
      setModerationResult(result.moderation);
      setSessionOriginal(rawText);
      setAssistantError(
        result.moderation.hadModerationAction
          ? 'All entered text was flagged as inappropriate/abusive and removed locally. Please describe the issue factually.'
          : 'Please enter a complaint description first before checking.'
      );
      return;
    }

    mergeModerationMeta(result.moderation);
    setSessionOriginal(rawText);
    setModerationResult(result.moderation);
    setAiResponse((prev) => ({
      ...(prev || {}),
      suggestedCategory: result.suggestedCategory,
      clarityFeedback: result.clarityFeedback,
      source: prev?.source || null,
      sourceLabel: prev?.sourceLabel || null,
    }));
  };

  const executeRewrite = async (nextTone = tone, nextVariation = 0) => {
    setAssistantError('');
    setSubmitError('');
    setIsProcessing(true);

    try {
      const result = await processComplaintWithAI({
        rawText,
        selectedCategory: category,
        location: combinedLocation,
        locationDetails: { building, floor, room },
        tone: nextTone,
        variationIndex: nextVariation,
      });

      setSessionOriginal(rawText);
      setModerationResult(result.moderation);
      mergeModerationMeta(result.moderation);

      if (!result.ok) {
        setAssistantError(result.error || 'Could not generate rewrite.');
        setAiResponse(null);
        setImprovedDraft('');
        return;
      }

      setAiResponse(result);
      setImprovedDraft(result.improvedText);
      setAcceptedImproved(false);
      setIsEditingManually(false);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRewriteComplaint = () => {
    setVariationIndex(0);
    executeRewrite(tone, 0);
  };

  const handleRegenerateSuggestion = () => {
    const nextIdx = variationIndex + 1;
    setVariationIndex(nextIdx);
    executeRewrite(tone, nextIdx);
  };

  const handleToneChange = (nextTone) => {
    setTone(nextTone);
    if (improvedDraft && rawText.trim()) {
      executeRewrite(nextTone, variationIndex);
    }
  };

  const handleAcceptSuggestion = () => {
    if (!improvedDraft.trim()) return;
    // Always re-run local moderation before applying edited improved text
    const sanitized = moderateComplaint(improvedDraft);
    mergeModerationMeta(sanitized);

    if (sanitized.isEmpty) {
      setAssistantError('Improved description cannot be empty or abusive.');
      return;
    }

    setRawText(sanitized.sanitizedText);
    if (!title.trim() && aiResponse?.suggestedTitle) {
      setTitle(aiResponse.suggestedTitle);
    }
    setAcceptedImproved(true);
    setIsEditingManually(false);
  };

  const handleEditManually = () => {
    setIsEditingManually(true);
    setAcceptedImproved(false);
    if (improvedDraft && improvedRef.current) {
      improvedRef.current.focus();
    } else if (descriptionRef.current) {
      descriptionRef.current.focus();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!title.trim()) {
      setSubmitError('Please enter a complaint title.');
      return;
    }

    if (!building.trim()) {
      setSubmitError('Please enter at least the Building name in Location.');
      return;
    }

    // Mandatory final local moderation prior to saving; never store raw abusive text.
    const finalModeration = moderateComplaint(rawText);
    if (finalModeration.isEmpty) {
      setSubmitError(
        finalModeration.hadModerationAction
          ? 'Complaint could not be submitted because only inappropriate/abusive language was found. Please describe the issue respectfully.'
          : 'Please enter a valid description of the campus issue.'
      );
      return;
    }

    const combinedCategories = Array.from(
      new Set([
        ...sessionModerationMeta.moderatedCategories,
        ...(finalModeration.detectedCategories || []),
      ])
    );
    const totalModCount = Math.max(
      sessionModerationMeta.moderatedCount,
      finalModeration.flaggedCount || 0
    );

    const saved = onSubmitComplaint({
      title: title.trim(),
      category,
      building: building.trim(),
      floor: floor.trim(),
      room: room.trim(),
      location: combinedLocation,
      description: finalModeration.sanitizedText,
      wasModerated: sessionModerationMeta.wasModerated || finalModeration.hadModerationAction,
      moderatedCount: totalModCount,
      moderatedCategories: combinedCategories,
      wasRewritten: acceptedImproved,
      aiSource: acceptedImproved ? aiResponse?.source || 'fallback' : null,
      photoDataUrl: photo?.dataUrl || null,
      photoName: photo?.name || null,
    });

    if (saved && saved.ok === false) {
      setSubmitError(saved.error || 'Could not save complaint to local storage.');
      return;
    }

    // Clear all ephemeral session data (including sessionOriginal) immediately on submit
    setTitle('');
    setCategory(CATEGORIES[0]);
    setBuilding('');
    setFloor('');
    setRoom('');
    setRawText('');
    setSessionOriginal('');
    setModerationResult(null);
    setAiResponse(null);
    setImprovedDraft('');
    setIsEditingManually(false);
    setAcceptedImproved(false);
    setVariationIndex(0);
    setSessionModerationMeta({
      wasModerated: false,
      moderatedCount: 0,
      moderatedCategories: [],
    });
    handleRemovePhoto();
  };

  return (
    <form className="report-layout" onSubmit={handleSubmit} noValidate>
      {/* Left Column: Report an Issue Form */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Report an Issue</h2>
            <p className="card-subtitle">
              All complaints are checked locally for safety before AI rewriting or submission.
            </p>
          </div>
          <div className="sample-btn-group">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleLoadSample('informal')}
            >
              {SAMPLE_PRESETS.informal.label}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleLoadSample('abusive')}
            >
              {SAMPLE_PRESETS.abusive.label}
            </button>
          </div>
        </div>

        <div className="fields-stack">
          <div className="field">
            <label htmlFor="complaint-title">
              Complaint Title <span className="required">*</span>
            </label>
            <input
              id="complaint-title"
              type="text"
              placeholder="e.g., Ceiling fan not functioning in Room 204"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="complaint-category">
                Category <span className="required">*</span>
              </label>
              <select
                id="complaint-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="location-building">
                Building <span className="required">*</span>
              </label>
              <input
                id="location-building"
                type="text"
                placeholder="e.g., Academic Block A"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
              />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="location-floor">Floor</label>
              <input
                id="location-floor"
                type="text"
                placeholder="e.g., 2nd Floor"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="location-room">Room / Area</label>
              <input
                id="location-room"
                type="text"
                placeholder="e.g., Room 204 or Washroom 3B"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <div className="label-row">
              <label htmlFor="complaint-description">
                Description <span className="required">*</span>
              </label>
              {liveModeration.hadAbuse ? (
                <span className="status-pill pill-warning">
                  {liveModeration.removedCount} term
                  {liveModeration.removedCount > 1 ? 's' : ''} flagged locally
                </span>
              ) : rawText.trim() ? (
                <span className="status-pill pill-clean">Local check clear</span>
              ) : null}
            </div>
            <textarea
              ref={descriptionRef}
              id="complaint-description"
              rows={5}
              placeholder="Describe the campus issue in your own words..."
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setAcceptedImproved(false);
              }}
            />
          </div>

          {/* Visually Obvious Photograph Upload Area */}
          <div className="field">
            <label>Photograph Upload</label>
            <div
              className={`upload-zone ${isDragging ? 'dragging' : ''} ${photo ? 'has-photo' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !photo && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (!photo && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePhotoFile(file);
                }}
              />

              {!photo ? (
                <div className="upload-placeholder">
                  <div className="upload-icon-circle" aria-hidden="true">
                    📷
                  </div>
                  <p className="upload-title">Upload Campus Issue Photograph</p>
                  <p className="upload-subtitle">
                    Drag and drop an image here, or <span className="upload-link">browse files</span>
                  </p>
                  <span className="upload-formats">
                    Supported: JPG, JPEG, PNG, WEBP • Max size: 5 MB
                  </span>
                </div>
              ) : (
                <div className="photo-preview-wrap">
                  <img
                    src={photo.dataUrl}
                    alt="Uploaded campus issue preview"
                    className="photo-preview"
                  />
                  <div className="photo-meta">
                    <div>
                      <strong className="photo-name">{photo.name}</strong>
                      <span className="photo-dims">
                        {photo.width}×{photo.height}px • Original {photo.originalSizeKb} KB → Stored{' '}
                        {photo.approxKb} KB
                      </span>
                    </div>
                    <div className="photo-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                      >
                        Replace Photo
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemovePhoto();
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {photoError && <p className="error-banner">{photoError}</p>}
          </div>
        </div>

        {submitError && <div className="error-banner">{submitError}</div>}

        <div className="submit-bar">
          <span className="submit-guarantee">
            Raw abusive text is never stored or sent to external AI.
          </span>
          <button type="submit" className="btn btn-primary btn-lg">
            Submit Complaint
          </button>
        </div>
      </section>

      {/* Right Column: AI Assistant Panel */}
      <aside className="card assistant-panel" aria-label="AI Assistant Panel">
        <div className="card-header">
          <div>
            <span className="eyebrow">Pre-Filtered AI Validation</span>
            <h2>AI Assistant Panel</h2>
          </div>
          {aiResponse?.source === 'gemini' ? (
            <span className="badge-ai-gemini">Gemini AI Generated</span>
          ) : aiResponse?.source === 'fallback' ? (
            <span className="badge-ai-fallback">Deterministic Fallback</span>
          ) : (
            <span className="badge-local">Local Moderation First</span>
          )}
        </div>

        <p className="assistant-note">
          Complaints are moderated and sanitized locally before any AI processing. If Gemini
          is unconfigured or unavailable, a deterministic rewriter runs locally.
        </p>

        <div className="assistant-controls">
          <div className="assistant-btn-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCheckDescription}
              disabled={isProcessing}
            >
              Check Description
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRewriteComplaint}
              disabled={isProcessing}
            >
              {isProcessing ? 'Processing...' : 'Rewrite Complaint'}
            </button>
          </div>

          <div className="tone-row">
            <span className="tone-label">Rewrite Tone:</span>
            <div className="tone-group" role="group" aria-label="Rewrite tone">
              {['professional', 'urgent', 'concise'].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`tone-btn ${tone === option ? 'active' : ''}`}
                  onClick={() => handleToneChange(option)}
                >
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {assistantError && <div className="error-banner">{assistantError}</div>}

        {!moderationResult && !improvedDraft && !assistantError && (
          <div className="assistant-empty">
            <p>
              Click <strong>Check Description</strong> to inspect moderation and clarity, or{' '}
              <strong>Rewrite Complaint</strong> to generate a professional maintenance request.
            </p>
          </div>
        )}

        {/* C. AI RESPONSE */}
        {moderationResult && (
          <div className="assistant-section">
            <div className="section-title-row">
              <strong>Moderation Result</strong>
              {moderationResult.hadModerationAction ? (
                <span className="badge-removed">
                  Sanitized {moderationResult.flaggedCount} term
                  {moderationResult.flaggedCount > 1 ? 's' : ''}
                </span>
              ) : (
                <span className="badge-ok">No abusive terms flagged</span>
              )}
            </div>

            {moderationResult.hadModerationAction ? (
              <div className="moderation-box">
                <p className="moderation-summary">
                  <strong>Categories detected:</strong>{' '}
                  {moderationResult.detectedCategories.join(', ')}. Abusive/inappropriate terms
                  were stripped locally and will never be sent to AI or stored.
                </p>
                <div className="flagged-chips">
                  {moderationResult.sessionFlaggedTerms.map((term) => (
                    <span key={term} className="chip-flagged">
                      Removed (session only): <s>{term}</s>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="clean-confirm">
                No abusive, insulting, or threatening terms matched the local dictionary.
              </p>
            )}

            <p className="moderation-disclaimer">{moderationResult.disclaimer}</p>
          </div>
        )}

        {/* Suggested Category + Clarity Feedback */}
        {aiResponse && (
          <div className="assistant-section">
            <div className="suggested-cat-row">
              <div>
                <span className="comparison-label">Suggested Category: </span>
                <span className="badge-category">{aiResponse.suggestedCategory}</span>
              </div>
              {aiResponse.suggestedCategory && aiResponse.suggestedCategory !== category && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCategory(aiResponse.suggestedCategory)}
                >
                  Apply "{aiResponse.suggestedCategory}"
                </button>
              )}
            </div>

            {aiResponse.clarityFeedback?.length > 0 && (
              <div className="clarity-block">
                <span className="comparison-label">Clarity Feedback</span>
                <ul className="issues-list">
                  {aiResponse.clarityFeedback.map((item, idx) => (
                    <li key={idx} className="issue-item">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Original (session-only) vs Improved Description + User Controls */}
        {(sessionOriginal || improvedDraft) && (
          <div className="assistant-section comparison-section">
            {sessionOriginal && (
              <div className="comparison-block">
                <div className="section-title-row">
                  <span className="comparison-label">Original Description</span>
                  <span className="hint-text">Current session only • not saved</span>
                </div>
                <p className="original-box">{sessionOriginal}</p>
              </div>
            )}

            {improvedDraft && (
              <>
                <div className="comparison-block">
                  <div className="section-title-row">
                    <label htmlFor="improved-draft" className="comparison-label">
                      Improved Description
                    </label>
                    <span className="source-note">
                      {aiResponse?.source === 'gemini'
                        ? 'Gemini AI'
                        : 'Deterministic Fallback'}
                    </span>
                  </div>

                  {aiResponse?.fallbackReason && (
                    <p className="fallback-reason">{aiResponse.fallbackReason}</p>
                  )}

                  <textarea
                    ref={improvedRef}
                    id="improved-draft"
                    rows={4}
                    className={isEditingManually ? 'editing-highlight' : ''}
                    value={improvedDraft}
                    onChange={(e) => {
                      setImprovedDraft(e.target.value);
                      setAcceptedImproved(false);
                    }}
                  />
                </div>

                {/* D. USER CONTROL */}
                <div className="accept-row">
                  <button
                    type="button"
                    className={`btn ${acceptedImproved ? 'btn-success-soft' : 'btn-primary'}`}
                    onClick={handleAcceptSuggestion}
                  >
                    {acceptedImproved ? 'Suggestion Accepted ✓' : 'Accept Suggestion'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleEditManually}
                  >
                    Edit Manually
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRegenerateSuggestion}
                    disabled={isProcessing}
                  >
                    Regenerate Suggestion
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </aside>
    </form>
  );
}

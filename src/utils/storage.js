const STORAGE_KEY = 'campuscare_complaints_v3';

export const CATEGORIES = [
  'Electrical',
  'Plumbing',
  'Furniture',
  'Cleanliness',
  'Infrastructure',
  'Other',
];

export const STATUS_FLOW = ['Pending', 'Assigned', 'In Progress', 'Resolved'];

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

// Lightweight inline SVG sample evidence thumbnail for demo seed items
function makeSampleThumbnail(label, bgColor, accentColor) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260" viewBox="0 0 400 260">
    <rect width="400" height="260" fill="${bgColor}"/>
    <rect x="20" y="20" width="360" height="220" rx="12" fill="#ffffff" stroke="${accentColor}" stroke-width="3" stroke-dasharray="8 6"/>
    <text x="200" y="118" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#0f2942">${label}</text>
    <text x="200" y="148" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#475569">Sample Campus Photo</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SEED_COMPLAINTS = [
  {
    id: 'CC-2026-101',
    title: 'Flickering corridor ceiling lights near Lab 204',
    category: 'Electrical',
    building: 'Academic Block B',
    floor: '2nd Floor',
    room: 'Corridor / Lab 204',
    location: 'Academic Block B, 2nd Floor, Corridor / Lab 204',
    description:
      'Three overhead LED panels in the corridor near Lab 204 are flickering continuously and one fixture is unlit during evening sessions. Kindly arrange an inspection and repair.',
    wasModerated: false,
    moderatedCount: 0,
    moderatedCategories: [],
    wasRewritten: true,
    aiSource: 'fallback',
    isSample: true,
    status: 'In Progress',
    photoDataUrl: makeSampleThumbnail('Block B Lighting Issue', '#f0fdf4', '#16a34a'),
    photoName: 'sample-corridor-lighting.svg',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    resolutionNote: 'Electrician assigned; driver replacement underway.',
  },
  {
    id: 'CC-2026-102',
    title: 'Leaking drinking water cooler valve',
    category: 'Plumbing',
    building: 'Central Library',
    floor: 'Ground Floor',
    room: 'Main Lobby',
    location: 'Central Library, Ground Floor, Main Lobby',
    description:
      'The drinking water cooler valve in the lobby is leaking, causing water accumulation on the walkway tiles. Maintenance assistance is requested.',
    wasModerated: false,
    moderatedCount: 0,
    moderatedCategories: [],
    wasRewritten: true,
    aiSource: 'fallback',
    isSample: true,
    status: 'Assigned',
    photoDataUrl: makeSampleThumbnail('Library Water Cooler', '#f0f9ff', '#0284c7'),
    photoName: 'sample-water-cooler.svg',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 9).toISOString(),
    resolutionNote: 'Assigned to plumbing technician for morning shift.',
  },
  {
    id: 'CC-2026-103',
    title: 'Broken lecture hall desk hinges in Row 3',
    category: 'Furniture',
    building: 'Engineering Block A',
    floor: '1st Floor',
    room: 'Room 108',
    location: 'Engineering Block A, 1st Floor, Room 108',
    description:
      'Two student desks in the third row of Room 108 have loose writing-pad hinges and wobble during note-taking. Please have campus carpentry inspect and secure the desk brackets.',
    wasModerated: false,
    moderatedCount: 0,
    moderatedCategories: [],
    wasRewritten: false,
    aiSource: null,
    isSample: true,
    status: 'Pending',
    photoDataUrl: null,
    photoName: null,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
    resolutionNote: '',
  },
  {
    id: 'CC-2026-104',
    title: 'Overflowing waste bins behind cafeteria',
    category: 'Cleanliness',
    building: 'Student Center',
    floor: 'Ground Floor',
    room: 'Rear Courtyard',
    location: 'Student Center, Ground Floor, Rear Courtyard',
    description:
      'Both general waste and recycling bins behind the cafeteria are overflowing. Housekeeping and sanitation assistance is requested.',
    wasModerated: false,
    moderatedCount: 0,
    moderatedCategories: [],
    wasRewritten: true,
    aiSource: 'fallback',
    isSample: true,
    status: 'Resolved',
    photoDataUrl: makeSampleThumbnail('Courtyard Waste Bins', '#fefce8', '#ca8a04'),
    photoName: 'sample-courtyard-bins.svg',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 32).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    resolutionNote: 'Bins cleared and courtyard power-washed by housekeeping.',
  },
];

export function loadComplaints() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_COMPLAINTS));
      return SEED_COMPLAINTS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_COMPLAINTS;
  } catch {
    return SEED_COMPLAINTS;
  }
}

export function saveComplaints(complaints) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: 'Browser storage limit reached. Try uploading a smaller photo or deleting old items.',
      details: err?.message,
    };
  }
}

export function resetDemoComplaints() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_COMPLAINTS));
  return SEED_COMPLAINTS;
}

export function generateTrackingId(existingComplaints) {
  const numbers = existingComplaints
    .map((c) => {
      const match = /^CC-2026-(\d+)$/.exec(c.id || '');
      return match ? Number(match[1]) : 100;
    })
    .filter((n) => !Number.isNaN(n));
  const next = (numbers.length ? Math.max(...numbers) : 100) + 1;
  return `CC-2026-${next}`;
}

export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  const nameLower = (file.name || '').toLowerCase();
  const hasValidExt = /\.(jpg|jpeg|png|webp)$/.test(nameLower);
  const hasValidMime = ALLOWED_IMAGE_TYPES.includes(file.type);

  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported format. Please upload a JPG, JPEG, PNG, or WEBP image.',
    };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `Image is too large (${sizeMb} MB). Maximum allowed size is 5 MB.`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Compresses an uploaded image file to a bounded JPEG data URL for reliable localStorage demo persistence.
 */
export function compressImageToDataUrl(file, maxDimension = 960, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const validation = validateImageFile(file);
    if (!validation.valid) {
      reject(new Error(validation.error));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          dataUrl,
          width,
          height,
          originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
          approxKb: Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024)),
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

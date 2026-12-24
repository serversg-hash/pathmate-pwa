import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, default: '', maxlength: 20 },
    passwordHash: { type: String, required: true },
    verified: { type: Boolean, default: false },
    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    otpPurpose: { type: String, default: null }, // 'signup' | 'reset'
    otpAttempts: { type: Number, default: 0 }, // 5 ghalat koshishon par code khatam
    otpLastSentAt: { type: Date, default: null }, // resend cooldown ke liye
    trustedNumber: { type: String, default: '', maxlength: 20 },
    transport: { type: String, default: 'walk', maxlength: 30 },
  },
  { timestamps: true }
);

const reportSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, enum: ['light', 'dark', 'shade', 'sabeel', 'crowd', 'danger'] },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    seed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const shareSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: 'PathMate User' },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true, index: true },
    lastLocation: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
      battery: { type: Number, default: -1 },
      etaMinutes: { type: Number, default: null },
      mode: { type: String, default: 'walk' },
      destination: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

reportSchema.index({ createdAt: -1 });
reportSchema.index({ lat: 1, lng: 1 }); // map area queries
reportSchema.index({ type: 1, createdAt: -1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const ReportPin = mongoose.models.ReportPin || mongoose.model('ReportPin', reportSchema);
shareSchema.index({ owner: 1, active: 1, expiresAt: 1 }); // apni sessions / board lookup
// code unique index + expiresAt index schema mein pehle se hain (cleanup query ke liye).
export const ShareSession = mongoose.models.ShareSession || mongoose.model('ShareSession', shareSchema);

export const SEED_PINS = [
  ['light', 'Streetlights working - University Road', 24.918, 67.085],
  ['light', 'Lit main road - Rashid Minhas Rd', 24.913, 67.075],
  ['light', 'Lit - Shahrah-e-Pakistan', 24.92, 67.06],
  ['light', 'Lit - Nazimabad No.1 main', 24.915, 67.04],
  ['dark', 'Dark side street - Gulshan Blk 13', 24.921, 67.08],
  ['dark', 'Dark lane - Federal B Area', 24.925, 67.065],
  ['dark', 'Streetlights broken - Nazimabad', 24.918, 67.045],
  ['dark', 'Dark underpass approach', 24.91, 67.055],
  ['shade', 'Tree shade - University Road', 24.917, 67.082],
  ['shade', 'Shaded walkway - Gulshan', 24.919, 67.072],
  ['shade', 'Building shade - Nazimabad', 24.916, 67.042],
  ['sabeel', 'Sabeel - free water, Gulshan Chowrangi', 24.914, 67.078],
  ['sabeel', 'Sabeel - Nazimabad No.2', 24.917, 67.038],
  ['crowd', 'Busy bazaar - Gulshan', 24.9155, 67.0805],
  ['crowd', 'Crowded bus stop - Nazimabad', 24.9145, 67.041],
  ['crowd', 'Moderate crowd - FB Area market', 24.923, 67.062],
  ['danger', 'Open gutter reported - Gulshan', 24.9205, 67.076],
  ['danger', 'Hanging wires - Federal B Area', 24.924, 67.058],
  ['danger', 'Broken footpath - Nazimabad', 24.9135, 67.044],
].map(([type, label, lat, lng]) => ({ type, label, lat, lng, seed: true }));

const journeySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    shareCode: { type: String, default: '', uppercase: true },
    destination: { type: String, default: '' },
    destLat: { type: Number, min: -90, max: 90 },
    destLng: { type: Number, min: -180, max: 180 },
    mode: { type: String, default: 'walk' },
    dayNight: { type: String, default: 'night' },
    routeType: { type: String, default: 'recommended' },
    distanceMeters: Number,
    etaMinutes: Number,
    remainingMeters: Number,
    status: { type: String, default: 'active', enum: ['active', 'reached', 'ended', 'sos'] },
    lastLat: { type: Number, min: -90, max: 90 },
    lastLng: { type: Number, min: -180, max: 180 },
    battery: { type: Number, default: -1 },
    startedAt: { type: Date, default: Date.now },
    reachedAt: { type: Date, default: null },
    sosAt: { type: Date, default: null },
  },
  { timestamps: true }
);
journeySchema.index({ owner: 1, status: 1, createdAt: -1 }); // active journey lookup
journeySchema.index({ shareCode: 1, createdAt: -1 }); // public live link par journey status
export const Journey = mongoose.models.Journey || mongoose.model('Journey', journeySchema);

// Family Circle — ek public code, poori family ek board par.
// Member ki location uski ShareSession se aati hai (shareCode), taake
// maujooda location pipeline (/api/family/location) hi reuse ho.
const circleMemberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: 'PathMate User' },
    shareCode: { type: String, default: '', uppercase: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const familyCircleSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    name: { type: String, default: 'Family Circle', trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true, index: true },
    members: { type: [circleMemberSchema], default: [] },
  },
  { timestamps: true }
);
export const FamilyCircle =
  mongoose.models.FamilyCircle || mongoose.model('FamilyCircle', familyCircleSchema);

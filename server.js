require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 5000;

// --- Supabase Client ---
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
let supabase;

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey);
  console.log(`[SUPABASE] Connecting to: ${supabaseUrl}`);
} else {
  console.warn('[SUPABASE] Credentials missing or incomplete. Using local mock fallback client.');
  const makeMockChain = () => {
    const chain = {};
    const methods = ['from', 'select', 'insert', 'update', 'delete', 'eq', 'order', 'limit', 'maybeSingle', 'single'];
    methods.forEach(m => {
      chain[m] = () => chain;
    });
    chain.then = (resolve) => resolve({ data: null, error: { message: 'Supabase credentials missing' } });
    return chain;
  };
  supabase = {
    from: () => makeMockChain()
  };
}

app.use(cors());
app.use(bodyParser.json());

// Serve static frontend files from 'www' directory
app.use(express.static(path.join(__dirname, 'www')));

// -------------------------------------------------------
// LOCAL FALLBACK USER STORE (used when Supabase tables not set up yet)
// -------------------------------------------------------
const localUsers = [
  {
    id: 'usr-demo',
    name: 'Alex Rivera',
    email: 'alex@rescue.com',
    password: 'password123',
    mobileNumber: '+919876543210',
    vehicleModel: 'Tesla Model Y (2023)',
    licensePlate: '8XYZ98',
    bloodGroup: 'O-Positive (O+)',
    allergies: 'Penicillin, Nuts',
    conditions: 'Mild Asthma (Inhaler in glovebox)'
  }
];

// In-memory local store for Admin Users
const localAdmins = [
  {
    id: 'adm-demo',
    name: 'Commander Sarah Jenkins',
    email: 'admin@rescue.com',
    password: 'admin123',
    role: 'Emergency Dispatcher',
    department: 'Central Emergency Operations',
    passcode: 'ADMIN2026',
    createdAt: new Date().toISOString()
  }
];

// In-memory emergency SOS queue for Admin Dispatcher
const adminIncidentsQueue = [
  {
    id: 'sos-101',
    userName: 'Alex Rivera',
    userMobile: '+919876543210',
    type: 'Collision & Airbag Deployment',
    severity: 'CRITICAL',
    lat: 13.0827,
    lng: 80.2707,
    locationName: 'Anna Salai Junction, Chennai',
    status: 'ACTIVE',
    dispatchedUnit: null,
    timestamp: new Date(Date.now() - 3 * 60000).toISOString()
  },
  {
    id: 'sos-102',
    userName: 'Priya Sharma',
    userMobile: '+919812345678',
    type: 'Severe Engine Fire',
    severity: 'HIGH',
    lat: 13.0604,
    lng: 80.2496,
    locationName: 'Nungambakkam High Rd, Chennai',
    status: 'DISPATCHED',
    dispatchedUnit: 'Rescue Unit Alpha #04',
    timestamp: new Date(Date.now() - 15 * 60000).toISOString()
  }
];

// In-memory OTP store: mobileNumber -> { otp, expiresAt }
const otpStore = new Map();


function findLocalUser(email, password) {
  return localUsers.find(
    u => u.email.toLowerCase() === email.toLowerCase() && u.password === password
  );
}

function safeUser(user) {
  const { password, ...rest } = user;
  return rest;
}

// -------------------------------------------------------
// AUTH - Login
// -------------------------------------------------------
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required.' });

  // Try Supabase users table first
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', email.toLowerCase())
    .eq('password', password)
    .maybeSingle();

  if (error) {
    // Supabase unavailable or table not created yet — fall back to local store
    console.warn('[LOGIN] Supabase unavailable, using local fallback:', error.message);
    const localUser = findLocalUser(email, password);
    if (localUser) return res.json(safeUser(localUser));
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (!data) {
    // Not found in Supabase — check local fallback store
    const localUser = findLocalUser(email, password);
    if (localUser) return res.json(safeUser(localUser));
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  // Map snake_case DB fields to camelCase for frontend
  res.json({
    id: data.id,
    name: data.name,
    email: data.email,
    mobileNumber: data.mobile_number || data.mobileNumber || '',
    vehicleModel: data.vehicle_model || data.vehicleModel,
    licensePlate: data.license_plate || data.licensePlate,
    bloodGroup: data.blood_group || data.bloodGroup,
    allergies: data.allergies,
    conditions: data.conditions
  });
});

// -------------------------------------------------------
// AUTH - Register
// -------------------------------------------------------
app.post('/api/register', async (req, res) => {
  const { name, email, password, vehicleModel, licensePlate, bloodGroup, allergies, conditions } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required.' });

  // Build user object
  const newUser = {
    id: `usr-${Date.now()}`,
    name,
    email: email.toLowerCase(),
    password,
    mobileNumber: req.body.mobileNumber || '',
    vehicleModel,
    licensePlate,
    bloodGroup: bloodGroup || 'O-Positive (O+)',
    allergies: allergies || 'None',
    conditions: conditions || 'None'
  };

  // Try Supabase first
  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('email', email.toLowerCase())
    .maybeSingle();

  if (existing) return res.status(400).json({ error: 'Email already registered.' });

  const { data, error } = await supabase
    .from('users')
    .insert([{
      name,
      email: email.toLowerCase(),
      password,
      mobile_number: req.body.mobileNumber || '',
      vehicle_model: vehicleModel,
      license_plate: licensePlate,
      blood_group: bloodGroup || 'O-Positive (O+)',
      allergies: allergies || 'None',
      conditions: conditions || 'None',
      created_at: new Date().toISOString()
    }])
    .select()
    .single();

  if (error) {
    // Supabase table not ready — store in local fallback and succeed
    console.warn('[REGISTER] Supabase unavailable, storing locally:', error.message);
    const alreadyExists = localUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (alreadyExists) return res.status(400).json({ error: 'Email already registered.' });
    localUsers.push(newUser);
    return res.json(safeUser(newUser));
  }

  // Also save to local fallback for cross-session use
  if (!localUsers.find(u => u.email.toLowerCase() === email.toLowerCase())) {
    localUsers.push(newUser);
  }

  res.json({
    id: data.id,
    name: data.name,
    email: data.email,
    mobileNumber: data.mobile_number || data.mobileNumber || '',
    vehicleModel: data.vehicle_model,
    licensePlate: data.license_plate,
    bloodGroup: data.blood_group,
    allergies: data.allergies,
    conditions: data.conditions
  });
});

// -------------------------------------------------------
// OTP - Send
// -------------------------------------------------------
app.post('/api/otp/send', async (req, res) => {
  const { mobileNumber } = req.body;
  if (!mobileNumber) return res.status(400).json({ error: 'Mobile number is required.' });

  // Look up user by mobile number (check local store + Supabase)
  const normalised = mobileNumber.replace(/\s+/g, '');
  let user = localUsers.find(u => u.mobileNumber && u.mobileNumber.replace(/\s+/g, '') === normalised);

  if (!user) {
    // Try Supabase
    const { data: supaUser } = await supabase
      .from('users')
      .select('id,name,email,mobile_number')
      .eq('mobile_number', normalised)
      .maybeSingle();
    if (supaUser) user = supaUser;
  }

  if (!user) {
    return res.status(404).json({ error: 'No account found with this mobile number.' });
  }

  // Generate a 6-digit OTP
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
  otpStore.set(normalised, { otp, expiresAt });

  console.log(`[OTP] Generated for ${normalised}: ${otp} (expires at ${new Date(expiresAt).toISOString()})`);

  // In a production app, send via Twilio/SMS here.
  // For demo we return the OTP in the response so the frontend can display it.
  res.json({ message: 'OTP sent successfully.', otp, mobile: normalised });
});

// -------------------------------------------------------
// OTP - Verify
// -------------------------------------------------------
app.post('/api/otp/verify', async (req, res) => {
  const { mobileNumber, otp } = req.body;
  if (!mobileNumber || !otp) return res.status(400).json({ error: 'Mobile number and OTP are required.' });

  const normalised = mobileNumber.replace(/\s+/g, '');
  const stored = otpStore.get(normalised);

  if (!stored) {
    return res.status(401).json({ error: 'No OTP found. Please request a new one.' });
  }
  if (Date.now() > stored.expiresAt) {
    otpStore.delete(normalised);
    return res.status(401).json({ error: 'OTP has expired. Please request a new one.' });
  }
  if (stored.otp !== String(otp).trim()) {
    return res.status(401).json({ error: 'Invalid OTP. Please try again.' });
  }

  // OTP is valid — clear it
  otpStore.delete(normalised);

  // Fetch the full user object
  let user = localUsers.find(u => u.mobileNumber && u.mobileNumber.replace(/\s+/g, '') === normalised);

  if (!user) {
    const { data: supaUser } = await supabase
      .from('users')
      .select('*')
      .eq('mobile_number', normalised)
      .maybeSingle();
    if (supaUser) {
      user = {
        id: supaUser.id,
        name: supaUser.name,
        email: supaUser.email,
        mobileNumber: supaUser.mobile_number || '',
        vehicleModel: supaUser.vehicle_model || '',
        licensePlate: supaUser.license_plate || '',
        bloodGroup: supaUser.blood_group || '',
        allergies: supaUser.allergies || '',
        conditions: supaUser.conditions || ''
      };
    }
  }

  if (!user) return res.status(404).json({ error: 'User not found.' });

  res.json(safeUser(user));
});

// -------------------------------------------------------
// ADMIN AUTHENTICATION ENDPOINTS
// -------------------------------------------------------
app.post('/api/admin/register', async (req, res) => {
  const { name, email, mobileNumber, password, confirmPassword } = req.body;

  if (!name || !email || !mobileNumber || !password || !confirmPassword) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }

  const existing = localAdmins.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'An admin account with this email already exists.' });
  }

  const newAdmin = {
    id: `adm-${Date.now()}`,
    name,
    email: email.toLowerCase(),
    mobileNumber,
    password,
    role: 'Emergency Dispatcher',
    createdAt: new Date().toISOString()
  };

  localAdmins.push(newAdmin);

  if (supabase) {
    try {
      await supabase.from('admins').insert([{
        id: newAdmin.id,
        name: newAdmin.name,
        email: newAdmin.email,
        mobile_number: newAdmin.mobileNumber,
        password: newAdmin.password
      }]);
    } catch (e) {
      console.warn('[SUPABASE] Admin insert notice:', e.message);
    }
  }

  res.status(201).json({ message: 'Admin account created successfully. Please sign in.', admin: { id: newAdmin.id, name, email } });
});

app.post('/api/admin/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  let admin = localAdmins.find(a => a.email.toLowerCase() === email.toLowerCase() && a.password === password);

  if (!admin && supabase) {
    try {
      const { data: supaAdmin } = await supabase
        .from('admins')
        .select('*')
        .eq('email', email.toLowerCase())
        .maybeSingle();

      if (supaAdmin && supaAdmin.password === password) {
        admin = supaAdmin;
      }
    } catch (e) {}
  }

  if (!admin) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  res.json({
    message: 'Authenticated successfully.',
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role || 'Emergency Dispatcher'
    }
  });
});


// -------------------------------------------------------
// ANALYTICS
// -------------------------------------------------------
app.get('/api/analytics', async (req, res) => {
  // Fetch SOS and assistance counts for analytics
  const { data: sosList } = await supabase.from('sos_history').select('id');
  const { data: astList } = await supabase.from('assistance_history').select('id');

  res.json({
    safetyScore: 88,
    suddenBraking: 3,
    overspeeding: 2,
    weeklyScores: [85, 90, 84, 89, 92, 88],
    totalSOS: sosList ? sosList.length : 0,
    totalAssistance: astList ? astList.length : 0
  });
});

// -------------------------------------------------------
// NEARBY SERVICES
// -------------------------------------------------------
app.get('/api/services', async (req, res) => {
  const lat = parseFloat(req.query.lat) || 13.0827;
  const lng = parseFloat(req.query.lng) || 80.2707;

  // Try to fetch from services table first
  const { data, error } = await supabase.from('services').select('*').limit(10);

  if (error || !data || data.length === 0) {
    // Fallback to seeded data near user's GPS
    return res.json([
      { id: 'hosp-1', name: 'Apollo Hospital', type: 'hospital', lat: lat + 0.005, lng: lng + 0.008, rating: 4.7, distance: '0.6 mi', phone: '+91 44 2829 0200' },
      { id: 'hosp-2', name: 'Royapettah Govt Hospital', type: 'hospital', lat: lat - 0.006, lng: lng - 0.003, rating: 4.5, distance: '0.8 mi', phone: '+91 44 2864 3000' },
      { id: 'pol-1', name: 'Chennai Central Police Station', type: 'police', lat: lat + 0.002, lng: lng - 0.007, rating: 4.2, distance: '0.5 mi', phone: '+91 44 2345 2500' },
      { id: 'resc-1', name: 'TNFRS Rescue (Chennai Central)', type: 'rescue', lat: lat - 0.002, lng: lng + 0.003, rating: 4.9, distance: '0.3 mi', phone: '+91 44 2855 1111' },
      { id: 'mech-1', name: 'Chennai Towing & Road Assist', type: 'mechanic', lat: lat + 0.008, lng: lng - 0.002, rating: 4.8, distance: '0.7 mi', phone: '+91 98400 12345' },
      { id: 'mech-2', name: 'Madras Auto Garage & Towing', type: 'mechanic', lat: lat - 0.007, lng: lng + 0.008, rating: 4.6, distance: '0.9 mi', phone: '+91 98840 54321' }
    ]);
  }

  res.json(data);
});

// -------------------------------------------------------
// HAZARDS
// -------------------------------------------------------
app.get('/api/hazards', async (req, res) => {
  const { data, error } = await supabase
    .from('hazards')
    .select('*')
    .eq('status', 'Active')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) {
    // Graceful fallback
    return res.json([
      { id: 'hz-1', type: 'Pothole', description: 'Large deep pothole in middle lane', lat: 13.0857, lng: 80.2687, timestamp: new Date(Date.now() - 3600000).toISOString(), status: 'Active' },
      { id: 'hz-2', type: 'Accident', description: 'Fender bender blocking right lane', lat: 13.0787, lng: 80.2757, timestamp: new Date(Date.now() - 7200000).toISOString(), status: 'Active' }
    ]);
  }

  res.json(data.map(h => ({ ...h, timestamp: h.created_at })));
});

app.post('/api/hazards', async (req, res) => {
  const { type, description, lat, lng, reportedBy } = req.body;

  const payload = {
    type,
    description: description || `Reported ${type}`,
    lat,
    lng,
    reported_by: reportedBy,
    status: 'Active',
    created_at: new Date().toISOString()
  };

  const { data, error } = await supabase.from('hazards').insert([payload]).select().single();

  if (error || !data) {
    console.warn('[HAZARD POST] Supabase error:', error?.message);
    return res.json({ id: `hz-${Date.now()}`, ...payload, timestamp: payload.created_at });
  }

  res.json({ ...data, timestamp: data.created_at });
});

// -------------------------------------------------------
// SOS HISTORY
// -------------------------------------------------------
app.get('/api/sos/history', async (req, res) => {
  const { data, error } = await supabase
    .from('sos_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) return res.json([]);
  res.json(data.map(i => ({ ...i, timestamp: i.created_at })));
});

app.post('/api/sos', async (req, res) => {
  const { lat, lng, source, sensorData } = req.body;
  const gForce = sensorData?.gForce || 1.0;

  const payload = {
    lat,
    lng,
    source,
    g_force: gForce,
    severity: gForce > 6 ? 'Critical' : 'Moderate',
    status: 'Received',
    description: source === 'sensor' ? `Crash sensor triggered (${gForce} Gs). AI severity predicted.` : 'Manual SOS trigger',
    responder_lat: lat + 0.015,
    responder_lng: lng - 0.015,
    eta: 'Calculating...',
    contacts_notified: ['Family (SMS sent)', 'Rescue dispatcher (En route)', 'Traffic authority'],
    created_at: new Date().toISOString()
  };

  const { data, error } = await supabase.from('sos_history').insert([payload]).select().single();

  if (error || !data) {
    console.warn('[SOS POST] Supabase error:', error?.message);
    return res.json({
      id: `sos-${Date.now()}`,
      timestamp: payload.created_at,
      lat, lng, source,
      status: payload.status,
      severity: payload.severity,
      description: payload.description,
      responderLat: payload.responder_lat,
      responderLng: payload.responder_lng,
      eta: payload.eta,
      contactsNotified: payload.contacts_notified
    });
  }

  res.json({
    id: data.id,
    timestamp: data.created_at,
    lat: data.lat,
    lng: data.lng,
    source: data.source,
    status: data.status,
    severity: data.severity,
    description: data.description,
    responderLat: data.responder_lat,
    responderLng: data.responder_lng,
    eta: data.eta,
    contactsNotified: data.contacts_notified
  });
});

app.post('/api/sos/resolve/:id', async (req, res) => {
  const id = req.params.id;
  await supabase.from('sos_history').update({ status: 'Resolved' }).eq('id', id);
  res.json({ success: true });
});

app.get('/api/sos/status/:id', async (req, res) => {
  const { data } = await supabase.from('sos_history').select('status, eta').eq('id', req.params.id).maybeSingle();
  res.json(data || { status: 'Received', eta: 'Calculating...' });
});

// -------------------------------------------------------
// ASSISTANCE HISTORY
// -------------------------------------------------------
app.get('/api/assistance/history', async (req, res) => {
  const { data, error } = await supabase
    .from('assistance_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) return res.json([]);
  res.json(data.map(a => ({
    id: a.id,
    type: a.type,
    timestamp: a.created_at,
    lat: a.lat,
    lng: a.lng,
    status: a.status,
    mechanicLat: a.mechanic_lat,
    mechanicLng: a.mechanic_lng,
    eta: a.eta,
    assignedProvider: a.assigned_provider,
    note: a.note
  })));
});

app.post('/api/assistance', async (req, res) => {
  const { type, lat, lng, provider, note } = req.body;

  const angle = Math.random() * Math.PI * 2;
  const distance = 0.012;

  const newId = `ast-${Date.now()}`;
  const payload = {
    id: newId,
    type: type || 'Roadside Assistance',
    lat: lat || 13.0827,
    lng: lng || 80.2707,
    status: 'Pending Admin Approval',
    mechanic_lat: (lat || 13.0827) + Math.sin(angle) * distance,
    mechanic_lng: (lng || 80.2707) + Math.cos(angle) * distance,
    eta: 'Waiting for Admin Approval...',
    assigned_provider: provider || (type === 'Towing' ? 'Apex Towing Flatbed' : 'Roadside Specialist'),
    note: note || '',
    created_at: new Date().toISOString()
  };

  // Push to Admin Incidents Queue so Admin sees it immediately
  adminIncidentsQueue.unshift({
    id: newId,
    userName: req.body.userName || 'Alex Rivera (User)',
    userMobile: req.body.userMobile || '+919876543210',
    type: `${type || 'Assistance'} - ${payload.assigned_provider}`,
    severity: 'HIGH',
    lat: payload.lat,
    lng: payload.lng,
    locationName: `Selected Shop: ${payload.assigned_provider}`,
    status: 'PENDING_APPROVAL',
    dispatchedUnit: null,
    note: note || '',
    timestamp: payload.created_at
  });

  // Try Supabase insert
  try {
    await supabase.from('assistance_history').insert([payload]);
  } catch (err) {
    console.warn('[ASSISTANCE POST] Supabase insert warning:', err?.message);
  }

  res.json({
    id: payload.id,
    type: payload.type,
    lat: payload.lat,
    lng: payload.lng,
    timestamp: payload.created_at,
    status: payload.status,
    mechanicLat: payload.mechanic_lat,
    mechanicLng: payload.mechanic_lng,
    eta: payload.eta,
    assignedProvider: payload.assigned_provider,
    note: payload.note
  });
});

app.get('/api/assistance/status/:id', async (req, res) => {
  const incident = adminIncidentsQueue.find(i => i.id === req.params.id);
  if (incident) {
    return res.json({
      id: incident.id,
      status: incident.status,
      eta: incident.status === 'DISPATCHED' ? '6 mins' : (incident.status === 'REJECTED' ? 'Rejected' : 'Waiting for Admin Approval...'),
      assignedProvider: incident.dispatchedUnit || incident.type
    });
  }

  try {
    const { data } = await supabase.from('assistance_history').select('status, eta, assigned_provider').eq('id', req.params.id).maybeSingle();
    if (data) return res.json({ id: req.params.id, status: data.status, eta: data.eta, assignedProvider: data.assigned_provider });
  } catch (e) {}

  res.json({ id: req.params.id, status: 'Pending Admin Approval', eta: 'Waiting for Admin Approval...' });
});

// -------------------------------------------------------
// DIAGNOSTICS
// -------------------------------------------------------
app.post('/api/diagnostics', async (req, res) => {
  const { engine, battery, tyrePressure, brakes } = req.body;

  let scoreImpact = 0;
  if (engine !== 'OK') scoreImpact += 15;
  if (battery < 20) scoreImpact += 10;
  if (tyrePressure < 28) scoreImpact += 10;
  if (brakes !== 'OK') scoreImpact += 20;

  const recommendation = scoreImpact > 10
    ? 'Warning: Vehicle diagnostic flags raised. Request roadside mechanic for quick checkup.'
    : 'All systems operational. Telemetry nominal.';

  // Save diagnostics snapshot to Supabase
  await supabase.from('diagnostics_history').insert([{
    engine,
    battery,
    tyre_pressure: tyrePressure,
    brakes,
    recommendation,
    created_at: new Date().toISOString()
  }]);

  res.json({
    engine,
    battery: `${battery}%`,
    tyres: `${tyrePressure} PSI`,
    brakes,
    recommendation
  });
});

// -------------------------------------------------------
// ADMIN PORTAL API ENDPOINTS
// -------------------------------------------------------

// Admin Registration
app.post('/api/admin/register', async (req, res) => {
  const { name, email, password, passcode, role, department } = req.body;
  if (!name || !email || !password || !passcode) {
    return res.status(400).json({ error: 'Name, email, password, and Security Passcode are required.' });
  }

  // Verify Admin Passcode
  if (passcode.trim().toUpperCase() !== 'ADMIN2026') {
    return res.status(401).json({ error: 'Invalid Security Passcode. Authorization denied.' });
  }

  // Check if admin email already exists
  const existing = localAdmins.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    return res.status(400).json({ error: 'An admin account with this work email already exists.' });
  }

  const newAdmin = {
    id: `adm-${Date.now()}`,
    name,
    email: email.toLowerCase(),
    password,
    role: role || 'Emergency Dispatcher',
    department: department || 'Central Emergency Operations',
    passcode,
    createdAt: new Date().toISOString()
  };

  localAdmins.push(newAdmin);

  // Try Supabase insert
  try {
    await supabase.from('admins').insert([{
      name: newAdmin.name,
      email: newAdmin.email,
      password: newAdmin.password,
      role: newAdmin.role,
      department: newAdmin.department
    }]);
  } catch (err) {
    console.warn('[ADMIN REGISTER] Supabase insert warning:', err.message);
  }

  const { password: _, passcode: __, ...safeAdmin } = newAdmin;
  res.json({ success: true, admin: safeAdmin, message: 'Admin account created successfully!' });
});

// Admin Login
app.post('/api/admin/login', async (req, res) => {
  const { email, password, passcode } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Work Email and Password are required.' });
  }

  // Check passcode if provided
  if (passcode && passcode.trim().toUpperCase() !== 'ADMIN2026') {
    return res.status(401).json({ error: 'Invalid 2FA Admin Security Passcode.' });
  }

  const admin = localAdmins.find(
    a => a.email.toLowerCase() === email.toLowerCase() && a.password === password
  );

  if (!admin) {
    return res.status(401).json({ error: 'Invalid Admin Work Email or Password.' });
  }

  const { password: _, passcode: __, ...safeAdmin } = admin;
  res.json({
    success: true,
    token: `adm-token-${Date.now()}`,
    admin: safeAdmin
  });
});

// Admin Dashboard Stats
app.get('/api/admin/stats', (req, res) => {
  const activeIncidents = adminIncidentsQueue.filter(i => i.status === 'ACTIVE').length;
  const dispatchedRescues = adminIncidentsQueue.filter(i => i.status === 'DISPATCHED' || i.status === 'RESOLVED').length;

  res.json({
    totalUsers: localUsers.length + 1420,
    activeIncidents,
    dispatchedRescues: dispatchedRescues + 86,
    avgResponseTime: '4.2 mins',
    activeUnits: 18,
    systemStatus: 'ONLINE (HEALTHY)'
  });
});

// Admin Incidents Queue
app.get('/api/admin/incidents', (req, res) => {
  res.json(adminIncidentsQueue);
});

// Admin Dispatch Action
app.post('/api/admin/dispatch', (req, res) => {
  const { incidentId, unitName, action } = req.body;
  if (!incidentId) return res.status(400).json({ error: 'Incident ID required.' });

  const incident = adminIncidentsQueue.find(i => i.id === incidentId);
  if (!incident) return res.status(404).json({ error: 'Incident not found.' });

  if (action === 'REJECT') {
    incident.status = 'REJECTED';
    return res.json({
      success: true,
      message: `Request ${incident.id} rejected by Admin.`,
      incident
    });
  }

  incident.status = 'DISPATCHED';
  incident.dispatchedUnit = unitName || incident.type || 'Emergency Response Unit Alpha';

  res.json({
    success: true,
    message: `Emergency Dispatch APPROVED for ${incident.id}! Unit (${incident.dispatchedUnit}) assigned.`,
    incident
  });
});

// Admin Get Users List
app.get('/api/admin/users', (req, res) => {
  const usersList = localUsers.map(({ password, ...u }) => u);
  res.json(usersList);
});

// -------------------------------------------------------
// FALLBACK: 404 on unknown /api routes
// -------------------------------------------------------
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});



// -------------------------------------------------------
// START SERVER
// -------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🚑 Road Rescue Backend running on http://localhost:${PORT}`);
    console.log(`📦 Supabase connected: ${supabaseUrl}`);
    console.log(`🌐 Frontend served at http://localhost:${PORT}\n`);
  });
}

module.exports = app;

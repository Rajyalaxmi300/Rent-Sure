import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyProperties, createProperty, deleteProperty, getLandlordPolicies, getMyClaims, fileClaimWithImage } from '../services/api';
import './Dashboard.css';

/* ─── AI Analysis Result Panel ─────────────────────────────────────────── */
function AiAnalysisPanel({ analysis, imageSrc }) {
  if (!analysis) return null;

  const severityConfig = {
    NONE: { color: '#10b981', bg: 'rgba(16,185,129,0.12)', label: 'No Damage', icon: '✅' },
    LOW:  { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)',  label: 'Minor Damage', icon: '⚠️' },
    HIGH: { color: '#ef4444', bg: 'rgba(239,68,68,0.12)',   label: 'Major Damage', icon: '🔴' },
  };
  const fraudConfig = {
    LOW:    { color: '#10b981', label: 'Low Risk' },
    MEDIUM: { color: '#f59e0b', label: 'Medium Risk' },
    HIGH:   { color: '#ef4444', label: 'High Risk' },
  };

  const sev = severityConfig[analysis.severity] || severityConfig.NONE;
  const fraud = fraudConfig[analysis.fraud_risk] || fraudConfig.LOW;
  const confidencePercent = Math.round((analysis.confidence || 0) * 100);

  return (
    <div className="ai-panel glass-card animate-fade-in" style={{
      marginTop: '24px',
      border: `1px solid ${sev.color}40`,
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Glow accent bar */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: '3px',
        background: `linear-gradient(90deg, ${sev.color}, transparent)`,
      }} />

      <h3 style={{ fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.08em',
        textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '20px' }}>
        🤖 AI Damage Analysis
      </h3>

      <div style={{ display: 'grid', gridTemplateColumns: imageSrc ? '1fr 1fr' : '1fr', gap: '20px' }}>
        {/* Image preview */}
        {imageSrc && (
          <div style={{ borderRadius: '10px', overflow: 'hidden', maxHeight: '180px' }}>
            <img
              src={imageSrc}
              alt="Claim evidence"
              style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block' }}
            />
          </div>
        )}

        {/* Metrics */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

          {/* Damage detected */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Damage Detected</span>
            <span style={{
              padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700,
              background: analysis.damage_detected ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
              color: analysis.damage_detected ? '#ef4444' : '#10b981',
            }}>
              {analysis.damage_detected ? 'YES' : 'NO'}
            </span>
          </div>

          {/* Severity */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Severity</span>
            <span style={{
              padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700,
              background: sev.bg, color: sev.color,
            }}>
              {sev.icon} {sev.label}
            </span>
          </div>

          {/* Confidence bar */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Confidence</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.85rem' }}>
                {confidencePercent}%
              </span>
            </div>
            <div style={{
              height: '6px', borderRadius: '3px',
              background: 'rgba(255,255,255,0.08)', overflow: 'hidden',
            }}>
              <div style={{
                height: '100%', borderRadius: '3px',
                width: `${confidencePercent}%`,
                background: `linear-gradient(90deg, ${sev.color}, ${sev.color}99)`,
                transition: 'width 0.8s ease',
              }} />
            </div>
          </div>

          {/* Fraud risk */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Fraud Risk</span>
            <span style={{
              padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700,
              background: `${fraud.color}18`, color: fraud.color,
            }}>
              🛡 {fraud.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Dashboard ───────────────────────────────────────────────────── */
function LandlordDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [properties, setProperties] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [claims, setClaims] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Property form
  const [propForm, setPropForm] = useState({ address: '', city: '', rent_amount: '', estimated_deposit: '', building_year: '' });

  // Claim form
  const [claimForm, setClaimForm] = useState({ policy_id: '', description: '', evidence_url: '', claim_amount: '' });
  const [claimImage, setClaimImage] = useState(null);        // File object
  const [claimImagePreview, setClaimImagePreview] = useState(null); // Data URL for preview
  const [claimLoading, setClaimLoading] = useState(false);
  const [lastAiResult, setLastAiResult] = useState(null);   // AI analysis from last claim
  const [lastImageSrc, setLastImageSrc] = useState(null);   // Image URL from last claim
  const fileInputRef = useRef(null);

  useEffect(() => {
    const userData = localStorage.getItem('user');
    if (userData) {
      const parsed = JSON.parse(userData);
      setUser(parsed);
      if (parsed.role !== 'landlord') {
        navigate('/tenant');
        return;
      }
    }
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [propRes, polRes, claimRes] = await Promise.allSettled([
        getMyProperties(),
        getLandlordPolicies(),
        getMyClaims(),
      ]);
      if (propRes.status === 'fulfilled') setProperties(propRes.value.data);
      if (polRes.status === 'fulfilled') setPolicies(polRes.value.data);
      if (claimRes.status === 'fulfilled') setClaims(claimRes.value.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePropertySubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await createProperty(propForm);
      setProperties([res.data, ...properties]);
      setMessage({ type: 'success', text: 'Property listed successfully!' });
      setPropForm({ address: '', city: '', rent_amount: '', estimated_deposit: '', building_year: '' });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to add property' });
    }
  };

  const handleDeleteProperty = async (id) => {
    try {
      await deleteProperty(id);
      setProperties(properties.filter(p => p.property_id !== id));
      setMessage({ type: 'success', text: 'Property removed.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to delete property' });
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setClaimImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => setClaimImagePreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    setClaimLoading(true);
    setLastAiResult(null);
    setLastImageSrc(null);

    try {
      // Build FormData — backend accepts multipart
      const formData = new FormData();
      formData.append('policy_id', claimForm.policy_id);
      formData.append('description', claimForm.description);
      formData.append('claim_amount', claimForm.claim_amount);
      if (claimForm.evidence_url) formData.append('evidence_url', claimForm.evidence_url);
      if (claimImage) formData.append('image', claimImage);

      const res = await fileClaimWithImage(formData);
      const newClaim = res.data;

      setClaims([newClaim, ...claims]);
      setMessage({ type: 'success', text: 'Claim filed successfully! AI analysis complete.' });

      // Show AI result panel
      if (newClaim.ai_analysis) {
        setLastAiResult(newClaim.ai_analysis);
        setLastImageSrc(claimImagePreview); // show local preview
      }

      // Reset form
      setClaimForm({ policy_id: '', description: '', evidence_url: '', claim_amount: '' });
      setClaimImage(null);
      setClaimImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to file claim' });
    } finally {
      setClaimLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/');
  };

  const statusBadge = (status) => {
    const map = { approved: 'badge-success', active: 'badge-success', pending: 'badge-warning', rejected: 'badge-danger', success: 'badge-success', expired: 'badge-danger' };
    return <span className={`badge ${map[status] || 'badge-info'}`}>{status}</span>;
  };

  const severityBadge = (severity) => {
    if (!severity || severity === 'NONE') return <span className="badge badge-info">None</span>;
    if (severity === 'LOW')  return <span className="badge badge-warning">Minor</span>;
    if (severity === 'HIGH') return <span className="badge badge-danger">Major</span>;
    return <span className="badge badge-info">{severity}</span>;
  };

  const fraudBadge = (fraud) => {
    if (!fraud) return null;
    const cls = { LOW: 'badge-success', MEDIUM: 'badge-warning', HIGH: 'badge-danger' };
    return <span className={`badge ${cls[fraud] || 'badge-info'}`}>🛡 {fraud}</span>;
  };

  if (loading) return <div className="dash-loading"><div className="spinner"></div></div>;

  return (
    <div className="dashboard">
      <div className="dash-bg-orbs">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
      </div>

      {/* Sidebar */}
      <aside className="sidebar glass-card">
        <div className="sidebar-brand">
          <span className="text-gradient">Rent</span>Sure
        </div>
        <nav className="sidebar-nav">
          {['overview', 'properties', 'policies', 'claims'].map(tab => (
            <button key={tab} className={`sidebar-link ${activeTab === tab ? 'sidebar-link-active' : ''}`}
              onClick={() => { setActiveTab(tab); setMessage({ type: '', text: '' }); setLastAiResult(null); }}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">{user?.name?.charAt(0)}</div>
            <div>
              <div className="sidebar-user-name">{user?.name}</div>
              <div className="sidebar-user-role">Landlord</div>
            </div>
          </div>
          <button className="sidebar-logout" onClick={logout}>Sign Out</button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="dash-main">
        {message.text && (
          <div className={message.type === 'success' ? 'message-success' : 'message-error'}>
            {message.text}
          </div>
        )}

        {/* Overview */}
        {activeTab === 'overview' && (
          <div className="animate-fade-in">
            <h1 className="dash-title">Welcome, <span className="text-gradient">{user?.name}</span></h1>
            <div className="stats-grid">
              <div className="glass-card stat-card">
                <div className="stat-label">Listed Properties</div>
                <div className="stat-value">{properties.length}</div>
              </div>
              <div className="glass-card stat-card">
                <div className="stat-label">Active Policies</div>
                <div className="stat-value">{policies.filter(p => p.status === 'active').length}</div>
              </div>
              <div className="glass-card stat-card">
                <div className="stat-label">Total Coverage</div>
                <div className="stat-value">₹{policies.filter(p => p.status === 'active').reduce((s, p) => s + parseFloat(p.coverage_amount), 0).toLocaleString()}</div>
              </div>
              <div className="glass-card stat-card">
                <div className="stat-label">Pending Claims</div>
                <div className="stat-value">{claims.filter(c => c.status === 'pending').length}</div>
              </div>
            </div>

            <h2 className="dash-subtitle">Active Tenant Policies</h2>
            {policies.length === 0 ? (
              <p className="dash-empty">No tenant policies yet.</p>
            ) : (
              <div className="table-wrap glass-card">
                <table className="dash-table">
                  <thead><tr><th>Tenant</th><th>Property</th><th>Coverage</th><th>Status</th></tr></thead>
                  <tbody>
                    {policies.slice(0, 5).map(pol => (
                      <tr key={pol.policy_id}>
                        <td>{pol.tenant_name}</td>
                        <td>{pol.property_address}, {pol.property_city}</td>
                        <td>₹{parseFloat(pol.coverage_amount).toLocaleString()}</td>
                        <td>{statusBadge(pol.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Properties Tab */}
        {activeTab === 'properties' && (
          <div className="animate-fade-in">
            <h1 className="dash-title">My Properties</h1>

            {properties.length > 0 && (
              <div className="cards-grid">
                {properties.map(prop => (
                  <div key={prop.property_id} className="glass-card policy-card">
                    <div className="policy-header">
                      <span>{prop.address}</span>
                      <div>
                        <span className="badge badge-warning" style={{ marginRight: '8px' }}>Code: {prop.invite_code}</span>
                        <span className="badge badge-info">{prop.city}</span>
                      </div>
                    </div>
                    <div className="policy-details">
                      <div><span>Rent:</span>₹{parseFloat(prop.rent_amount).toLocaleString()}/mo</div>
                      <div><span>Deposit:</span>₹{parseFloat(prop.estimated_deposit).toLocaleString()}</div>
                      {prop.building_year && <div><span>Built:</span>{prop.building_year}</div>}
                    </div>
                    <button className="btn-danger-sm" onClick={() => handleDeleteProperty(prop.property_id)}>Remove</button>
                  </div>
                ))}
              </div>
            )}

            <h2 className="dash-subtitle" style={{ marginTop: '40px' }}>Add New Property</h2>
            <form onSubmit={handlePropertySubmit} className="glass-card form-card">
              <div className="form-group">
                <label className="form-label">Address</label>
                <input className="input-field" placeholder="123 Main Street" value={propForm.address} onChange={e => setPropForm({ ...propForm, address: e.target.value })} required />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input className="input-field" placeholder="Mumbai" value={propForm.city} onChange={e => setPropForm({ ...propForm, city: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Building Year</label>
                  <input className="input-field" type="number" placeholder="2020" value={propForm.building_year} onChange={e => setPropForm({ ...propForm, building_year: e.target.value })} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Monthly Rent (₹)</label>
                  <input className="input-field" type="number" placeholder="25000" value={propForm.rent_amount} onChange={e => setPropForm({ ...propForm, rent_amount: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Estimated Deposit (₹)</label>
                  <input className="input-field" type="number" placeholder="75000" value={propForm.estimated_deposit} onChange={e => setPropForm({ ...propForm, estimated_deposit: e.target.value })} required />
                </div>
              </div>
              <button type="submit" className="btn-primary">List Property</button>
            </form>
          </div>
        )}

        {/* Policies Tab */}
        {activeTab === 'policies' && (
          <div className="animate-fade-in">
            <h1 className="dash-title">Tenant Policies</h1>
            {policies.length === 0 ? (
              <p className="dash-empty">No policies found on your properties.</p>
            ) : (
              <div className="cards-grid">
                {policies.map(pol => (
                  <div key={pol.policy_id} className="glass-card policy-card">
                    <div className="policy-header">
                      <span>{pol.tenant_name}</span>
                      {statusBadge(pol.status)}
                    </div>
                    <div className="policy-details">
                      <div><span>Property:</span>{pol.property_address}, {pol.property_city}</div>
                      <div><span>Premium:</span>₹{parseFloat(pol.premium_amount).toLocaleString()}/mo</div>
                      <div><span>Coverage:</span>₹{parseFloat(pol.coverage_amount).toLocaleString()}</div>
                      <div><span>Period:</span>{new Date(pol.start_date).toLocaleDateString()} – {new Date(pol.expiry_date).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Claims Tab */}
        {activeTab === 'claims' && (
          <div className="animate-fade-in">
            <h1 className="dash-title">Claims</h1>

            {/* Existing claims table */}
            {claims.length > 0 && (
              <div className="table-wrap glass-card" style={{ marginBottom: '40px', overflowX: 'auto' }}>
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Property</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Damage</th>
                      <th>Severity</th>
                      <th>Fraud Risk</th>
                      <th>Filed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.map(c => (
                      <tr key={c.claim_id}>
                        <td>{c.property_address}</td>
                        <td>₹{parseFloat(c.claim_amount).toLocaleString()}</td>
                        <td>{statusBadge(c.status)}</td>
                        <td>
                          {c.damage_detected !== null && c.damage_detected !== undefined
                            ? <span style={{ color: c.damage_detected ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                                {c.damage_detected ? '✓ Yes' : '✗ No'}
                              </span>
                            : <span style={{ color: 'var(--text-secondary)' }}>—</span>}
                        </td>
                        <td>{c.severity ? severityBadge(c.severity) : <span style={{ color: 'var(--text-secondary)' }}>—</span>}</td>
                        <td>{c.fraud_risk ? fraudBadge(c.fraud_risk) : <span style={{ color: 'var(--text-secondary)' }}>—</span>}</td>
                        <td>{new Date(c.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* AI Result Panel (shown after submission) */}
            {lastAiResult && (
              <AiAnalysisPanel analysis={lastAiResult} imageSrc={lastImageSrc} />
            )}

            {/* File new claim form */}
            <h2 className="dash-subtitle" style={{ marginTop: lastAiResult ? '40px' : '0' }}>File a New Claim</h2>
            <form onSubmit={handleClaimSubmit} className="glass-card form-card">
              <div className="form-group">
                <label className="form-label">Policy</label>
                <select className="input-field" value={claimForm.policy_id} onChange={e => setClaimForm({ ...claimForm, policy_id: e.target.value })} required>
                  <option value="">Select a policy...</option>
                  {policies.filter(p => p.status === 'active').map(p => (
                    <option key={p.policy_id} value={p.policy_id}>{p.tenant_name} — {p.property_address}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="input-field" rows="3" placeholder="Describe the damage or issue..." value={claimForm.description} onChange={e => setClaimForm({ ...claimForm, description: e.target.value })} required />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Claim Amount (₹)</label>
                  <input className="input-field" type="number" placeholder="10000" value={claimForm.claim_amount} onChange={e => setClaimForm({ ...claimForm, claim_amount: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Evidence URL (optional)</label>
                  <input className="input-field" placeholder="https://..." value={claimForm.evidence_url} onChange={e => setClaimForm({ ...claimForm, evidence_url: e.target.value })} />
                </div>
              </div>

              {/* ── AI Image Upload ────────────────────────────────────── */}
              <div className="form-group">
                <label className="form-label">
                  📸 Upload Damage Photo
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '8px', fontWeight: 400 }}>
                    (JPG / PNG / WebP — AI will auto-analyze)
                  </span>
                </label>

                <div
                  className="image-upload-zone"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: claimImagePreview ? '2px solid var(--accent-1)' : '2px dashed rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    padding: claimImagePreview ? '0' : '32px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    background: 'rgba(255,255,255,0.02)',
                    transition: 'all 0.3s ease',
                    overflow: 'hidden',
                    minHeight: claimImagePreview ? '180px' : 'auto',
                    position: 'relative',
                  }}
                >
                  {claimImagePreview ? (
                    <>
                      <img
                        src={claimImagePreview}
                        alt="Preview"
                        style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block' }}
                      />
                      <div style={{
                        position: 'absolute', bottom: 0, left: 0, right: 0,
                        padding: '8px 12px',
                        background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
                        fontSize: '0.75rem', color: '#fff',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      }}>
                        <span>🤖 AI analysis will run on submit</span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setClaimImage(null); setClaimImagePreview(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                          style={{ background: 'rgba(239,68,68,0.8)', border: 'none', borderRadius: '4px', color: '#fff', padding: '2px 8px', cursor: 'pointer', fontSize: '0.75rem' }}
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📷</div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                        Click to upload damage photo
                      </div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', marginTop: '4px' }}>
                        AI will detect damage severity & fraud risk
                      </div>
                    </>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  style={{ display: 'none' }}
                />
              </div>

              <button type="submit" className="btn-primary" disabled={claimLoading} style={{ marginTop: '8px' }}>
                {claimLoading ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center' }}>
                    <span className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }}></span>
                    Analyzing with AI...
                  </span>
                ) : '🤖 File Claim with AI Analysis'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

export default LandlordDashboard;

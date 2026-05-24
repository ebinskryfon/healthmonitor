import { useState, useEffect, useMemo } from 'react';
import { 
  Activity, Server, LayoutDashboard, Settings, Bell, 
  Search, Plus, XCircle, BarChart3, Globe, X, ExternalLink, Monitor, Users, Cpu, Trash2, Edit2, Check, Clock
} from 'lucide-react';
import { 
  AreaChart, Area, ResponsiveContainer, YAxis, Tooltip, CartesianGrid, XAxis,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar
} from 'recharts';

const API_BASE = import.meta.env.DEV ? 'http://localhost:3001' : '';

function App() {
  const [currentView, setCurrentView] = useState('overview'); // overview, analytics
  const [nocMode, setNocMode] = useState(false); // full screen noc mode
  
  const [websites, setWebsites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  
  const [editingId, setEditingId] = useState(null);
  const [editNameValue, setEditNameValue] = useState('');
  const [editUrlValue, setEditUrlValue] = useState('');
  
  const [logs, setLogs] = useState({});
  const [currentTime, setCurrentTime] = useState(new Date());

  const fetchWebsites = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/websites`);
      const data = await res.json();
      setWebsites(data);
      setLoading(false);
      data.forEach(site => fetchLogs(site.id));
    } catch (err) {
      console.error("Failed to fetch websites", err);
      setLoading(false);
    }
  };

  const fetchLogs = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/api/websites/${id}/logs`);
      const data = await res.json();
      setLogs(prev => ({ ...prev, [id]: data.reverse() }));
    } catch (err) {
      console.error("Failed to fetch logs", err);
    }
  };

  useEffect(() => {
    fetchWebsites();
    const interval = setInterval(fetchWebsites, 10000);
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
    };
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newName || !newUrl) return;
    
    setAdding(true);
    try {
      await fetch(`${API_BASE}/api/websites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, url: newUrl })
      });
      setNewName('');
      setNewUrl('');
      setShowModal(false);
      fetchWebsites();
    } catch (err) {
      console.error("Failed to add website", err);
    }
    setAdding(false);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this endpoint and all its telemetry history?")) return;
    
    try {
      await fetch(`${API_BASE}/api/websites/${id}`, {
        method: 'DELETE'
      });
      fetchWebsites();
    } catch (err) {
      console.error("Failed to delete website", err);
    }
  };

  const handleEditStart = (id, currentName, currentUrl) => {
    setEditingId(id);
    setEditNameValue(currentName);
    setEditUrlValue(currentUrl);
  };

  const handleEditSave = async (id) => {
    if (!editNameValue.trim() || !editUrlValue.trim()) return;
    
    try {
      await fetch(`${API_BASE}/api/websites/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editNameValue, url: editUrlValue })
      });
      setEditingId(null);
      fetchWebsites();
    } catch (err) {
      console.error("Failed to update website", err);
    }
  };

  // Derived metrics
  const downCount = websites.filter(w => w.status === 'down').length;
  
  const globalAvg = useMemo(() => {
    let totalLatency = 0;
    let count = 0;
    Object.values(logs).forEach(siteLogs => {
      siteLogs.forEach(log => {
        if (log.response_time > 0) {
          totalLatency += log.response_time;
          count++;
        }
      });
    });
    return count > 0 ? Math.round(totalLatency / count) : 0;
  }, [logs]);

  const globalActiveUsers = useMemo(() => {
    let totalUsers = 0;
    websites.forEach(site => {
      const siteLogs = logs[site.id];
      if (siteLogs && siteLogs.length > 0) {
        const latest = siteLogs[siteLogs.length - 1];
        if (latest.active_users) {
          totalUsers += latest.active_users;
        }
      }
    });
    return totalUsers;
  }, [websites, logs]);

  const aggregatedLogs = useMemo(() => {
    const maxLen = Math.max(...Object.values(logs).map(l => l.length), 0);
    if (maxLen === 0) return [];
    
    const agg = [];
    for (let i = 0; i < maxLen; i++) {
      let sum = 0;
      let count = 0;
      Object.values(logs).forEach(l => {
        const item = l[i];
        if (item) {
           sum += item.response_time;
           count++;
        }
      });
      agg.push({ index: i, avg_latency: count > 0 ? Math.round(sum/count) : 0 });
    }
    return agg;
  }, [logs]);

  const nocRadarData = useMemo(() => {
    const errorRate = websites.length > 0 ? (downCount / websites.length) * 100 : 0;
    const avgLat = aggregatedLogs.length > 0 ? aggregatedLogs[aggregatedLogs.length - 1].avg_latency : 0;
    const latencyScore = Math.min(100, (avgLat / 2000) * 100);
    const trafficScore = Math.min(100, (globalActiveUsers / 1000) * 100);
    
    let avgCpu = 0;
    let cpuCount = 0;
    websites.forEach(site => {
       const siteLogs = logs[site.id] || [];
       const log = siteLogs.slice().reverse().find(l => l && l.cpu_usage !== null && l.cpu_usage !== undefined);
       if (log) { avgCpu += log.cpu_usage; cpuCount++; }
    });
    const cpuScore = cpuCount > 0 ? avgCpu / cpuCount : 0;

    return [
      { subject: 'CPU', A: cpuScore, fullMark: 100 },
      { subject: 'LATENCY', A: latencyScore, fullMark: 100 },
      { subject: 'ERRORS', A: errorRate, fullMark: 100 },
      { subject: 'TRAFFIC', A: trafficScore, fullMark: 100 },
      { subject: 'MEMORY', A: cpuScore * 1.2, fullMark: 100 },
    ];
  }, [websites, downCount, aggregatedLogs, globalActiveUsers, logs]);

  if (nocMode) {
    return (
      <div className="noc-layout">
        <div className="noc-header">
           <div className="noc-title">
             <Activity size={24} color="#3b82f6" />
             GLOBAL INFRASTRUCTURE
           </div>
           
           <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
             <div style={{ display: 'flex', gap: '1.5rem', color: '#a1a1aa', fontSize: '0.875rem', fontFamily: 'monospace' }}>
               <div><span style={{ color: '#52525b', marginRight: '4px' }}>NYC</span> {currentTime.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false })}</div>
               <div><span style={{ color: '#52525b', marginRight: '4px' }}>LON</span> {currentTime.toLocaleTimeString('en-US', { timeZone: 'Europe/London', hour12: false })}</div>
               <div><span style={{ color: '#52525b', marginRight: '4px' }}>TOK</span> {currentTime.toLocaleTimeString('en-US', { timeZone: 'Asia/Tokyo', hour12: false })}</div>
             </div>
             
             <div style={{ display: 'flex', alignItems: 'center', borderLeft: '1px solid #27272a', paddingLeft: '1.5rem' }}>
               <Clock size={16} color="#71717a" style={{ marginRight: '8px' }} />
               <div className="noc-time">{currentTime.toLocaleTimeString()}</div>
               <button className="noc-exit-btn" onClick={() => setNocMode(false)}>Exit TV Mode</button>
             </div>
           </div>
        </div>
        
        <div className="noc-content">
           <div className="noc-main">
              <div className="noc-stats-row">
                 <div className="noc-stat-card">
                   <div className="noc-stat-label">Total Endpoints</div>
                   <div className="noc-stat-value">{websites.length}</div>
                 </div>
                 <div className={`noc-stat-card ${downCount > 0 ? 'danger' : 'success'}`}>
                   <div className="noc-stat-label">Network Status</div>
                   <div className="noc-stat-value" style={{ color: downCount > 0 ? '#ef4444' : '#4ade80' }}>
                     {downCount > 0 ? 'DEGRADED' : 'NOMINAL'}
                   </div>
                 </div>
                 <div className="noc-stat-card" style={{borderColor: '#27272a'}}>
                   <div className="noc-stat-label">Total Active Users</div>
                   <div className="noc-stat-value" style={{color: '#a78bfa'}}>{globalActiveUsers.toLocaleString()}</div>
                 </div>
              </div>
              
              <div className="noc-charts-row">
                <div className="noc-chart-card">
                   <div className="noc-chart-title">Global Latency Trend</div>
                   <ResponsiveContainer width="100%" height="100%">
                     <AreaChart data={aggregatedLogs}>
                       <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                       <YAxis stroke="#52525b" tick={{fontSize: 12}} />
                       <Area 
                         type="monotone" 
                         dataKey="avg_latency" 
                         stroke="#3b82f6" 
                         fill="rgba(59, 130, 246, 0.1)" 
                         strokeWidth={2}
                       />
                     </AreaChart>
                   </ResponsiveContainer>
                </div>
                
                <div className="noc-chart-card">
                   <div className="noc-chart-title">System Radar</div>
                   <ResponsiveContainer width="100%" height="100%">
                     <RadarChart cx="50%" cy="50%" outerRadius="70%" data={nocRadarData}>
                       <PolarGrid stroke="#27272a" />
                       <PolarAngleAxis dataKey="subject" tick={{ fill: '#a1a1aa', fontSize: 10 }} />
                       <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                       <Radar name="System" dataKey="A" stroke="#10b981" fill="#10b981" fillOpacity={0.2} strokeWidth={2} />
                     </RadarChart>
                   </ResponsiveContainer>
                </div>
              </div>
           </div>
           
           <div className="noc-side">
              {websites.map(site => {
                const siteLogs = logs[site.id] || [];
                const logWithTelemetry = siteLogs.slice().reverse().find(l => l && l.cpu_usage !== null && l.cpu_usage !== undefined);
                const latestLog = logWithTelemetry || siteLogs[siteLogs.length - 1] || {};
                const hasTelemetry = latestLog.cpu_usage !== null && latestLog.cpu_usage !== undefined;
                
                return (
                  <div key={site.id} className={`noc-status-box ${site.status}`}>
                    <div>
                       <div className="noc-status-name" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                         <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: site.status === 'up' ? '#22c55e' : '#ef4444' }}></div>
                         {site.name}
                       </div>
                       {hasTelemetry && (
                         <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', gap: '8px'}}>
                           <span><Users size={10} style={{verticalAlign:'middle'}}/> {latestLog.active_users}</span>
                           <span><Cpu size={10} style={{verticalAlign:'middle'}}/> {latestLog.cpu_usage}%</span>
                         </div>
                       )}
                    </div>
                    <div className="noc-status-ms">
                       {site.status === 'down' ? 'OFFLINE' : (latestLog && latestLog.response_time !== undefined ? `${latestLog.response_time}ms` : '---')}
                    </div>
                  </div>
                )
              })}
           </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="logo-area">
          <Globe className="logo-icon" size={24} />
          <span className="logo-text">Orbit.HQ</span>
        </div>
        <nav className="side-nav">
          <button 
            className={`nav-item ${currentView === 'overview' ? 'active' : ''}`}
            onClick={() => setCurrentView('overview')}
          >
            <LayoutDashboard size={18}/> Overview
          </button>
          <button 
            className={`nav-item ${currentView === 'analytics' ? 'active' : ''}`}
            onClick={() => setCurrentView('analytics')}
          >
            <BarChart3 size={18}/> Analytics
          </button>
          <button className="nav-item">
            <Server size={18}/> Services
          </button>
          <button className="nav-item">
            <Settings size={18}/> Settings
          </button>
        </nav>
      </aside>
      
      {/* Main Content */}
      <main className="main-content">
        <header className="top-header">
           <div className="search-bar">
             <Search size={16} color="var(--text-muted)" />
             <input type="text" placeholder="Search services or endpoints..." />
           </div>
           <div className="header-actions">
             <button className="btn-outline" onClick={() => setNocMode(true)}>
               <Monitor size={16} /> NOC Mode
             </button>
             <button className="icon-btn"><Bell size={18} /></button>
             <div className="avatar">AD</div>
           </div>
        </header>

        <div className="dashboard-scroll">
          <div className="dashboard-container-inner">
             <div className="page-header">
               <div>
                 <h1 className="page-title">{currentView === 'overview' ? 'Infrastructure Health' : 'Systems Analytics'}</h1>
                 <p className="page-subtitle">
                   {currentView === 'overview' ? 'Real-time telemetry and service status monitoring' : 'Deep dive into performance metrics and latency trends'}
                 </p>
               </div>
               <button className="btn-primary" onClick={() => setShowModal(true)}>
                 <Plus size={16}/> Add Service
               </button>
             </div>
             
             {currentView === 'overview' && (
               <>
                 <div className="stats-grid">
                    <div className="stat-card">
                       <div className="stat-icon icon-blue"><Server size={24}/></div>
                       <div className="stat-info">
                         <span className="stat-label">Total Services</span>
                         <span className="stat-value">{websites.length}</span>
                         <span className="stat-sub" style={{color: 'var(--text-muted)'}}>Active Endpoints</span>
                       </div>
                    </div>
                    <div className="stat-card">
                       <div className="stat-icon icon-purple"><Users size={24}/></div>
                       <div className="stat-info">
                         <span className="stat-label">Total Active Users</span>
                         <span className="stat-value">{globalActiveUsers.toLocaleString()}</span>
                         <span className="stat-sub" style={{color: 'var(--text-muted)'}}>Across tracked apps</span>
                       </div>
                    </div>
                    <div className="stat-card">
                       <div className="stat-icon icon-orange"><BarChart3 size={24}/></div>
                       <div className="stat-info">
                         <span className="stat-label">Avg Latency (Global)</span>
                         <span className="stat-value">{globalAvg}ms</span>
                         <span className="stat-sub" style={{color: 'var(--text-muted)'}}>Across all regions</span>
                       </div>
                    </div>
                    <div className="stat-card">
                       <div className="stat-icon icon-green"><Activity size={24}/></div>
                       <div className="stat-info">
                         <span className="stat-label">Global Status</span>
                         <span className="stat-value" style={{ fontSize: '1.25rem', color: downCount > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                           {websites.length === 0 ? 'No Data' : downCount === 0 ? 'All Operational' : `${downCount} Degraded`}
                         </span>
                         <span className="stat-sub">Updated just now</span>
                       </div>
                    </div>
                 </div>

                 <div className="data-table-card">
                    <div className="data-table-header">
                       <div className="data-table-title">Monitored Endpoints & Telemetry</div>
                    </div>
                    {loading ? (
                       <div style={{ padding: '3rem' }}><div className="loading-spinner"></div></div>
                    ) : websites.length === 0 ? (
                       <div className="empty-state">
                         <Server size={48} style={{ margin: '0 auto 1rem', opacity: 0.2 }} />
                         <h3>No services configured</h3>
                         <p>Click "Add Service" to start monitoring your infrastructure.</p>
                       </div>
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Status</th>
                            <th>Service Name</th>
                            <th>Usage / Telemetry</th>
                            <th>Average Latency</th>
                            <th>Trend (Last 50 Pings)</th>
                            <th style={{width: '60px', textAlign: 'right'}}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {websites.map(site => {
                            const siteLogs = logs[site.id] || [];
                            // Find the most recent log that has telemetry, or fallback to the last log
                            const logWithTelemetry = siteLogs.slice().reverse().find(l => l && l.cpu_usage !== null && l.cpu_usage !== undefined);
                            const latestLog = logWithTelemetry || siteLogs[siteLogs.length - 1] || {};
                            const avgResponse = siteLogs.length > 0 
                              ? Math.round(siteLogs.reduce((acc, curr) => acc + curr.response_time, 0) / siteLogs.length) 
                              : 0;
                            const hasTelemetry = latestLog.cpu_usage !== null && latestLog.cpu_usage !== undefined;

                            return (
                              <tr key={site.id}>
                                <td>
                                   <div className={`status-badge ${site.status}`}>
                                     <div className="status-dot"></div>
                                     {site.status || 'Pending'}
                                   </div>
                                </td>
                                <td>
                                   <div className="service-name-cell">
                                     {editingId === site.id ? (
                                       <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                         <input 
                                           type="text" 
                                           className="form-input" 
                                           style={{ padding: '4px 8px', fontSize: '0.875rem', height: '28px', margin: 0, width: '100%' }}
                                           value={editNameValue} 
                                           onChange={(e) => setEditNameValue(e.target.value)}
                                           placeholder="Service Name"
                                           autoFocus
                                         />
                                         <input 
                                           type="text" 
                                           className="form-input" 
                                           style={{ padding: '4px 8px', fontSize: '0.875rem', height: '28px', margin: 0, width: '100%' }}
                                           value={editUrlValue} 
                                           onChange={(e) => setEditUrlValue(e.target.value)}
                                           placeholder="URL"
                                           onKeyDown={(e) => e.key === 'Enter' && handleEditSave(site.id)}
                                         />
                                         <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                                           <button className="icon-btn" onClick={() => handleEditSave(site.id)} style={{ color: 'var(--color-brand)' }}>
                                             <Check size={16} />
                                           </button>
                                           <button className="icon-btn" onClick={() => setEditingId(null)}>
                                             <X size={16} />
                                           </button>
                                         </div>
                                       </div>
                                     ) : (
                                       <>
                                         <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                           <span className="service-name">{site.name}</span>
                                           <button 
                                             className="icon-btn" 
                                             style={{ padding: '2px', opacity: 0.5 }} 
                                             onClick={() => handleEditStart(site.id, site.name, site.url)}
                                           >
                                             <Edit2 size={12} />
                                           </button>
                                         </div>
                                         <a href={site.url} target="_blank" rel="noreferrer" className="service-url" style={{ textDecoration: 'none' }}>
                                           {site.url} <ExternalLink size={10} style={{ marginLeft: '2px' }}/>
                                         </a>
                                       </>
                                     )}
                                   </div>
                                </td>
                                <td>
                                   {hasTelemetry ? (
                                      <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                                         <div style={{fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px'}}>
                                           <Users size={12} color="var(--color-brand)"/> <span style={{fontWeight:600}}>{latestLog.active_users}</span> users
                                         </div>
                                         <div style={{fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)'}}>
                                           <Cpu size={12}/> {latestLog.cpu_usage}% CPU | {Math.round(latestLog.memory_usage)}MB Mem
                                         </div>
                                      </div>
                                   ) : (
                                      <span style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>No Advanced Telemetry</span>
                                   )}
                                </td>
                                <td>
                                   <div className="latency-value">{avgResponse > 0 ? avgResponse : '-'}ms</div>
                                   <div className="latency-sub">Avg Response</div>
                                </td>
                                <td>
                                   <div className="sparkline-container">
                                     {siteLogs.length > 0 ? (
                                       <ResponsiveContainer width="100%" height="100%">
                                         <AreaChart data={siteLogs}>
                                           <YAxis domain={['auto', 'auto']} hide />
                                           <Tooltip 
                                             contentStyle={{ background: '#1A202C', border: '1px solid #333F54', borderRadius: '6px', color: '#fff', fontSize: '0.75rem', padding: '4px 8px' }}
                                             labelStyle={{ display: 'none' }}
                                             itemStyle={{ color: '#fff' }}
                                             formatter={(value) => [`${value}ms`, 'Latency']}
                                             cursor={{ stroke: 'rgba(255,255,255,0.1)' }}
                                           />
                                           <Area 
                                             type="monotone" 
                                             dataKey="response_time" 
                                             stroke={site.status === 'up' ? '#10B981' : (site.status === 'down' ? '#EF4444' : '#3B82F6')} 
                                             fill={site.status === 'up' ? 'rgba(16, 185, 129, 0.1)' : (site.status === 'down' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(59, 130, 246, 0.1)')}
                                             strokeWidth={2} 
                                             isAnimationActive={false}
                                           />
                                         </AreaChart>
                                       </ResponsiveContainer>
                                     ) : (
                                       <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Waiting...</span>
                                     )}
                                   </div>
                                </td>
                                <td style={{textAlign: 'right'}}>
                                  <button 
                                    className="icon-btn" 
                                    onClick={() => handleDelete(site.id)}
                                    style={{color: 'var(--color-danger)', opacity: 0.7}}
                                    title="Delete Endpoint"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                 </div>
               </>
             )}

             {currentView === 'analytics' && (
                <div className="analytics-grid">
                   <div className="chart-card">
                      <div className="chart-title">Aggregated System Latency</div>
                      <div className="chart-container">
                         <ResponsiveContainer width="100%" height="100%">
                           <AreaChart data={aggregatedLogs}>
                             <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                             <XAxis dataKey="index" stroke="rgba(255,255,255,0.2)" tick={false} />
                             <YAxis stroke="rgba(255,255,255,0.2)" />
                             <Tooltip 
                               contentStyle={{ background: '#151A23', border: '1px solid #333F54', borderRadius: '8px' }}
                               formatter={(value) => [`${value}ms`, 'Global Avg Latency']}
                             />
                             <Area type="monotone" dataKey="avg_latency" stroke="#8B5CF6" fill="rgba(139, 92, 246, 0.2)" strokeWidth={3} />
                           </AreaChart>
                         </ResponsiveContainer>
                      </div>
                   </div>
                   <div className="chart-card" style={{ gap: '1rem' }}>
                      <div className="chart-title" style={{marginBottom: 0}}>Slowest Services</div>
                      {websites
                        .map(site => {
                          const siteLogs = logs[site.id] || [];
                          const avg = siteLogs.length > 0 ? Math.round(siteLogs.reduce((acc, curr) => acc + curr.response_time, 0) / siteLogs.length) : 0;
                          return { ...site, avg };
                        })
                        .sort((a,b) => b.avg - a.avg)
                        .slice(0, 5)
                        .map((site, index) => (
                          <div key={site.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                             <div>
                                <div style={{fontWeight: 600}}>{index + 1}. {site.name}</div>
                                <div style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>{site.url}</div>
                             </div>
                             <div style={{fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-warning)'}}>{site.avg}ms</div>
                          </div>
                        ))
                      }
                   </div>
                </div>
             )}
          </div>
        </div>
      </main>

      {/* Add Service Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">Add New Service</h2>
              <button className="icon-btn" onClick={() => setShowModal(false)}><X size={20}/></button>
            </div>
            <form onSubmit={handleAdd}>
              <div className="form-group">
                <label>Service Name</label>
                <input 
                  type="text"
                  placeholder="e.g. Authentication API" 
                  value={newName} 
                  onChange={e => setNewName(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div className="form-group">
                <label>Endpoint URL</label>
                <input 
                  type="url"
                  placeholder="https://api.example.com/health" 
                  value={newUrl} 
                  onChange={e => setNewUrl(e.target.value)}
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={adding}>
                  {adding ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

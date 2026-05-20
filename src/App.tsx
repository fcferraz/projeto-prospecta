import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { Users, Settings, LogOut, Search, Bell, Mail } from 'lucide-react';
import { supabase } from './services/supabase';
import { Login } from './pages/Login';
import { ResetPassword } from './pages/ResetPassword';
import { Settings as SettingsPage } from './pages/Settings';
import { Scrape } from './pages/Scrape';
import { Leads } from './pages/Leads';

function Sidebar() {
  const location = useLocation();
  
  const isActive = (path: string) => location.pathname === path;

  return (
    <aside className="sidebar">
      <div className="logo">
        <div className="logo-icon">P</div>
      </div>
      
      <nav className="nav-menu">
        <Link to="/leads" className={`nav-item ${isActive('/leads') || isActive('/') ? 'active' : ''}`}>
          <Users size={24} />
        </Link>
        <Link to="/scrape" className={`nav-item ${isActive('/scrape') ? 'active' : ''}`}>
          <Search size={24} />
        </Link>
        <Link to="/settings" className={`nav-item ${isActive('/settings') ? 'active' : ''}`}>
          <Settings size={24} />
        </Link>
      </nav>

      <div className="nav-bottom">
        <button className="nav-item logout" onClick={() => supabase.auth.signOut()}>
          <LogOut size={24} />
        </button>
      </div>
    </aside>
  );
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function Topbar({ userEmail }: { userEmail?: string }) {
  const rawName = userEmail ? userEmail.split('@')[0] : 'Usuário';
  const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const encodedName = encodeURIComponent(name);

  return (
    <header className="topbar">
      <div className="greeting">
        <h1>{getGreeting()}, {name}</h1>
        <p>Pronto para prospectar novos clientes?</p>
      </div>

      <div className="topbar-actions">
        <div className="action-icons">
          <button className="icon-btn">
            <Bell size={20} />
          </button>
          <button className="icon-btn">
            <Mail size={20} />
          </button>
        </div>
        <div className="user-profile">
          <img 
            src={`https://ui-avatars.com/api/?name=${encodedName}&background=4A3AFF&color=fff`} 
            alt="User Avatar" 
            className="avatar" 
          />
        </div>
      </div>
    </header>
  );
}

function App() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isRecovering, setIsRecovering] = useState(
    typeof window !== 'undefined' && window.location.pathname === '/reset-password'
  );

  useEffect(() => {
    // Buscar sessão atual ao montar
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // Escutar mudanças de autenticação (login, logout, recuperação de senha)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovering(true);
      }
      if (event === 'SIGNED_OUT') {
        setIsRecovering(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return <div className="login-wrapper" style={{color: 'var(--text-muted)'}}>Carregando Prospecta...</div>;
  }

  if (isRecovering) {
    return <ResetPassword />;
  }

  if (!session) {
    return <Login />;
  }

  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />

        <main className="main-content">
          <Topbar userEmail={session?.user?.email} />

          <div className="content-area">
            <Routes>
              <Route path="/" element={<Navigate to="/leads" replace />} />
              <Route path="/leads" element={<Leads />} />
              <Route path="/scrape" element={<Scrape />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </div>
        </main>
      </div>

      <style>{`
        /* Full Screen App Layout */
        .app-layout {
          display: flex;
          width: 100%;
          min-height: 100vh;
        }

        /* Sidebar Styling (Floating/Pill look like the image) */
        .sidebar {
          width: 100px;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 2rem 0;
          gap: 2rem;
          /* Remove borders, let it blend into the background */
        }

        .logo-icon {
          width: 48px;
          height: 48px;
          background-color: var(--accent-primary);
          color: white;
          border-radius: var(--radius-full);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 1.5rem;
          box-shadow: 0 4px 14px rgba(74, 58, 255, 0.4);
        }

        .nav-menu {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
          flex: 1;
        }

        .nav-item {
          width: 56px;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-full);
          color: var(--text-muted);
          text-decoration: none;
          transition: all 0.3s ease;
          background: var(--bg-card);
          box-shadow: var(--shadow-sm);
        }

        .nav-item:hover {
          color: var(--text-main);
          box-shadow: var(--shadow-md);
          transform: translateY(-2px);
        }

        .nav-item.active {
          background-color: var(--accent-primary);
          color: white;
          box-shadow: 0 4px 14px rgba(74, 58, 255, 0.3);
        }

        .nav-bottom {
          margin-top: auto;
        }

        .logout {
          background: transparent;
          box-shadow: none;
        }
        
        .logout:hover {
          color: #EF4444;
          background-color: #FEE2E2;
          box-shadow: var(--shadow-sm);
        }

        /* Main Content */
        .main-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          padding-right: 2rem;
          padding-bottom: 2rem;
        }

        /* Topbar */
        .topbar {
          padding: 2rem 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .greeting h1 {
          font-size: 1.75rem;
          margin-bottom: 0.25rem;
          letter-spacing: -0.02em;
        }

        .greeting p {
          font-size: 0.875rem;
        }

        .topbar-actions {
          display: flex;
          align-items: center;
          gap: 1.5rem;
        }

        .action-icons {
          display: flex;
          gap: 0.75rem;
        }

        .icon-btn {
          width: 44px;
          height: 44px;
          border-radius: var(--radius-full);
          background-color: var(--bg-card);
          color: var(--text-main);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: var(--shadow-sm);
          transition: all 0.2s;
        }

        .icon-btn:hover {
          box-shadow: var(--shadow-md);
          transform: translateY(-1px);
        }

        .avatar {
          width: 48px;
          height: 48px;
          border-radius: var(--radius-full);
          object-fit: cover;
          box-shadow: var(--shadow-sm);
        }

        /* Content Area & Cards */
        .content-area {
          flex: 1;
        }

        .dashboard-grid {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .stat-cards {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1.5rem;
        }

        .card {
          background-color: var(--bg-card);
          border-radius: var(--radius-xl);
          padding: 1.5rem;
          box-shadow: var(--shadow-md);
          border: 1px solid rgba(255,255,255,0.5); /* Subtle border for glass effect */
        }

        .stat-card {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .stat-header {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          color: var(--text-muted);
        }

        .stat-icon {
          color: var(--text-main);
        }

        .stat-value {
          display: flex;
          align-items: baseline;
          gap: 1rem;
        }

        .stat-value h2 {
          font-size: 2.5rem;
          font-weight: 600;
          letter-spacing: -0.02em;
        }

        .trend {
          font-size: 0.875rem;
          font-weight: 500;
        }

        .trend.positive {
          color: #10B981;
        }

        /* Main Grid (Left content / Right sidebar) */
        .main-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1.5rem;
        }

        .card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1.5rem;
        }

        .card-header h3 {
          font-size: 1.125rem;
          font-weight: 600;
        }

        .card-body {
          min-height: 200px;
        }

        .big-card {
          grid-column: span 2;
          min-height: 400px;
        }
        
        .side-card {
          grid-column: span 1;
        }


      `}</style>
    </BrowserRouter>
  );
}

export default App;

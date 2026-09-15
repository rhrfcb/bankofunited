import { useState } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import LandingPage from '@/pages/LandingPage';
import LoginPage, { RegisterSuccessPage } from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import CustomerDashboard from '@/pages/CustomerDashboard';
import AdminPanel from '@/pages/AdminPanel';

type Page = 'home' | 'login' | 'register' | 'register-success' | 'dashboard' | 'admin';

function AppContent() {
  const { customer } = useAuth();
  const [page, setPage] = useState<Page>('home');
  const [registeredAccount, setRegisteredAccount] = useState('');

  const navigate = (p: string) => {
    setPage(p as Page);
    window.scrollTo(0, 0);
  };

  // Guard: if trying to access dashboard/admin without being logged in, redirect to login
  if ((page === 'dashboard' || page === 'admin') && !customer) {
    return <LoginPage onNavigate={navigate} />;
  }

  // Guard: if logged in and trying to access login/register, send to dashboard
  if ((page === 'login' || page === 'register') && customer) {
    return customer.is_admin ? <AdminPanel onNavigate={navigate} /> : <CustomerDashboard onNavigate={navigate} />;
  }

  switch (page) {
    case 'home':
      return <LandingPage onNavigate={navigate} />;
    case 'login':
      return <LoginPage onNavigate={navigate} />;
    case 'register':
      return (
        <RegisterPage
          onNavigate={navigate}
          onRegisterSuccess={(accountNumber) => {
            setRegisteredAccount(accountNumber);
            setPage('register-success');
          }}
        />
      );
    case 'register-success':
      return <RegisterSuccessPage accountNumber={registeredAccount} onNavigate={navigate} />;
    case 'dashboard':
      return <CustomerDashboard onNavigate={navigate} />;
    case 'admin':
      return <AdminPanel onNavigate={navigate} />;
    default:
      return <LandingPage onNavigate={navigate} />;
  }
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;

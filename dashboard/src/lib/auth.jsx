import { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authAPI } from './api';
import { toast } from '@/components/shadcn/toast';
import { BootScreen } from '../components/ui/Skeleton';
import NoSiteYet from '../pages/NoSiteYet';
import SiteSuspended from '../pages/SiteSuspended';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Restore only sessions the API still accepts. A token in localStorage is
  // not proof that it has not expired or been revoked.
  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      try {
      const storedToken = localStorage.getItem('auth_token');

        if (storedToken) {
          const response = await authAPI.getMe();
          const currentUser = response.data.data;

          if (active) {
            setToken(storedToken);
            setUser(currentUser);
            setIsAuthenticated(true);
            localStorage.setItem('user', JSON.stringify(currentUser));
          }
        }
      } catch (error) {
        console.error('Error restoring session:', error);
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    restoreSession();

    return () => { active = false; };
  }, []);

  const adopt = (newToken, userData) => {
    setToken(newToken);
    setUser(userData);
    setIsAuthenticated(true);

    localStorage.setItem('auth_token', newToken);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  // Signs up for TuxCMS Cloud; an invitation's token joins its site at once.
  const register = async (data) => {
    const response = await authAPI.register(data);
    adopt(response.data.token, response.data.data);
    return response.data;
  };

  // Takes the account as the API now has it, after a change such as a new site.
  const refresh = async () => {
    const response = await authAPI.getMe();
    setUser(response.data.data);
    localStorage.setItem('user', JSON.stringify(response.data.data));
    return response.data.data;
  };

  const login = async (email, password) => {
    try {
      const response = await authAPI.login(email, password);
      adopt(response.data.token, response.data.data);

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || 'Login failed';
      toast.add({ type: 'error', title: message });
      throw error;
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout API error:', error);
    } finally {
      setUser(null);
      setToken(null);
      setIsAuthenticated(false);

      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');

      navigate('/login');
    }
  };

  // Whether the signed-in person's role allows something; the API checks too.
  const can = (permission) => Boolean(user?.permissions?.includes(permission));

  // Signs in with the one-time code from the control panel.
  const enter = async (code) => {
    const response = await authAPI.enter(code);
    adopt(response.data.token, response.data.data);
    return response.data;
  };

  const value = { user, token, isLoading, isAuthenticated, login, register, refresh, enter, logout, can };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/login');
    }
  }, [isAuthenticated, isLoading, navigate]);

  if (isLoading) {
    return <BootScreen />;
  }

  if (!isAuthenticated) return null;

  // In TuxCMS Cloud an account starts with no site: it confirms its email,
  // then names one.
  return <SiteGate>{children}</SiteGate>;
};

const SiteGate = ({ children }) => {
  const { user } = useAuth();
  if (user?.cloud && !user.site) return <NoSiteYet />;
  if (user?.cloud && user.site.suspended && !user.is_owner) return <SiteSuspended />;
  return children;
};

/** Opens the dashboard afresh, so every screen reads the site now chosen. */
export const reopenDashboard = () => {
  window.location.assign(`${import.meta.env.BASE_URL}dashboard`);
};

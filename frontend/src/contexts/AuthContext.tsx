import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';

interface User {
  id: string;
  username?: string;
  email: string;
  role?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (user: User) => void;
  isAuthenticated: boolean;
}


const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const loadUserData = async () => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (storedToken) {
        setToken(storedToken);
        // Сначала используем сохраненные данные для быстрого отображения
        if (storedUser) {
          try {
            const parsedUser = JSON.parse(storedUser);
            setUser(parsedUser);
          } catch (e) {
            // Игнорируем ошибки парсинга
          }
        }
        // Затем загружаем свежий профиль для получения актуальной роли
        try {
          const profile = await api.getProfile();
          const userData = {
            id: profile.id,
            username: profile.username,
            email: profile.email,
            role: profile.role || 'user',
          };
          setUser(userData);
          localStorage.setItem('user', JSON.stringify(userData));
        } catch (error) {
          // Если не удалось загрузить, используем сохраненные данные (уже установлены выше)
          console.warn('Failed to load fresh profile, using cached data:', error);
        }
      } else if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (e) {
          // Игнорируем ошибки парсинга
        }
      }
    };
    
    loadUserData();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.login(email, password);

    localStorage.setItem('token', response.token);

    // Загружаем полный профиль пользователя
    try {
      const profile = await api.getProfile();
      const userData = { 
        id: profile.id || response.user_id || '', 
        username: profile.username,
        email: profile.email || email,
        role: profile.role || 'user'
      }; 
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
    } catch (error) {
      // Если не удалось загрузить профиль, используем базовые данные
      const userData = { 
        id: response.user_id || '', 
        email 
      }; 
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
    }

    setToken(response.token);
    navigate('/tracks');
  };


  const register = async (username: string, email: string, password: string) => {
  await api.register(username, email, password);
  await login(email, password);
  };



  const updateUser = useCallback((updatedUser: User) => {
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  }, []);

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    navigate('/login');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        register,
        logout,
        updateUser,
        isAuthenticated: !!token,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types/user';
import { authService } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  loginAsDemoUser: () => Promise<void>;
  markProfileCompleted: (completed?: boolean) => void;
  syncDisplayName: (fullName: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    // Initialize session from localStorage or load default demo user
    const existing = authService.getCurrentUser();
    if (existing) {
      setUser(existing);
    } else {
      // Pre-load demo user for seamless offline hackathon testing
      const demo = authService.getDemoUser();
      setUser(demo);
    }
    setIsLoading(false);
  }, []);

  const login = async (email: string, pass: string) => {
    setIsLoading(true);
    try {
      const loggedUser = await authService.login(email, pass);
      setUser(loggedUser);
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (name: string, email: string, pass: string) => {
    setIsLoading(true);
    try {
      const registeredUser = await authService.register(name, email, pass);
      setUser(registeredUser);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await authService.logout();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const loginAsDemoUser = async () => {
    setIsLoading(true);
    try {
      const demo = await authService.loginAsDemoUser();
      setUser(demo);
    } finally {
      setIsLoading(false);
    }
  };

  const markProfileCompleted = (completed = true) => {
    const updated = authService.updateProfileStatus(completed);
    if (updated) {
      setUser(updated);
    }
  };

  const syncDisplayName = (fullName: string) => {
    const trimmed = fullName.trim();
    if (!trimmed) return;
    setUser((prev) => {
      if (!prev || prev.name === trimmed) return prev;
      const updated: User = { ...prev, name: trimmed };
      try {
        localStorage.setItem('scholarpath_user', JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        loginAsDemoUser,
        markProfileCompleted,
        syncDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

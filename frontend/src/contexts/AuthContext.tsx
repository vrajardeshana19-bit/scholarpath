import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types/user';
import { authService } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<User>;
  register: (name: string, email: string, pass: string) => Promise<User>;
  logout: () => Promise<void>;
  loginAsDemoUser: () => Promise<User>;
  markProfileCompleted: (completed?: boolean) => void;
  syncDisplayName: (fullName: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    // Restore active session only if user previously signed in / signed up.
    // Never auto-login first-time visitors with a pre-filled sample account.
    const existing = authService.getCurrentUser();
    if (existing) {
      setUser(existing);
    }
    setIsLoading(false);
  }, []);

  const login = async (email: string, pass: string): Promise<User> => {
    setIsLoading(true);
    try {
      const loggedUser = await authService.login(email, pass);
      setUser(loggedUser);
      return loggedUser;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (name: string, email: string, pass: string): Promise<User> => {
    setIsLoading(true);
    try {
      const registeredUser = await authService.register(name, email, pass);
      setUser(registeredUser);
      return registeredUser;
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

  const loginAsDemoUser = async (): Promise<User> => {
    setIsLoading(true);
    try {
      const demo = await authService.loginAsDemoUser();
      setUser(demo);
      return demo;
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

import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute, AuthHomeRedirect } from '../components/auth/ProtectedRoute';
import { QuickCheckPage } from '../pages/QuickCheckPage';
import { WizardPage } from '../pages/WizardPage';
import { HomePage } from '../pages/HomePage';
import { ExplorePage } from '../pages/ExplorePage';
import { SchemeDetailPage } from '../pages/SchemeDetailPage';
import { ComparePage } from '../pages/ComparePage';
import { PlanPage } from '../pages/PlanPage';
import { ApplicationsPage } from '../pages/ApplicationsPage';
import { PassportPage } from '../pages/PassportPage';
import { SavedPage } from '../pages/SavedPage';
import { ProfilePage } from '../pages/ProfilePage';
import { HouseholdPage } from '../pages/HouseholdPage';
import { NotFoundPage } from '../pages/NotFoundPage';

// Authentication Pages
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <AuthHomeRedirect />,
      },
      {
        path: 'login',
        element: <LoginPage />,
      },
      {
        path: 'register',
        element: <RegisterPage />,
      },
      {
        path: 'forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: 'quick-check',
        element: <QuickCheckPage />,
      },
      {
        path: 'wizard',
        element: (
          <ProtectedRoute>
            <WizardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'home',
        element: (
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'explore',
        element: (
          <ProtectedRoute>
            <ExplorePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'schemes/:slug',
        element: (
          <ProtectedRoute>
            <SchemeDetailPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'compare',
        element: (
          <ProtectedRoute>
            <ComparePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'plan',
        element: (
          <ProtectedRoute>
            <PlanPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'applications',
        element: (
          <ProtectedRoute>
            <ApplicationsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'passport',
        element: (
          <ProtectedRoute>
            <PassportPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'saved',
        element: (
          <ProtectedRoute>
            <SavedPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'profile',
        element: (
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'household',
        element: (
          <ProtectedRoute>
            <HouseholdPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '404',
        element: <NotFoundPage />,
      },
      {
        path: '*',
        element: <Navigate to="/404" replace />,
      },
    ],
  },
]);

import { Suspense, useEffect } from 'react';
import { lazyPage, preloadPages } from './lib/lazyPage';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './lib/auth';
import DashboardLayout from './layouts/DashboardLayout';
import Login from './pages/Login';
import Enter from './pages/Enter';
import Signup from './pages/Signup';
import Invite from './pages/Invite';
import { ListSkeleton } from './components/ui/Skeleton';
import { Skeleton } from '@/components/shadcn/skeleton';
import FieldCaret from './components/ui/FieldCaret';

const Dashboard = lazyPage(() => import('./pages/Dashboard'));
const Pages = lazyPage(() => import('./pages/placeholders/Pages'));
const PageEditor = lazyPage(() => import('./pages/PageEditor'));
const Media = lazyPage(() => import('./pages/placeholders/Media'));
const Settings = lazyPage(() => import('./pages/placeholders/Settings'));
const Api = lazyPage(() => import('./pages/Api'));
const SEO = lazyPage(() => import('./pages/placeholders/SEO'));
const Jobs = lazyPage(() => import('./pages/Jobs'));
const Blog = lazyPage(() => import('./pages/Blog'));
const PostEditor = lazyPage(() => import('./pages/PostEditor'));
const Applications = lazyPage(() => import('./pages/Applications'));
const Enquiries = lazyPage(() => import('./pages/Enquiries'));
const Users = lazyPage(() => import('./pages/Users'));
const Deployments = lazyPage(() => import('./pages/Deployments'));
const SitePeople = lazyPage(() => import('./pages/SitePeople'));
const Spam = lazyPage(() => import('./pages/Spam'));
const Waitlist = lazyPage(() => import('./pages/Waitlist'));

const Deferred = ({ children }) => (
  <Suspense fallback={<div className="space-y-5"><Skeleton className="h-6 w-40" /><ListSkeleton /></div>}>
    {children}
  </Suspense>
);

function App() {
  // Every screen's code arrives while the dashboard is idle, so moving to a
  // screen never waits on it.
  useEffect(() => { preloadPages(); }, []);
  return (
    <>
      {/* The gliding text cursor in every text field. */}
      <FieldCaret />
      <Routes>
        {/* Public routes. Signing up and invitations are TuxCMS Cloud only;
            the API refuses them on a self-hosted site. */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/invite" element={<Invite />} />
        {/* Where the control panel sends its overall admin, with a one-time code */}
        <Route path="/enter" element={<Enter />} />

        {/* Redirect root to dashboard */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* Full-screen visual page editor (outside the dashboard chrome) */}
        <Route
          path="/dashboard/pages/create"
          element={<ProtectedRoute><Deferred><PageEditor /></Deferred></ProtectedRoute>}
        />
        <Route
          path="/dashboard/pages/:id/edit"
          element={<ProtectedRoute><Deferred><PageEditor /></Deferred></ProtectedRoute>}
        />

        {/* Full-screen post editor, like the page editor */}
        <Route
          path="/dashboard/blog/create"
          element={<ProtectedRoute><Deferred><PostEditor /></Deferred></ProtectedRoute>}
        />
        <Route
          path="/dashboard/blog/:id/edit"
          element={<ProtectedRoute><Deferred><PostEditor /></Deferred></ProtectedRoute>}
        />

        {/* Protected Dashboard Routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Deferred><Dashboard /></Deferred>} />
          <Route path="pages" element={<Deferred><Pages /></Deferred>} />
          <Route path="blog" element={<Deferred><Blog /></Deferred>} />
          <Route path="jobs" element={<Deferred><Jobs /></Deferred>} />
          <Route path="applications" element={<Deferred><Applications /></Deferred>} />
          <Route path="enquiries" element={<Deferred><Enquiries /></Deferred>} />
          <Route path="waitlist" element={<Deferred><Waitlist /></Deferred>} />
          <Route path="media" element={<Deferred><Media /></Deferred>} />
          <Route path="settings" element={<Deferred><Settings /></Deferred>} />
          <Route path="api" element={<Deferred><Api /></Deferred>} />
          <Route path="seo" element={<Deferred><SEO /></Deferred>} />
          <Route path="users" element={<Deferred><Users /></Deferred>} />
          <Route path="deployments" element={<Deferred><Deployments /></Deferred>} />
          <Route path="deployments/:id/people" element={<Deferred><SitePeople /></Deferred>} />
          <Route path="spam" element={<Deferred><Spam /></Deferred>} />
        </Route>

        {/* Catch all - redirect to dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './AppContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Buildings from './pages/Buildings';
import Accounting from './pages/Accounting';
import Contracts from './pages/Contracts';
import Notifications from './pages/Notifications';
import Tenants from './pages/Tenants';
import Maintenance from './pages/Maintenance';
import Settings from './pages/Settings';
import Reports from './pages/Reports';
import Apartments from './pages/Apartments';

export default function App() {
  // Handle GitHub Pages subpaths automatically
  const basename = window.location.pathname.split('/')[1] ? `/${window.location.pathname.split('/')[1]}` : '/';

  return (
    <AppProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="buildings" element={<Buildings />} />
            <Route path="apartments" element={<Apartments />} />
            <Route path="accounting" element={<Accounting />} />
            <Route path="treasuries" element={<Accounting defaultTab="treasuries" />} />
            <Route path="contracts" element={<Contracts />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="tenants" element={<Tenants />} />
            <Route path="maintenance" element={<Maintenance />} />
            <Route path="settings" element={<Settings />} />
            <Route path="reports" element={<Reports />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

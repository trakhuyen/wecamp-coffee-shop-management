import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { NotificationsProvider } from './components/NotificationsProvider';
import RequireAuth, { RequireOwner } from './components/RequireAuth';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import ItemDetail from './pages/ItemDetail';
import History from './pages/History';
import Suppliers from './pages/Suppliers';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Notifications from './pages/Notifications';
import Signup from './pages/Signup';
import Staff from './pages/Staff';

// One route per page file, so each feature only edits its own page and App.jsx rarely conflicts.
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route
        element={
          <RequireAuth>
            <NotificationsProvider>
              <Layout />
            </NotificationsProvider>
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="inventory/:id" element={<ItemDetail />} />
        <Route path="history" element={<History />} />
        <Route path="suppliers" element={<RequireOwner><Suppliers /></RequireOwner>} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="staff" element={<RequireOwner><Staff /></RequireOwner>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

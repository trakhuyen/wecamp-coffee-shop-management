import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import ItemDetail from './pages/ItemDetail';
import History from './pages/History';
import Suppliers from './pages/Suppliers';
import Recipes from './pages/Recipes';
import Login from './pages/Login';
import NotFound from './pages/NotFound';

// One route per page file, so each feature only edits its own page and App.jsx rarely conflicts.
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="inventory/:id" element={<ItemDetail />} />
        <Route path="history" element={<History />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

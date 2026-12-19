import { Link, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import ItemDetail from './pages/ItemDetail';
import History from './pages/History';
import Suppliers from './pages/Suppliers';
import { PageBody } from './components/PageHeader';
import { Card, EmptyState } from './components/States';

const home = (
  <Link to="/" className="text-sm font-semibold text-brand-700 hover:underline">
    Back to dashboard
  </Link>
);

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="inventory/:id" element={<ItemDetail />} />
        <Route path="history" element={<History />} />
        <Route path="suppliers" element={<Suppliers />} />

        <Route
          path="*"
          element={
            <PageBody>
              <Card>
                <EmptyState icon="search" title="Page not found" action={home} />
              </Card>
            </PageBody>
          }
        />
      </Route>
    </Routes>
  );
}
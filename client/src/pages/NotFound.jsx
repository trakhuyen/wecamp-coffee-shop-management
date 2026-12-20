// Fallback for unknown routes (#9).
import { Link } from 'react-router-dom';
import PageHeader, { PageBody } from '../components/PageHeader';
import { Card, EmptyState } from '../components/States';

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <PageBody>
        <Card>
          <EmptyState
            icon="search"
            title="This page does not exist"
            hint="Check the address, or go back to the dashboard."
            action={
              <Link to="/" className="text-sm font-semibold text-brand-700 hover:underline">
                Back to dashboard
              </Link>
            }
          />
        </Card>
      </PageBody>
    </>
  );
}

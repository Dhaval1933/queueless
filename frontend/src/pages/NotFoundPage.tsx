import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <Card
        title="Page not found"
        subtitle="The QueueLess route you requested does not exist."
      >
        <div className="flex flex-wrap gap-3">
          <Link to="/">
            <Button variant="primary">Return Home</Button>
          </Link>
          <Link to="/businesses">
            <Button variant="outline">Browse Businesses</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

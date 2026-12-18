import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, MapPin, Search, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { PLACEHOLDER_BUSINESSES } from '../../data/placeholderData';
import type { BusinessCategory } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

const CATEGORIES: ('All' | BusinessCategory)[] = [
  'All',
  'Clinic',
  'Banking',
  'Retail',
  'Government',
  'Campus',
];

export function BusinessDiscoveryPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | BusinessCategory>('All');
  const [openOnly, setOpenOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'wait' | 'queues' | 'name'>('wait');

  const filteredBusinesses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = PLACEHOLDER_BUSINESSES.filter((biz) => {
      if (category !== 'All' && biz.category !== category) return false;
      if (openOnly && !biz.isActive) return false;
      if (!query) return true;
      return (
        biz.name.toLowerCase().includes(query) ||
        biz.city.toLowerCase().includes(query) ||
        biz.description.toLowerCase().includes(query)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'queues') return b.openQueueCount - a.openQueueCount;
      if (!a.isActive && b.isActive) return 1;
      if (a.isActive && !b.isActive) return -1;
      return a.shortestWaitSec - b.shortestWaitSec;
    });
  }, [search, category, openOnly, sortBy]);

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setOpenOnly(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="info">Public Directory</Badge>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
            Discover Live Businesses &amp; Queues
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare real-time waiting times and join an active service line before you arrive.
          </p>
        </div>
        <Link to="/customer/join">
          <Button variant="outline">Join with QR Token</Button>
        </Link>
      </div>

      {/* Filters Bar */}
      <Card className="mt-6">
        <div className="grid gap-4 md:grid-cols-12 md:items-center">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by business name, city, or service..."
              className="pl-9"
              aria-label="Search businesses"
            />
          </div>

          <div className="md:col-span-3">
            <SelectInput
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'wait' | 'queues' | 'name')}
              aria-label="Sort businesses"
            >
              <option value="wait">Sort: Shortest Wait</option>
              <option value="queues">Sort: Most Open Queues</option>
              <option value="name">Sort: Name (A–Z)</option>
            </SelectInput>
          </div>

          <div className="flex items-center justify-between gap-3 md:col-span-4 md:justify-end">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#2558B8] focus:ring-[#2558B8]"
              />
              Open locations only
            </label>
            <span className="tabular-nums text-xs text-slate-500">
              {filteredBusinesses.length} results
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`cursor-pointer rounded-full border px-3.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#2558B8] bg-[#EEF4FC] text-[#1D4696]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Business Grid */}
      <div className="mt-6">
        {filteredBusinesses.length === 0 ? (
          <EmptyState
            title="No matching businesses found"
            description="No locations matched your current search term or category filter."
            actionLabel="Reset Filters"
            onAction={resetFilters}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBusinesses.map((biz) => (
              <article
                key={biz.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone="neutral">{biz.category}</Badge>
                    <Badge tone={biz.isActive ? 'success' : 'danger'} dot>
                      {biz.isActive ? 'Open' : 'Closed'}
                    </Badge>
                  </div>

                  <h2 className="mt-3.5 text-lg font-semibold text-[#0B162C]">{biz.name}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {biz.description}
                  </p>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-500">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {biz.address}, {biz.city}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>Hours: {biz.operatingHours}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Open Queues</p>
                      <p className="tabular-nums mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-900">
                        <Users className="h-3.5 w-3.5 text-[#2558B8]" />
                        {biz.openQueueCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Shortest Wait</p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                        {biz.isActive ? formatDurationSec(biz.shortestWaitSec) : 'Offline'}
                      </p>
                    </div>
                  </div>

                  <Link to={`/businesses/${biz.id}`}>
                    <Button variant="navy" className="w-full">
                      View Queues
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

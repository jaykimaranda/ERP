import { Search } from "lucide-react";
import { Dropdown } from "@/components/erp/dropdown";
import { Input } from "@/components/ui/input";

export function Toolbar({
  search, onSearch, placeholder, filter, onFilter, options, filterLabel,
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  filter: string;
  onFilter: (value: string) => void;
  options: string[];
  filterLabel: string;
}) {
  return (
    <div className="flex gap-2 md:flex-1 md:max-w-122">
      <div className="relative min-w-0 flex-1 md:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label={placeholder} placeholder={placeholder} value={search} onChange={(e) => onSearch(e.target.value)} className="bg-card pl-8" />
      </div>
      <Dropdown
        label={filterLabel} value={filter} onValue={onFilter} className="w-40 shrink-0 bg-card"
        options={options.map((o) => ({ value: o, label: o }))}
      />
    </div>
  );
}

export const matches = (search: string, ...fields: string[]) =>
  fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());

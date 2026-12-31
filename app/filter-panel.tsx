import { countFilters, type FilterOptions, type Filters, NO_FILTERS, SORTS, type Sort } from "@/lib/filters";

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  // A value from the URL stays selected, even when no item has it any more.
  const listed = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Any</option>
        {listed.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

export function FilterPanel({
  id,
  filters,
  options,
  onChange,
}: {
  id: string;
  filters: Filters;
  options: FilterOptions;
  onChange: (filters: Filters) => void;
}) {
  const set = (changed: Partial<Filters>) => onChange({ ...filters, ...changed });

  return (
    <section id={id} className="filters fields" aria-label="Filter and sort">
      <Choice
        label="Category"
        value={filters.category}
        options={options.categories}
        onChange={(category) => set({ category })}
      />
      <Choice label="Colour" value={filters.colour} options={options.colours} onChange={(colour) => set({ colour })} />
      <Choice label="Size" value={filters.size} options={options.sizes} onChange={(size) => set({ size })} />
      <label>
        Bought from
        <input type="date" value={filters.from} onChange={(event) => set({ from: event.target.value })} />
      </label>
      <label>
        Bought to
        <input type="date" value={filters.to} onChange={(event) => set({ to: event.target.value })} />
      </label>
      <label>
        Sort by
        <select value={filters.sort} onChange={(event) => set({ sort: event.target.value as Sort })}>
          {Object.entries(SORTS).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {countFilters(filters) > 0 && (
        <button type="button" className="link" onClick={() => onChange({ ...NO_FILTERS, sort: filters.sort })}>
          Clear filters
        </button>
      )}
    </section>
  );
}

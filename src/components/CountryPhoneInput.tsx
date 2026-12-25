import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { COUNTRIES, CountryInfo, findCountryByIso } from '../data/countries';

export interface CountryPhoneValue {
  countryIso: string;
  countryCode: string;
  phone: string;
  fullNumber: string;
}

interface CountryPhoneInputProps {
  value: string;
  countryIso?: string;
  onChange: (next: CountryPhoneValue) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export const CountryPhoneInput: React.FC<CountryPhoneInputProps> = ({
  value,
  countryIso = 'PK',
  onChange,
  placeholder = '300 1234567',
  required = false,
  disabled = false,
  id,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected: CountryInfo = useMemo(() => findCountryByIso(countryIso), [countryIso]);

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    setTimeout(() => searchInputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelect = (country: CountryInfo) => {
    setOpen(false);
    setQuery('');
    const cleanPhone = value.trim();
    onChange({
      countryIso: country.iso,
      countryCode: country.dialCode,
      phone: value,
      fullNumber: cleanPhone ? `${country.dialCode} ${cleanPhone}` : country.dialCode,
    });
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const clean = raw.trim();
    onChange({
      countryIso: selected.iso,
      countryCode: selected.dialCode,
      phone: raw,
      fullNumber: clean ? `${selected.dialCode} ${clean}` : selected.dialCode,
    });
  };

  return (
    <div ref={wrapperRef} className={`relative flex w-full items-stretch ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Select country code, current ${selected.name} ${selected.dialCode}`}
        className="flex shrink-0 items-center gap-1.5 rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
      >
        <span className="text-base leading-none">{selected.flag}</span>
        <span className="tabular-nums">{selected.dialCode}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
      </button>

      <input
        id={id}
        type="tel"
        value={value}
        onChange={handlePhoneChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        className="min-w-0 flex-1 rounded-r-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
      />

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 195+ countries or code..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No matching country found.
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = country.iso === selected.iso;
                return (
                  <button
                    key={country.iso}
                    type="button"
                    onClick={() => handleSelect(country)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-base leading-none">{country.flag}</span>
                      <span className="truncate">{country.name}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] text-slate-500">
                      {country.dialCode}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-medium text-slate-500">
            {COUNTRIES.length} countries available
          </div>
        </div>
      )}
    </div>
  );
};

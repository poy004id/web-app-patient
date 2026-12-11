'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

export function HeroDoctorSearchBar() {
  const router = useRouter();
  const inputId = useId();
  const [query, setQuery] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      router.push('/jadwal-dokter');
      return;
    }
    router.push(`/jadwal-dokter?mode=dokter&q=${encodeURIComponent(q)}`);
  };

  return (
    <search>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-lg sm:flex-row sm:items-center"
      >
        <label htmlFor={inputId} className="visually-hidden">
          Cari nama dokter atau spesialisasi
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5B6B80]"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama dokter, spesialis, atau poliklinik..."
            className="min-h-[48px] w-full rounded-xl bg-transparent pl-11 pr-3 text-[15px] text-[#0F172A] placeholder:text-[#5B6B80] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="min-h-[48px] shrink-0 rounded-xl bg-[#005EB5] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#004C93] cursor-pointer"
        >
          Cari Jadwal
        </button>
      </form>
    </search>
  );
}

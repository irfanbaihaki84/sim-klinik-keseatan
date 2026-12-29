import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, RefreshCw, Volume2, ArrowLeft } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatTime } from '@/shared/utils/formatDate.js';

export default function QueueDisplayPage() {
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['queue-display'],
    queryFn: async () => {
      const res = await apiClient.get('/queue/display');
      return res.data;
    },
    refetchInterval: 5000, // Auto-refresh polling setiap 5 detik
  });

  const polis = data?.polis || [];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white">
      {/* TV Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-4">
        <div className="flex items-center gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-clinic-600 text-white shadow-lg shadow-clinic-600/30">
            <Plus className="h-7 w-7 stroke-[2.75]" />
          </span>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Klinik Sehat Harmoni — Monitor Antrean Poli
            </h1>
            <p className="text-xs text-slate-400 sm:text-sm">
              Mohon perhatikan nomor panggilan pada layar • Auto-refresh setiap 5 detik
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Segarkan
          </button>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Portal Staf
          </Link>

          <div className="text-right font-mono">
            <div className="text-2xl font-extrabold tracking-wider text-emerald-400">
              {clock.toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
            <div className="text-xs text-slate-400">
              {clock.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Big Queue Cards */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-6 md:grid-cols-2 lg:p-8">
        {polis.map((poli) => {
          const isCalling = poli.currentStatus === 'CALLED';
          return (
            <section
              key={poli.poliId}
              className={`flex flex-col justify-between rounded-3xl border-2 p-7 transition ${
                isCalling
                  ? 'border-amber-400 bg-gradient-to-b from-slate-900 to-amber-950/30 shadow-2xl shadow-amber-500/15'
                  : 'border-slate-800 bg-slate-900'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-clinic-600/20 px-4 py-1.5 text-sm font-bold text-clinic-200 ring-1 ring-clinic-500/40">
                    {poli.poliName}
                  </span>
                  {isCalling ? (
                    <span className="inline-flex animate-pulse items-center gap-2 rounded-full bg-amber-400 px-3.5 py-1 text-xs font-extrabold text-slate-950">
                      <Volume2 className="h-4 w-4" />
                      SEDANG DIPANGGIL
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                      {poli.currentStatus === 'IN_EXAM' ? 'Sedang Diperiksa' : 'Standby'}
                    </span>
                  )}
                </div>

                {/* Giant Queue Number */}
                <div className="my-8 rounded-2xl border border-slate-800 bg-slate-950/80 py-10 text-center">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
                    Nomor Antrean Aktif
                  </p>
                  <div className="mt-3 font-mono text-7xl font-black tracking-tight text-white sm:text-8xl">
                    {poli.currentQueue}
                  </div>
                  <p className="mt-4 text-xl font-bold text-emerald-400">
                    {poli.currentPatientName}
                  </p>
                </div>
              </div>

              {/* Next Waiting Queue List */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
                  <span>Antrean Berikutnya</span>
                  <span className="text-clinic-200">{poli.waitingCount} menunggu</span>
                </div>
                {poli.waitingList.length === 0 ? (
                  <p className="py-3 text-center text-sm text-slate-500">
                    Belum ada antrean menunggu di {poli.poliName}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {poli.waitingList.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2.5 text-center"
                      >
                        <strong className="block font-mono text-lg font-extrabold text-white">
                          {item.queueNumber}
                        </strong>
                        <span className="block truncate text-xs text-slate-400">
                          {item.patientInitial}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </main>

      <footer className="border-t border-slate-800 bg-slate-900/70 px-6 py-3 text-center text-xs text-slate-400">
        Terakhir diperbarui: {data?.updatedAt ? formatTime(data.updatedAt) : '-'} WIB • Harap
        siapkan KTP / Kartu BPJS Anda saat dipanggil menuju ruang poli.
      </footer>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Menu,
  X,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  UserCheck,
  Check,
  Network,
  Wrench,
  GraduationCap,
} from 'lucide-react';
import type { JurusanRecord, PengaturanRecord } from '../types/ppdb';
import {
  ALUR_PENDAFTARAN,
  FAQ_ITEMS,
  PERSYARATAN_LIST,
  SCHOOL_ASSETS,
  formatDateId,
} from '../lib/constants';

interface LandingPageProps {
  pengaturan: PengaturanRecord;
  jurusan: JurusanRecord[];
  onStartRegister: () => void;
  onLoginGuru: () => void;
  onLoginAdmin: () => void;
}

export function LandingPage({
  pengaturan,
  jurusan,
  onStartRegister,
  onLoginGuru,
  onLoginAdmin,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const ppdbOpen = pengaturan.status_ppdb === 'Dibuka';

  const scrollTo = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            <img
              src={SCHOOL_ASSETS.logo}
              alt="Logo SMK Komputama Pesahangan"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded object-contain shrink-0"
            />
            <span>{pengaturan.nama_sekolah}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollTo('jurusan')}
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Jurusan
            </button>
            <button
              type="button"
              onClick={() => scrollTo('alur')}
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Alur & Syarat
            </button>
            <button
              type="button"
              onClick={() => scrollTo('faq')}
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => scrollTo('kontak')}
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Kontak
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartRegister}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Daftar Sekarang</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
            <button type="button" onClick={() => scrollTo('jurusan')} className="block w-full text-left py-2 text-sm font-medium text-slate-700">
              Jurusan
            </button>
            <button type="button" onClick={() => scrollTo('alur')} className="block w-full text-left py-2 text-sm font-medium text-slate-700">
              Alur & Syarat
            </button>
            <button type="button" onClick={() => scrollTo('faq')} className="block w-full text-left py-2 text-sm font-medium text-slate-700">
              FAQ
            </button>
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onStartRegister();
                }}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0284C7] rounded-lg"
              >
                Daftar Sekarang
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLoginGuru();
                  }}
                  className="py-2.5 text-sm font-medium text-[#0B1F3A] bg-slate-100 rounded-lg"
                >
                  Login Guru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLoginAdmin();
                  }}
                  className="py-2.5 text-sm font-medium text-white bg-[#0B1F3A] rounded-lg"
                >
                  Login Admin
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="beranda" className="bg-[#0B1F3A] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold leading-tight tracking-tight text-balance">
                PPDB Online {pengaturan.tahun_ajaran}
              </h1>
              <p className="mt-3 text-base text-slate-300">
                Pendaftaran siswa baru {pengaturan.nama_sekolah}.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartRegister}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0EA5E9] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Daftar Sekarang</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLoginGuru}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Login Guru</span>
                </button>
                <button
                  type="button"
                  onClick={onLoginAdmin}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-200 hover:text-white border border-white/15 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Login Admin</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex items-center">
              <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#112D52] border border-white/10 shadow-lg">
                <img
                  src={SCHOOL_ASSETS.heroCampus}
                  alt="Gedung SMK Komputama Pesahangan"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-[50%_40%]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Info Ringkas */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-500">Tahun Ajaran</p>
            <p className="mt-0.5 text-lg font-bold text-[#0B1F3A] tabular-nums">{pengaturan.tahun_ajaran}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Status</p>
            <p className={`mt-0.5 text-lg font-bold ${ppdbOpen ? 'text-emerald-700' : 'text-rose-700'}`}>
              {pengaturan.status_ppdb}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Jurusan</p>
            <p className="mt-0.5 text-lg font-bold text-[#0B1F3A]">
              {jurusan.map((j) => j.kode_jurusan).join(', ')}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Batas Akhir</p>
            <p className="mt-0.5 text-lg font-bold text-[#0B1F3A] tabular-nums">
              {formatDateId(pengaturan.batas_pendaftaran)}
            </p>
          </div>
        </div>
      </section>

      {/* Jurusan */}
      <section id="jurusan" className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] mb-6">Program Keahlian</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {jurusan.map((item) => {
            const Icon =
              item.kode_jurusan === 'TJKT'
                ? Network
                : item.kode_jurusan === 'TO'
                  ? Wrench
                  : GraduationCap;
            return (
              <article
                key={item.id_jurusan}
                className="bg-white rounded-xl border border-slate-200 p-6 flex items-start gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] text-white flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-mono text-xs font-semibold text-[#0284C7]">{item.kode_jurusan}</p>
                  <h3 className="mt-0.5 text-lg font-bold text-[#0B1F3A]">{item.nama_jurusan}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.deskripsi}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Alur & Syarat */}
      <section id="alur" className="bg-white border-y border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div>
            <h2 className="text-xl font-bold text-[#0B1F3A] mb-4">Alur Pendaftaran</h2>
            <ol className="space-y-3">
              {ALUR_PENDAFTARAN.map((item) => (
                <li key={item.step} className="flex items-start gap-3 text-sm">
                  <span className="font-mono font-semibold text-[#0284C7] tabular-nums shrink-0">{item.step}.</span>
                  <span>
                    <span className="font-semibold text-[#0B1F3A]">{item.title}</span> —{' '}
                    <span className="text-slate-600">{item.desc}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h2 className="text-xl font-bold text-[#0B1F3A] mb-4">Persyaratan</h2>
            <ul className="space-y-3">
              {PERSYARATAN_LIST.map((req, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <Check className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="text-xl font-bold text-[#0B1F3A] mb-5">FAQ</h2>
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
                >
                  <span className="text-sm font-semibold text-[#0B1F3A]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
                {expanded && <div className="px-5 pb-4 text-sm text-slate-600">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer & Kontak */}
      <footer id="kontak" className="bg-[#0B1F3A] text-slate-300">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5 text-sm">
            <p className="text-white font-bold">{pengaturan.nama_sekolah}</p>
            <p className="flex items-center gap-2 text-xs">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>{pengaturan.alamat_sekolah}</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-sky-400" />
                {pengaturan.telepon_sekolah}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-sky-400" />
                {pengaturan.email_sekolah}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium shrink-0">
            <button type="button" onClick={onStartRegister} className="hover:text-white transition-colors">
              Daftar
            </button>
            <button type="button" onClick={onLoginGuru} className="hover:text-white transition-colors">
              Login Guru
            </button>
            <button type="button" onClick={onLoginAdmin} className="hover:text-white transition-colors">
              Login Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

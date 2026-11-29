import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { REFUND_UPDATED, refundAlternates, getRefundPage } from '../data/refundPages';

const BASE_URL = 'https://fullbalance.app';

export default function RefundPolicy() {
  const { pathname } = useLocation();
  const page = getRefundPage(pathname);

  useEffect(() => {
    const previous = { title: document.title, lang: document.documentElement.lang, canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '' };
    document.title = page.title;
    document.documentElement.lang = page.lang;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${BASE_URL}${page.path}`);
    window.scrollTo(0, 0);
    return () => {
      document.title = previous.title;
      document.documentElement.lang = previous.lang;
      if (previous.canonical) document.querySelector('link[rel="canonical"]')?.setAttribute('href', previous.canonical);
    };
  }, [page]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <Link to={page.lang === 'tr' ? '/' : `/${page.lang}`} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} />{page.home}</Link>
        <h1 className="mt-6 font-outfit text-3xl font-extrabold sm:text-4xl">{page.heading}</h1>
        <p className="mt-2 text-xs text-slate-500">{page.updatedLabel}: <time dateTime={REFUND_UPDATED}>{REFUND_UPDATED}</time></p>
        {page.sections.map(([title, text]) => (
          <section key={title} className="mt-8">
            <h2 className="font-outfit text-xl font-bold">{title}</h2>
            <p className="mt-2 text-sm leading-7 text-slate-300">{text}</p>
          </section>
        ))}
        <nav className="mt-10 flex flex-wrap gap-4 border-t border-slate-800 pt-5 text-sm">
          {Object.values(page.links).map(([label, href]) => <Link key={href} to={href} className="text-emerald-300 hover:text-emerald-200">{label}</Link>)}
          {Object.entries(refundAlternates).filter(([lang]) => lang !== page.lang).map(([lang, href]) => <Link key={lang} to={href} className="text-slate-500 hover:text-white">{lang.toUpperCase()}</Link>)}
        </nav>
      </div>
    </main>
  );
}

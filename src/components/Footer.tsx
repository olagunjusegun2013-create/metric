import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import type { PageView } from './Navbar';

interface FooterProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onNavigate: (page: PageView) => void;
}

export function Footer({ darkMode, onToggleDarkMode, onNavigate }: FooterProps) {
  const [legalNotice, setLegalNotice] = useState<'none' | 'about' | 'privacy' | 'terms' | 'contact'>('none');

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07101E] text-slate-600 dark:text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <p className="text-lg font-display font-extrabold text-[#0B192C] dark:text-white">
              MyTrip
            </p>
            <p className="text-sm leading-relaxed max-w-sm">
              Discover Flights. Compare Fares. Travel Smarter. Built for global travellers with
              dedicated coverage across Nigeria and African aviation corridors.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2 text-sm">
            <p className="font-semibold text-slate-900 dark:text-white">Platform</p>
            <ul className="space-y-1.5">
              <li>
                <button type="button" onClick={() => onNavigate('search')} className="hover:underline">
                  Search Flights
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('explore')} className="hover:underline">
                  Explore Corridors
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('intelligence')} className="hover:underline">
                  Price Intelligence
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('alerts')} className="hover:underline">
                  Price Alerts
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2 text-sm">
            <p className="font-semibold text-slate-900 dark:text-white">Company &amp; Governance</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              <button type="button" onClick={() => setLegalNotice('about')} className="hover:underline">
                About MyTrip
              </button>
              <button type="button" onClick={() => setLegalNotice('contact')} className="hover:underline">
                Contact
              </button>
              <button type="button" onClick={() => setLegalNotice('privacy')} className="hover:underline">
                Privacy Policy
              </button>
              <button type="button" onClick={() => setLegalNotice('terms')} className="hover:underline">
                Terms &amp; Conditions
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-500 pt-2 leading-relaxed">
              API Data Disclaimer: Fares and schedules are sourced via Ignav and connected fare
              providers. MyTrip does not issue airline tickets or process payments; final pricing is
              confirmed with the external booking provider or airline.
            </p>
          </div>
        </div>

        {legalNotice !== 'none' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white capitalize">
                {legalNotice === 'about'
                  ? 'About MyTrip'
                  : legalNotice === 'contact'
                    ? 'Contact MyTrip'
                    : legalNotice === 'privacy'
                      ? 'Privacy Policy'
                      : 'Terms & Conditions'}
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                {legalNotice === 'about' &&
                  'MyTrip is a flight discovery and fare intelligence platform helping travellers compare airline fares and track route price movements transparently.'}
                {legalNotice === 'contact' &&
                  'For partnership inquiries or API provider support, contact support@mytrip.example.'}
                {legalNotice === 'privacy' &&
                  'Your saved flights, search history, and price alerts are stored privately in your account and never shared or sold to third-party advertisers.'}
                {legalNotice === 'terms' &&
                  'MyTrip provides fare discovery and external booking redirects only. Airlines and licensed travel agencies remain solely responsible for ticket issuance.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLegalNotice('none')}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              Close
            </button>
          </div>
        )}

        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p>© {new Date().getFullYear()} MyTrip Travel Technology. All rights reserved.</p>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}

import { useState } from 'react';
import { Shield, Globe, Building2, ArrowRight, Lock, Users, TrendingUp, Award, ChevronRight } from 'lucide-react';

interface LandingPageProps {
  onNavigate: (page: string) => void;
}

export default function LandingPage({ onNavigate }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white text-black font-sans">
      {/* Top Bar */}
      <div className="bg-[#0a1628] text-gray-300 text-xs">
        <div className="max-w-7xl mx-auto px-4 py-2 flex justify-between items-center">
          <span className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5" />
            International Banking · 150+ Countries
          </span>
          <span className="hidden sm:flex items-center gap-4">
            <span>SWIFT: BOUNUS33</span>
            <span>24/7 Global Support</span>
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-[#0a1628] flex items-center justify-center rounded-sm">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">Bank of United</h1>
              <p className="text-[10px] text-gray-500 tracking-widest uppercase">International Banking Corporation</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm">
            <button onClick={() => onNavigate('home')} className="hover:text-[#1a3a5c] font-medium">Home</button>
            <a href="#personal" className="hover:text-[#1a3a5c] text-gray-600">Personal</a>
            <a href="#business" className="hover:text-[#1a3a5c] text-gray-600">Business</a>
            <a href="#insurance" className="hover:text-[#1a3a5c] text-gray-600">Insurance</a>
            <a href="#about" className="hover:text-[#1a3a5c] text-gray-600">About</a>
            <a href="#contact" className="hover:text-[#1a3a5c] text-gray-600">Contact</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('login')}
              className="text-sm font-medium px-4 py-2 border border-gray-300 rounded-sm hover:bg-gray-50 transition-colors"
            >
              Sign In
            </button>
            <button
              onClick={() => onNavigate('register')}
              className="text-sm font-medium px-4 py-2 bg-[#0a1628] text-white rounded-sm hover:bg-[#1a3a5c] transition-colors"
            >
              Open Account
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-gray-200 bg-gradient-to-b from-gray-50 to-white">
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1a3a5c] border border-[#1a3a5c]/20 rounded-full px-3 py-1 mb-4">
              <Shield className="w-3.5 h-3.5" />
              Established 2010 · Trusted Worldwide
            </div>
            <h2 className="text-4xl md:text-5xl font-bold leading-tight tracking-tight mb-4">
              Banking Without Borders.
              <br />
              <span className="text-[#1a3a5c]">Secure by Design.</span>
            </h2>
            <p className="text-gray-600 text-lg mb-8 max-w-md leading-relaxed">
              Open your account in minutes. Transfer money globally by account number or phone.
              Manage cards, insurance, and loans — all from one secure dashboard.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => onNavigate('register')}
                className="px-6 py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] transition-colors flex items-center gap-2"
              >
                Open an Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('login')}
                className="px-6 py-3 border border-gray-300 font-semibold rounded-sm hover:bg-gray-50 transition-colors"
              >
                Sign In to Online Banking
              </button>
            </div>
            <div className="flex items-center gap-6 mt-8 text-xs text-gray-500">
              <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> 256-bit Encryption</span>
              <span className="flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> PCI-DSS Compliant</span>
              <span className="flex items-center gap-1.5"><Globe className="w-3.5 h-3.5" /> 150+ Countries</span>
            </div>
          </div>

          <div className="relative">
            <div className="bg-white border border-gray-200 rounded-sm shadow-lg p-6 max-w-sm ml-auto">
              <div className="flex justify-between items-start mb-4 pb-4 border-b border-gray-100">
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wider">Account Summary</p>
                  <p className="text-sm font-semibold mt-1">John Anderson</p>
                  <p className="text-xs text-gray-500">Account: 4839201746</p>
                </div>
                <div className="w-10 h-7 bg-gradient-to-r from-[#0a1628] to-[#1a3a5c] rounded-sm" />
              </div>
              <p className="text-xs text-gray-500 mb-1">Available Balance</p>
              <p className="text-3xl font-bold tracking-tight">$ 248,530.00</p>
              <div className="mt-4 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Deposit</span>
                  <span className="font-semibold text-green-700">+$15,000.00</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Transfer to 5729103847</span>
                  <span className="font-semibold text-red-700">-$2,500.00</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Insurance Premium</span>
                  <span className="font-semibold text-red-700">-$120.00</span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center">
                <span className="text-xs text-gray-500">USD · Checking</span>
                <span className="text-xs font-semibold text-[#1a3a5c] flex items-center gap-1">
                  View Statement <ChevronRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="bg-[#0a1628] text-white">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          <div>
            <p className="text-3xl font-bold">2.4M+</p>
            <p className="text-xs text-gray-400 uppercase tracking-wider mt-1">Account Holders</p>
          </div>
          <div>
            <p className="text-3xl font-bold">$890B</p>
            <p className="text-xs text-gray-400 uppercase tracking-wider mt-1">Assets Managed</p>
          </div>
          <div>
            <p className="text-3xl font-bold">150+</p>
            <p className="text-xs text-gray-400 uppercase tracking-wider mt-1">Countries Served</p>
          </div>
          <div>
            <p className="text-3xl font-bold">15</p>
            <p className="text-xs text-gray-400 uppercase tracking-wider mt-1">Years of Trust</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="personal" className="max-w-7xl mx-auto px-4 py-16">
        <div className="text-center mb-12">
          <h3 className="text-3xl font-bold mb-2">Complete Banking, One Platform</h3>
          <p className="text-gray-500">Everything you need for personal and international banking</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            { icon: ArrowRight, title: 'Instant Transfers', desc: 'Send money by account number or phone number — domestically or internationally.' },
            { icon: Shield, title: 'Insurance Center', desc: 'Life, health, travel, vehicle, home, and business insurance with instant policies.' },
            { icon: TrendingUp, title: 'Loans & Credit', desc: 'Personal, home, auto, business, and education loans with competitive rates.' },
            { icon: Lock, title: 'Card Management', desc: 'Freeze and unfreeze cards, set spending limits, and track every transaction.' },
            { icon: Globe, title: 'Multi-Currency', desc: 'Hold and convert USD, EUR, GBP, JPY, AED, SGD, CAD, AUD, BDT, and INR.' },
            { icon: Users, title: 'KYC Verified', desc: 'Secure identity verification with national ID or passport. No email verification needed.' },
          ].map((f, i) => (
            <div key={i} className="border border-gray-200 rounded-sm p-6 hover:shadow-md transition-shadow bg-white">
              <div className="w-10 h-10 bg-[#0a1628] flex items-center justify-center rounded-sm mb-4">
                <f.icon className="w-5 h-5 text-white" />
              </div>
              <h4 className="font-bold text-lg mb-2">{f.title}</h4>
              <p className="text-sm text-gray-600 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Business Section */}
      <section id="business" className="bg-gray-50 border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-16 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1a3a5c] mb-3">
              <Building2 className="w-3.5 h-3.5" /> BUSINESS BANKING
            </div>
            <h3 className="text-3xl font-bold mb-4">Banking Built for Global Business</h3>
            <p className="text-gray-600 mb-6 leading-relaxed">
              From multi-currency accounts to international wire transfers, Bank of United
              gives your business the tools to operate across borders with confidence.
            </p>
            <ul className="space-y-3">
              {['Multi-currency business accounts', 'International SWIFT & IBAN transfers', 'Corporate cards with spending controls', 'Real-time transaction monitoring', 'Dedicated relationship manager'].map((item, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  <ChevronRight className="w-4 h-4 text-[#1a3a5c]" />
                  {item}
                </li>
              ))}
            </ul>
            <button
              onClick={() => onNavigate('register')}
              className="mt-8 px-6 py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] transition-colors"
            >
              Open Business Account
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Business Accounts', value: '180K+', icon: Building2 },
              { label: 'Countries', value: '150+', icon: Globe },
              { label: 'Daily Transactions', value: '1.2M', icon: TrendingUp },
              { label: 'Awards Won', value: '24', icon: Award },
            ].map((s, i) => (
              <div key={i} className="bg-white border border-gray-200 rounded-sm p-6 text-center">
                <s.icon className="w-6 h-6 text-[#1a3a5c] mx-auto mb-3" />
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-xs text-gray-500 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Insurance Section */}
      <section id="insurance" className="max-w-7xl mx-auto px-4 py-16">
        <div className="text-center mb-12">
          <h3 className="text-3xl font-bold mb-2">Insurance Protection, Built In</h3>
          <p className="text-gray-500">Comprehensive coverage for every aspect of life</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {['Life Insurance', 'Health Insurance', 'Travel Insurance', 'Vehicle Insurance', 'Home Insurance', 'Business Insurance'].map((ins, i) => (
            <div key={i} className="border border-gray-200 rounded-sm p-5 text-center hover:border-[#1a3a5c] transition-colors bg-white">
              <Shield className="w-8 h-8 text-[#1a3a5c] mx-auto mb-3" />
              <p className="font-semibold text-sm">{ins}</p>
            </div>
          ))}
        </div>
      </section>

      {/* About */}
      <section id="about" className="bg-[#0a1628] text-white">
        <div className="max-w-7xl mx-auto px-4 py-16 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <h3 className="text-3xl font-bold mb-4">A Bank You Can Trust</h3>
            <p className="text-gray-300 leading-relaxed mb-6">
              Since 2010, Bank of United has provided secure, reliable banking services
              to customers across 150+ countries. Our commitment to security, transparency,
              and innovation has made us a trusted name in international banking.
            </p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-2xl font-bold">ISO 27001</p>
                <p className="text-xs text-gray-400">Certified</p>
              </div>
              <div>
                <p className="text-2xl font-bold">PCI-DSS</p>
                <p className="text-xs text-gray-400">Compliant</p>
              </div>
              <div>
                <p className="text-2xl font-bold">GDPR</p>
                <p className="text-xs text-gray-400">Ready</p>
              </div>
            </div>
          </div>
          <div className="border border-white/10 rounded-sm p-8">
            <h4 className="font-bold mb-4">Why Choose Bank of United?</h4>
            <ul className="space-y-3 text-sm text-gray-300">
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> Bank-grade encryption and security protocols</li>
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> Instant account opening — no email verification</li>
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> Transfer by account number or phone number</li>
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> Multi-currency wallet with real-time conversion</li>
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> 24/7 fraud monitoring and instant alerts</li>
              <li className="flex items-start gap-2"><ChevronRight className="w-4 h-4 mt-0.5 text-white" /> Full insurance and loan services integrated</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid md:grid-cols-3 gap-6">
          <div className="border border-gray-200 rounded-sm p-6">
            <Globe className="w-8 h-8 text-[#1a3a5c] mb-3" />
            <h4 className="font-bold mb-1">Global Headquarters</h4>
            <p className="text-sm text-gray-600">1 United Plaza, New York, NY 10004, United States</p>
          </div>
          <div className="border border-gray-200 rounded-sm p-6">
            <Users className="w-8 h-8 text-[#1a3a5c] mb-3" />
            <h4 className="font-bold mb-1">24/7 Customer Support</h4>
            <p className="text-sm text-gray-600">+1 (800) 864-3480 · support@bankofunited.com</p>
          </div>
          <div className="border border-gray-200 rounded-sm p-6">
            <Shield className="w-8 h-8 text-[#1a3a5c] mb-3" />
            <h4 className="font-bold mb-1">Report Fraud</h4>
            <p className="text-sm text-gray-600">+1 (800) 864-3499 · fraud@bankofunited.com</p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0a1628] text-gray-400 text-sm">
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 bg-white/10 flex items-center justify-center rounded-sm">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <span className="text-white font-bold">Bank of United</span>
              </div>
              <p className="text-xs leading-relaxed">International Banking Corporation. Trusted by millions across 150+ countries since 2010.</p>
            </div>
            <div>
              <h5 className="text-white font-semibold mb-3 text-xs uppercase tracking-wider">Personal</h5>
              <ul className="space-y-1.5 text-xs">
                <li>Checking Accounts</li>
                <li>Savings Accounts</li>
                <li>Debit & Credit Cards</li>
                <li>Insurance</li>
                <li>Loans</li>
              </ul>
            </div>
            <div>
              <h5 className="text-white font-semibold mb-3 text-xs uppercase tracking-wider">Business</h5>
              <ul className="space-y-1.5 text-xs">
                <li>Business Accounts</li>
                <li>International Transfers</li>
                <li>Corporate Cards</li>
                <li>Merchant Services</li>
                <li>Trade Finance</li>
              </ul>
            </div>
            <div>
              <h5 className="text-white font-semibold mb-3 text-xs uppercase tracking-wider">Legal</h5>
              <ul className="space-y-1.5 text-xs">
                <li>Terms & Conditions</li>
                <li>Privacy Policy</li>
                <li>Banking Agreement</li>
                <li>Security Center</li>
                <li>Compliance</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/10 pt-6 flex flex-col md:flex-row justify-between items-center gap-2 text-xs">
            <p>© 2010–2026 Bank of United. All rights reserved. SWIFT: BOUNUS33</p>
            <p className="flex items-center gap-2">
              <Lock className="w-3 h-3" /> 256-bit SSL Encrypted · PCI-DSS Compliant
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

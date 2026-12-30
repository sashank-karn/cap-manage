import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import '../styles/globals.css';
import { AuthProvider } from '../context/AuthContext';
import { NavBar } from '../components/NavBar';
import { ToastContainer } from '../components/ToastContainer';


export const metadata: Metadata = {
  title: 'CapManage Suite',
  description: 'Capstone management platform derived from spreadsheet requirements'
};

const RootLayout = ({ children }: { children: ReactNode }) => {
  return (
    <html lang="en" className="bg-slate-50 text-slate-900">
      <body className="font-sans">
        <AuthProvider>
          <NavBar />
          <main className="min-h-[calc(100vh-3.25rem)] w-full px-4 py-6 md:px-8">
            <div className="mx-auto max-w-6xl">
              {children}
            </div>
          </main>
          <footer className="border-t border-slate-200 px-4 py-5 text-center text-sm text-slate-600">
            Need help?{' '}
            <a className="font-medium text-indigo-700 hover:underline" href="mailto:contact@sashankkarn.com.np">
              Contact us
            </a>
          </footer>
          <ToastContainer />
        </AuthProvider>
      </body>
    </html>
  );
};

export default RootLayout;

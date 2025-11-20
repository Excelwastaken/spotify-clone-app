import { ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { Player } from './Player';

interface LayoutProps {
  children: ReactNode;
}

export const Layout = ({ children }: LayoutProps) => {
  return (
    <div className="min-h-screen flex w-full bg-[#121212]">
      <Sidebar />
      <main className="flex-1 overflow-auto bg-gradient-to-b from-[#121212] via-[#121212] to-[#181818]">
        {children}
      </main>
      <MobileNav />
      <Player />
    </div>
  );
};

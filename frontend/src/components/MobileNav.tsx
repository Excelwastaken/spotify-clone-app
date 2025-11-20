import { Music, History, Sparkles, User } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Tracks', href: '/tracks', icon: Music },
  { name: 'History', href: '/history', icon: History },
  { name: 'Recommendations', href: '/recommendations', icon: Sparkles },
  { name: 'Profile', href: '/profile', icon: User },
];

export const MobileNav = () => {
  return (
    <nav className="md:hidden fixed bottom-20 left-0 right-0 bg-card border-t border-border z-40">
      <div className="flex justify-around items-center h-16">
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            className={cn(
              "flex flex-col items-center justify-center flex-1 h-full gap-1",
              "text-muted-foreground hover:text-foreground transition-smooth"
            )}
            activeClassName="text-primary"
          >
            <item.icon className="h-5 w-5" />
            <span className="text-xs">{item.name}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

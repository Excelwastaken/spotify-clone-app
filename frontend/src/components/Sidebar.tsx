import { Music, History, Sparkles, User, Heart, Shield } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';

const navigation = [
  { name: 'Tracks', href: '/tracks', icon: Music },
  { name: 'Favorites', href: '/favorites', icon: Heart },
  { name: 'History', href: '/history', icon: History },
  { name: 'Recommendations', href: '/recommendations', icon: Sparkles },
  { name: 'Profile', href: '/profile', icon: User },
];

export const Sidebar = () => {
  const { user } = useAuth();
  // Проверяем роль из user или из localStorage (на случай если user еще не загружен или потерял роль)
  let userRole = user?.role;
  // Если роль не найдена в user, проверяем localStorage
  if (!userRole && typeof window !== 'undefined') {
    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        userRole = parsed?.role;
      }
    } catch (e) {
      // Игнорируем ошибки парсинга
    }
  }
  // Если все еще нет роли, используем 'user' по умолчанию
  const isAdmin = (userRole || 'user') === 'admin';

  return (
    <aside className="hidden md:flex md:flex-col w-64 bg-black border-r border-[#282828] sticky top-0 h-screen">
      <div className="p-6 border-b border-[#282828]">
        <h1 className="text-2xl font-bold flex items-center gap-2 text-white">
          <Music className="h-7 w-7 text-[#1DB954]" />
          <span>MusicApp</span>
        </h1>
        <p className="text-xs text-[#b3b3b3] mt-1">Discover your sound</p>
      </div>
      
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg text-[#b3b3b3]",
              "hover:text-white hover:bg-[#1a1a1a] transition-all duration-200"
            )}
            activeClassName="bg-[#1a1a1a] text-white font-semibold"
          >
            <item.icon className="h-5 w-5 flex-shrink-0" />
            <span>{item.name}</span>
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink
            to="/admin"
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg text-[#b3b3b3]",
              "hover:text-white hover:bg-[#1a1a1a] transition-all duration-200 mt-2 border-t border-[#282828] pt-2"
            )}
            activeClassName="bg-[#1a1a1a] text-white font-semibold"
          >
            <Shield className="h-5 w-5 flex-shrink-0 text-[#1DB954]" />
            <span>Admin</span>
          </NavLink>
        )}
      </nav>
    </aside>
  );
};

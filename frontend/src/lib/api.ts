const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

// Helper function to extract track ID from various formats
export function extractTrackId(track: Track | any): string | null {
  if (!track) return null;
  const id = track.id || track._id;
  if (!id) return null;
  // Handle MongoDB ObjectID format: { $oid: "..." } or direct string
  if (typeof id === 'string') return id;
  if (typeof id === 'object' && id.$oid) return id.$oid;
  if (typeof id === 'object' && id.toString) return id.toString();
  return String(id);
}

export interface Track {
  id?: string;               // иногда ObjectId
  title: string;
  artist: string;
  genres: string[];
  duration_sec?: number;
  file_path?: string;        // для локального mp3
  album_cover?: string;      // ✅ добавляем это
  spotify_url?: string;      // ✅ ссылка на Spotify
}


export interface HistoryItem {
  _id: string;
  track_id?: string;
  track_info: {
    title: string;
    artist: string;
    genres: string[];
    spotify_url?: string;
    album_cover?: string;
  };
  timestamp: string;
}

export interface FavoriteItem {
  _id: string;
  track_id?: string;
  track_info: {
    title: string;
    artist: string;
    genres: string[];
    spotify_url?: string;
    album_cover?: string;
    duration_sec?: number;
  };
  created_at?: string;
}

export interface LoginResponse {
  status: string;
  token: string;
  user_id: string;
}

export interface RegisterResponse {
  status: string;
  user_id: string;
}

class ApiClient {
  private getAuthHeader(): HeadersInit {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  // --- AUTH ---
  async login(email: string, password: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        // Сначала читаем как текст, чтобы не потерять данные
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Login failed');
      }

      const data = await response.json();
      localStorage.setItem('token', data.token);
      return data;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to connect to server');
    }
  }

  async register(username: string, email: string, password: string): Promise<RegisterResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });

      if (!response.ok) {
        // Сначала читаем как текст, чтобы не потерять данные
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Registration failed');
      }

      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to connect to server');
    }
  }

  // --- TRACKS ---
  async getTracks(page: number = 1, limit: number = 20, query?: string, genre?: string): Promise<{ tracks: Track[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    try {
      const params = new URLSearchParams();
      params.append('page', page.toString());
      params.append('limit', limit.toString());
      if (query) params.append('query', query);
      if (genre) params.append('genre', genre);
      
      const response = await fetch(`${API_BASE_URL}/tracks?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch tracks: ${response.statusText}`);
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to fetch tracks');
    }
  }

  // --- HISTORY ---
  async getHistory(): Promise<HistoryItem[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/history`, {
        headers: this.getAuthHeader(),
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch history: ${response.statusText}`);
      }
      const data = await response.json();
      // Проверяем, что history существует и является массивом
      return Array.isArray(data.history) ? data.history : [];
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to fetch history');
    }
  }

  // --- RECOMMENDATIONS ---
  async getRecommendations(userId: string): Promise<Track[]> {
    const response = await fetch(`${API_BASE_URL}/recommendations/${userId}`, {
      headers: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || 'Failed to fetch recommendations');
    }
    const data = await response.json();
    return data.recommendations || [];
  }

  async getPopularTracks(): Promise<Track[]> {
    const response = await fetch(`${API_BASE_URL}/popular-tracks`, {
      headers: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || 'Failed to fetch popular tracks');
    }
    const data = await response.json();
    return data.tracks || [];
  }

  // --- LISTEN ---
  async recordListen(trackId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/listen`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeader(),
      },
      body: JSON.stringify({ track_id: trackId }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || 'Failed to record listen');
    }
  }

  // --- FAVORITES ---
  async getFavorites(): Promise<FavoriteItem[]> {
    const response = await fetch(`${API_BASE_URL}/favorites`, {
      headers: this.getAuthHeader(),
    });
    if (!response.ok) throw new Error('Failed to fetch favorites');
    const data = await response.json();
    return data.favorites || [];
  }

  async addFavorite(trackId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/favorites`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeader(),
      },
      body: JSON.stringify({ track_id: trackId }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || 'Failed to add favorite');
    }
  }

  async removeFavorite(trackId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/favorites/${trackId}`, {
      method: 'DELETE',
      headers: this.getAuthHeader(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || 'Failed to remove favorite');
    }
  }

  async checkFavorite(trackId: string): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/favorites/check/${trackId}`, {
      headers: this.getAuthHeader(),
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data.is_favorite || false;
  }

  // --- PROFILE ---
  async getProfile(): Promise<{ id: string; username: string; email: string; role?: string; created_at?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/profile`, {
        headers: this.getAuthHeader(),
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch profile: ${response.statusText}`);
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to fetch profile');
    }
  }

  async updateProfile(updates: { username?: string; email?: string }): Promise<{ id: string; username: string; email: string; role?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeader(),
        },
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        // Сначала читаем как текст, чтобы не потерять данные
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to update profile');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to update profile');
    }
  }

  // --- ADMIN ---
  async getAdminUsers(page: number = 1, limit: number = 20): Promise<{ users: Array<{ id: string; username: string; email: string; role: string; created_at?: string }>; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/users?page=${page}&limit=${limit}`, {
        headers: this.getAuthHeader(),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to fetch users');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to fetch users');
    }
  }

  async updateUserRole(userId: string, role: 'user' | 'admin'): Promise<{ status: string; role: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeader(),
        },
        body: JSON.stringify({ role }),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to update user role');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to update user role');
    }
  }

  async createTrack(track: { title: string; artist: string; album?: string; genres?: string[]; duration_sec?: number; album_cover?: string; spotify_url?: string }): Promise<Track> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/tracks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeader(),
        },
        body: JSON.stringify(track),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to create track');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to create track');
    }
  }

  async updateTrack(trackId: string, updates: { title?: string; artist?: string; album?: string; genres?: string[]; duration_sec?: number; album_cover?: string; spotify_url?: string }): Promise<Track> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/tracks/${trackId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeader(),
        },
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to update track');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to update track');
    }
  }

  async deleteTrack(trackId: string): Promise<{ status: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/tracks/${trackId}`, {
        method: 'DELETE',
        headers: this.getAuthHeader(),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to delete track');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to delete track');
    }
  }

  async getAdminStats(): Promise<{ users: { total: number; admins: number; regular: number }; tracks: number; history: number; favorites: number }> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/stats`, {
        headers: this.getAuthHeader(),
      });
      if (!response.ok) {
        const text = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(text);
        } catch {
          errorData = { error: text };
        }
        throw new Error(errorData.error || errorData.message || 'Failed to fetch stats');
      }
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error: Failed to fetch stats');
    }
  }

  // --- FILES ---
  getMusicUrl(filename: string): string {
    return `${API_BASE_URL}/music/${filename}`;
  }

  logout() {
    localStorage.removeItem('token');
  }
}

export const api = new ApiClient();

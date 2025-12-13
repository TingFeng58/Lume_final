import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface SpotifyTrack {
  id: string;
  name: string;
  artistName: string;
  albumName: string;
  albumImageUrl: string;
  previewUrl: string | null;
  spotifyUrl: string;
  durationMs: number;
  uri: string;
}

export interface SpotifyArtist {
  id: string;
  name: string;
  imageUrl: string;
  spotifyUrl: string;
  followers: number;
  genres: string[];
  uri: string;
}

@Injectable({
  providedIn: 'root'
})
export class SpotifyService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  /**
   * Search for tracks on Spotify
   */
  searchTracks(query: string, limit: number = 10): Observable<SpotifyTrack[]> {
    if (!query || query.trim().length === 0) {
      return of([]);
    }

    return this.http.get<SpotifyTrack[]>(
      `${this.baseUrl}spotify/search/tracks?q=${encodeURIComponent(query)}&limit=${limit}`
    ).pipe(
      catchError(error => {
        console.error('Error searching tracks:', error);
        return of([]);
      })
    );
  }

  /**
   * Search for artists on Spotify
   */
  searchArtists(query: string, limit: number = 10): Observable<SpotifyArtist[]> {
    if (!query || query.trim().length === 0) {
      return of([]);
    }

    return this.http.get<SpotifyArtist[]>(
      `${this.baseUrl}spotify/search/artists?q=${encodeURIComponent(query)}&limit=${limit}`
    ).pipe(
      catchError(error => {
        console.error('Error searching artists:', error);
        return of([]);
      })
    );
  }

  /**
   * Get a specific track by ID
   */
  getTrack(trackId: string): Observable<SpotifyTrack | null> {
    return this.http.get<SpotifyTrack>(`${this.baseUrl}spotify/track/${trackId}`).pipe(
      catchError(error => {
        console.error('Error getting track:', error);
        return of(null);
      })
    );
  }

  /**
   * Get a specific artist by ID
   */
  getArtist(artistId: string): Observable<SpotifyArtist | null> {
    return this.http.get<SpotifyArtist>(`${this.baseUrl}spotify/artist/${artistId}`).pipe(
      catchError(error => {
        console.error('Error getting artist:', error);
        return of(null);
      })
    );
  }

  /**
   * Extract track ID from various Spotify URI formats
   * Supports: spotify:track:xxxxx, https://open.spotify.com/track/xxxxx
   */
  extractTrackId(uri: string): string | null {
    if (!uri) return null;

    // Handle spotify:track:xxxxx format
    if (uri.startsWith('spotify:track:')) {
      return uri.split(':')[2];
    }

    // Handle https://open.spotify.com/track/xxxxx format
    const match = uri.match(/track\/([a-zA-Z0-9]+)/);
    if (match) {
      return match[1];
    }

    // Assume it's already a track ID
    if (/^[a-zA-Z0-9]{22}$/.test(uri)) {
      return uri;
    }

    return null;
  }

  /**
   * Extract artist ID from various Spotify URI formats
   */
  extractArtistId(uri: string): string | null {
    if (!uri) return null;

    // Handle spotify:artist:xxxxx format
    if (uri.startsWith('spotify:artist:')) {
      return uri.split(':')[2];
    }

    // Handle https://open.spotify.com/artist/xxxxx format
    const match = uri.match(/artist\/([a-zA-Z0-9]+)/);
    if (match) {
      return match[1];
    }

    // Assume it's already an artist ID
    if (/^[a-zA-Z0-9]{22}$/.test(uri)) {
      return uri;
    }

    return null;
  }

  /**
   * Get Spotify embed URL for a track
   */
  getTrackEmbedUrl(trackId: string): string {
    return `https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`;
  }

  /**
   * Get Spotify embed URL for an artist
   */
  getArtistEmbedUrl(artistId: string): string {
    return `https://open.spotify.com/embed/artist/${artistId}?utm_source=generator&theme=0`;
  }

  /**
   * Format duration from milliseconds to mm:ss
   */
  formatDuration(ms: number): string {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}


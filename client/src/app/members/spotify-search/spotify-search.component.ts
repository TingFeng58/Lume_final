import { Component, EventEmitter, Input, Output, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { SpotifyService, SpotifyTrack, SpotifyArtist } from '../../_services/spotify.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

export type SearchMode = 'track' | 'artist';

@Component({
  selector: 'app-spotify-search',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './spotify-search.component.html',
  styleUrl: './spotify-search.component.scss'
})
export class SpotifySearchComponent implements OnInit, OnDestroy {
  @Input() showModal = false;
  @Input() mode: SearchMode = 'track';
  @Input() title = 'Search Spotify';
  @Input() selectedArtists: SpotifyArtist[] = []; // For artist mode - pre-selected artists
  @Input() maxArtists = 5; // Maximum artists that can be selected

  @Output() closeModal = new EventEmitter<void>();
  @Output() trackSelected = new EventEmitter<SpotifyTrack>();
  @Output() artistsSelected = new EventEmitter<SpotifyArtist[]>();

  private spotifyService = inject(SpotifyService);
  private sanitizer = inject(DomSanitizer);
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  searchQuery = '';
  tracks: SpotifyTrack[] = [];
  artists: SpotifyArtist[] = [];
  isLoading = false;
  previewTrack: SpotifyTrack | null = null;
  previewUrl: SafeResourceUrl | null = null;
  selectedArtistsList: SpotifyArtist[] = [];

  ngOnInit(): void {
    // Initialize selected artists list
    this.selectedArtistsList = [...this.selectedArtists];

    // Setup debounced search
    this.searchSubject.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(query => {
      this.performSearch(query);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchInput(): void {
    this.searchSubject.next(this.searchQuery);
  }

  performSearch(query: string): void {
    if (!query || query.trim().length < 2) {
      this.tracks = [];
      this.artists = [];
      return;
    }

    this.isLoading = true;

    if (this.mode === 'track') {
      this.spotifyService.searchTracks(query, 10).subscribe({
        next: (tracks) => {
          this.tracks = tracks;
          this.isLoading = false;
        },
        error: () => {
          this.tracks = [];
          this.isLoading = false;
        }
      });
    } else {
      this.spotifyService.searchArtists(query, 10).subscribe({
        next: (artists) => {
          this.artists = artists;
          this.isLoading = false;
        },
        error: () => {
          this.artists = [];
          this.isLoading = false;
        }
      });
    }
  }

  selectTrack(track: SpotifyTrack): void {
    this.trackSelected.emit(track);
    this.close();
  }

  toggleArtist(artist: SpotifyArtist): void {
    const index = this.selectedArtistsList.findIndex(a => a.id === artist.id);
    
    if (index > -1) {
      // Remove if already selected
      this.selectedArtistsList.splice(index, 1);
    } else if (this.selectedArtistsList.length < this.maxArtists) {
      // Add if not at max
      this.selectedArtistsList.push(artist);
    }
  }

  isArtistSelected(artist: SpotifyArtist): boolean {
    return this.selectedArtistsList.some(a => a.id === artist.id);
  }

  removeSelectedArtist(artist: SpotifyArtist): void {
    const index = this.selectedArtistsList.findIndex(a => a.id === artist.id);
    if (index > -1) {
      this.selectedArtistsList.splice(index, 1);
    }
  }

  confirmArtistSelection(): void {
    this.artistsSelected.emit(this.selectedArtistsList);
    this.close();
  }

  playPreview(track: SpotifyTrack): void {
    if (this.previewTrack?.id === track.id) {
      // Toggle off if same track
      this.previewTrack = null;
      this.previewUrl = null;
    } else {
      this.previewTrack = track;
      const embedUrl = this.spotifyService.getTrackEmbedUrl(track.id);
      this.previewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl);
    }
  }

  formatDuration(ms: number): string {
    return this.spotifyService.formatDuration(ms);
  }

  close(): void {
    this.searchQuery = '';
    this.tracks = [];
    this.artists = [];
    this.previewTrack = null;
    this.previewUrl = null;
    this.closeModal.emit();
  }

  onOverlayClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.close();
    }
  }
}


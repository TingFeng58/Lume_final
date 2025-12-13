import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap, timeout } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
}

export interface LocationDetails {
  latitude: number;
  longitude: number;
  city: string;
  country: string;
  formattedAddress: string;
}

declare var google: any;

// Extend Window interface for Google Maps callbacks
declare global {
  interface Window {
    initGoogleMaps?: () => void;
    googleMapsLoaded?: boolean;
    googleMapsError?: boolean;
  }
}

@Injectable({
  providedIn: 'root'
})
export class LocationService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;
  private googleMapsApiKey = 'AIzaSyCnDcNdXfTU5loroFNsOrVMp-8UD55tVxM';

  /**
   * Get current location using browser's Geolocation API
   * Uses lower accuracy for faster response (city-level is sufficient for dating apps)
   */
  getCurrentLocation(): Observable<LocationCoordinates> {
    return new Observable(observer => {
      if (!navigator.geolocation) {
        observer.error('GPS_NOT_SUPPORTED');
        return;
      }

      // Try with low accuracy first (faster, works better on desktop)
      navigator.geolocation.getCurrentPosition(
        (position) => {
          observer.next({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
          observer.complete();
        },
        (error) => {
          // Return error code for fallback handling
          observer.error(error.code === error.PERMISSION_DENIED ? 'PERMISSION_DENIED' : 'GPS_FAILED');
        },
        {
          enableHighAccuracy: false, // Lower accuracy = faster response
          timeout: 15000, // 15 seconds
          maximumAge: 600000 // Cache for 10 minutes
        }
      );
    });
  }

  /**
   * Get location by IP address (fallback when GPS fails)
   * Uses free ipapi.co service - no API key required
   */
  getLocationByIP(): Observable<LocationDetails> {
    return this.http.get<any>('https://ipapi.co/json/').pipe(
      timeout(10000), // 10 second timeout
      map(response => {
        if (response.latitude && response.longitude) {
          return {
            latitude: response.latitude,
            longitude: response.longitude,
            city: response.city || '',
            country: response.country_name || '',
            formattedAddress: `${response.city || ''}, ${response.country_name || ''}`
          };
        }
        throw new Error('Invalid IP location response');
      }),
      catchError(error => {
        console.error('IP geolocation error:', error);
        return throwError(() => 'Unable to detect location. Please search for your city.');
      })
    );
  }

  /**
   * Smart location detection: tries GPS first, falls back to IP geolocation
   */
  detectLocationWithFallback(): Observable<LocationDetails> {
    return this.getCurrentLocation().pipe(
      switchMap(coords => this.reverseGeocode(coords.latitude, coords.longitude)),
      catchError(gpsError => {
        console.log('GPS failed, trying IP geolocation...', gpsError);
        // Fall back to IP-based geolocation
        return this.getLocationByIP();
      })
    );
  }

  /**
   * Reverse geocode coordinates to get city and country using Google Geocoding API
   */
  reverseGeocode(latitude: number, longitude: number): Observable<LocationDetails> {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${this.googleMapsApiKey}`;
    
    return this.http.get<any>(url).pipe(
      map(response => {
        if (response.status === 'OK' && response.results.length > 0) {
          const result = response.results[0];
          let city = '';
          let country = '';
          
          // Extract city and country from address components
          for (const component of result.address_components) {
            if (component.types.includes('locality')) {
              city = component.long_name;
            } else if (component.types.includes('administrative_area_level_1') && !city) {
              city = component.long_name;
            }
            if (component.types.includes('country')) {
              country = component.long_name;
            }
          }
          
          return {
            latitude,
            longitude,
            city,
            country,
            formattedAddress: result.formatted_address
          };
        }
        throw new Error('Unable to determine location from coordinates');
      }),
      catchError(error => {
        console.error('Reverse geocoding error:', error);
        return throwError(() => 'Failed to get location details');
      })
    );
  }

  /**
   * Get current location with full details (coordinates + city/country)
   */
  getCurrentLocationWithDetails(): Observable<LocationDetails> {
    return this.getCurrentLocation().pipe(
      switchMap(coords => this.reverseGeocode(coords.latitude, coords.longitude))
    );
  }

  /**
   * Calculate distance between two points using Haversine formula
   * @returns Distance in kilometers
   */
  calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return Math.round(distance * 10) / 10; // Round to 1 decimal place
  }

  private toRad(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Format distance for display
   */
  formatDistance(distanceKm: number): string {
    if (distanceKm < 1) {
      return '< 1 km away';
    } else if (distanceKm < 10) {
      return `${distanceKm.toFixed(1)} km away`;
    } else {
      return `${Math.round(distanceKm)} km away`;
    }
  }

  /**
   * Get distance between current user and another user
   * Returns null if either location is not available
   */
  getDistanceBetweenUsers(
    currentUserLat?: number, 
    currentUserLng?: number, 
    otherUserLat?: number, 
    otherUserLng?: number
  ): number | null {
    if (!currentUserLat || !currentUserLng || !otherUserLat || !otherUserLng) {
      return null;
    }
    return this.calculateDistance(currentUserLat, currentUserLng, otherUserLat, otherUserLng);
  }

  /**
   * Initialize Google Places Autocomplete on an input element
   */
  initPlacesAutocomplete(inputElement: HTMLInputElement, callback: (place: any) => void): any {
    // Check if Google Maps is loaded
    if (!this.isGoogleMapsLoaded()) {
      console.error('Google Maps Places library not loaded');
      // Try to load it manually
      this.loadGoogleMapsScript().then(() => {
        if (this.isGoogleMapsLoaded()) {
          this.initializeAutocomplete(inputElement, callback);
        } else {
          console.error('Failed to load Google Maps after retry');
        }
      });
      return null;
    }

    return this.initializeAutocomplete(inputElement, callback);
  }

  private initializeAutocomplete(inputElement: HTMLInputElement, callback: (place: any) => void): any {
    try {
      const autocomplete = new google.maps.places.Autocomplete(inputElement, {
        types: ['(cities)'],
        fields: ['address_components', 'geometry', 'formatted_address', 'name']
      });

      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace();
        if (place.geometry) {
          let city = '';
          let country = '';
          
          for (const component of place.address_components) {
            if (component.types.includes('locality')) {
              city = component.long_name;
            } else if (component.types.includes('administrative_area_level_1') && !city) {
              city = component.long_name;
            }
            if (component.types.includes('country')) {
              country = component.long_name;
            }
          }

          callback({
            latitude: place.geometry.location.lat(),
            longitude: place.geometry.location.lng(),
            city: city || place.name,
            country,
            formattedAddress: place.formatted_address
          });
        }
      });

      return autocomplete;
    } catch (error) {
      console.error('Error initializing Google Places Autocomplete:', error);
      return null;
    }
  }

  /**
   * Load Google Maps script dynamically if not already loaded
   */
  private loadGoogleMapsScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isGoogleMapsLoaded()) {
        resolve();
        return;
      }

      // Check if script is already being loaded
      if (document.querySelector('script[src*="maps.googleapis.com"]')) {
        // Wait for it to load
        const checkInterval = setInterval(() => {
          if (this.isGoogleMapsLoaded()) {
            clearInterval(checkInterval);
            resolve();
          }
        }, 100);

        setTimeout(() => {
          clearInterval(checkInterval);
          if (!this.isGoogleMapsLoaded()) {
            reject(new Error('Google Maps script loading timeout'));
          }
        }, 10000);
        return;
      }

      // Load script dynamically
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${this.googleMapsApiKey}&libraries=places&callback=initGoogleMaps`;
      script.async = true;
      script.defer = true;
      script.onerror = () => reject(new Error('Failed to load Google Maps script'));
      
      window.initGoogleMaps = () => {
        window.googleMapsLoaded = true;
        resolve();
      };

      document.head.appendChild(script);
    });
  }

  /**
   * Geocode a city name to get coordinates (for validation)
   */
  geocodeCity(cityName: string): Observable<LocationDetails> {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(cityName)}&key=${this.googleMapsApiKey}`;
    
    return this.http.get<any>(url).pipe(
      map(response => {
        if (response.status === 'OK' && response.results.length > 0) {
          const result = response.results[0];
          let city = '';
          let country = '';
          
          for (const component of result.address_components) {
            if (component.types.includes('locality')) {
              city = component.long_name;
            } else if (component.types.includes('administrative_area_level_1') && !city) {
              city = component.long_name;
            }
            if (component.types.includes('country')) {
              country = component.long_name;
            }
          }
          
          return {
            latitude: result.geometry.location.lat,
            longitude: result.geometry.location.lng,
            city: city || cityName,
            country,
            formattedAddress: result.formatted_address
          };
        }
        throw new Error('City not found');
      }),
      catchError(error => {
        console.error('Geocoding error:', error);
        return throwError(() => 'Could not find this location. Please select from the suggestions.');
      })
    );
  }

  /**
   * Check if Google Maps API is loaded
   */
  isGoogleMapsLoaded(): boolean {
    try {
      return typeof google !== 'undefined' && 
             google.maps && 
             google.maps.places && 
             typeof google.maps.places.Autocomplete !== 'undefined';
    } catch (error) {
      return false;
    }
  }

  /**
   * Validate city name using Geocoding API (fallback when Places API fails)
   */
  validateAndGeocodeCity(cityName: string): Observable<LocationDetails> {
    return this.geocodeCity(cityName).pipe(
      catchError(error => {
        console.error('City validation failed:', error);
        return throwError(() => 'Could not find this city. Please try a different spelling or select from suggestions.');
      })
    );
  }
}


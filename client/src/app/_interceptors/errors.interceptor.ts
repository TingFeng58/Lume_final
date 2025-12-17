import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { NavigationExtras, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { catchError } from 'rxjs';

// Define the errorsInterceptor function that will intercept HTTP requests
export const errorsInterceptor: HttpInterceptorFn = (req, next) => {

  // Inject the Router service to navigate programmatically
  const router: Router = inject(Router);

  // Inject the ToastrService to show notifications
  const toastr: ToastrService = inject(ToastrService);

  // Pass the request to the next interceptor or the backend and handle any errors
  return next(req).pipe(
    // Catch any errors that occur during the request
    catchError((error: HttpErrorResponse) => {
      if (error) {
        // Check if this is a login error (used in multiple cases)
        const isLoginError = req.url.includes('/account/login');

        // Handle different HTTP status codes
        switch (error.status) {
          case 400:
            // Check if this is a login error with banned status
            if (isLoginError && error.error?.status === 'banned') {
              // Don't show toast here - let login component handle it
              break;
            }

            // Check if this is a photo-related or user update endpoint - don't show errors for these
            const isPhotoEndpoint = req.url.includes('/add-photo') ||
              req.url.includes('/delete-photo') ||
              req.url.includes('/set-main-photo');
            const isUserUpdateEndpoint = req.url.includes('/users') && req.method === 'PUT';
            const isUnsuspendRequest = req.url.includes('/request-unsuspend');

            if (isPhotoEndpoint || isUserUpdateEndpoint || isUnsuspendRequest) {
              // Silently handle these errors - component handles them
              console.warn('Operation error (handled by component):', error);
              break;
            }

            // If the error response has validation errors
            if (error.error?.errors) {
              const modelStateErrors = [];
              // Collect all validation error messages
              for (const key in error.error.errors) {
                if (error.error.errors[key]) {
                  modelStateErrors.push(...error.error.errors[key]);
                }
              }
              // Show a Toastr error notification with the collected messages
              toastr.error(modelStateErrors.join('\n'), 'Validation Errors');
              // Throw the collected validation errors
              throw modelStateErrors.flat();
            } else {
              // If there are no validation errors, show error message from backend or generic message
              // But first check if it's a plain text error that shouldn't be parsed as JSON
              let errorMessage = 'Bad Request';
              if (error.error?.message) {
                errorMessage = error.error.message;
              } else if (typeof error.error === 'string') {
                // Check if it's a plain text error that starts with "Failed to" or "Error"
                const errorText = error.error.trim();
                if (errorText.startsWith('Failed to') ||
                  errorText.startsWith('Error') ||
                  errorText.startsWith('Bad Request') ||
                  errorText.startsWith('This is already')) {
                  errorMessage = errorText;
                } else {
                  // Try to parse as JSON only if it looks like JSON
                  try {
                    const parsed = JSON.parse(errorText);
                    errorMessage = parsed.message || parsed.error || parsed.title || errorMessage;
                  } catch (e) {
                    // Not JSON, use as-is
                    errorMessage = errorText;
                  }
                }
              }
              toastr.error(errorMessage, error.status.toString());
            }
            break;
          case 401:
            // Check if this is a login error - show the actual error message
            if (isLoginError) {
              // For login errors, show the backend's message or a generic one
              const loginErrorMessage = error.error?.message || 'Invalid credentials';
              toastr.error(loginErrorMessage);
            } else {
              // For other 401 errors, show unauthorized message
              toastr.error('Unauthorized', error.status.toString());
            }
            break;
          case 404:
            // Avoid redirecting for domain-specific fetches; let components handle
            const isUserLookup = req.url.includes('/users/') || req.url.includes('/api/users/');
            const isMessageLookup = req.url.includes('/messages');
            const isLikesLookup = req.url.includes('/likes');
            const isBlockReportHide = req.url.includes('/block/') || req.url.includes('/report/') || req.url.includes('/hide/');
            const isMessageThread = req.url.includes('/messages/thread/');
            const isSpotifyApi = req.url.includes('/spotify');
            const isFaceVerification = req.url.includes('/faceverification') || req.url.includes('/face');
            const isAdminSettings = req.url.includes('/admin/settings');
            const isMemberEdit = req.url.includes('/member/edit');

            // For message thread 404s, don't show error - might be new conversation
            if (isMessageThread) {
              // Silently handle - component will show empty state
              break;
            }

            // Silently handle Spotify 404s - track might not exist
            if (isSpotifyApi) {
              console.warn('Spotify API 404 (track not found):', error);
              break;
            }

            if (isUserLookup || isMessageLookup || isLikesLookup || isBlockReportHide || isFaceVerification || isAdminSettings || isMemberEdit) {
              // Show error message but don't redirect - let component handle it
              const errorMessage = error.error?.message || 'Not found';
              toastr.error(errorMessage, '404');
            } else {
              router.navigateByUrl('/not-found');
            }
            break;
          case 500:
            // If there's a server error, pass the error details to the server-error page
            const navigationExtras: NavigationExtras = { state: { error: error.error } };
            router.navigateByUrl('/server-error', navigationExtras);
            break;
          default:
            // For any other errors, check if it's a SignalR, chat-related, sentiment analysis, or member loading error
            const isChatError = req.url.includes('/message') || req.url.includes('/hub');
            const isSentimentError = req.url.includes('/sentiment/') || req.url.includes('/api/sentiment/');
            const isMemberLoadError = req.url.includes('/users') && req.method === 'GET';
            const isExternalApiCall = req.url.includes('ipapi.co') ||
              req.url.includes('maps.googleapis.com') ||
              req.url.includes('googleapis.com');

            if (isExternalApiCall) {
              // Silently handle external API errors - component handles fallback
              console.warn('External API error (handled by component):', error);
            } else if (isMemberLoadError) {
              // Handle member loading errors more gracefully - log but don't show toast
              // Component will handle empty state
              console.error('Error loading members:', error);
              // Don't show toast - let component handle empty state gracefully
            } else if (!isChatError && !isSentimentError) {
              // Only show generic error for non-chat and non-sentiment errors
              toastr.error('Something went wrong.');
            } else if (isSentimentError) {
              // Silently handle sentiment errors - they're optional
              console.warn('Sentiment analysis error (non-critical):', error);
            }
            console.log(error);
            break;
        }
      }
      // Rethrow the error so that it can be handled elsewhere if needed
      throw error;
    })
  );
};

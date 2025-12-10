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
        // Handle different HTTP status codes
        switch (error.status) {
          case 400:
            // If the error response has validation errors
            if (error.error.errors) {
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
              const errorMessage = error.error?.message || (typeof error.error === 'string' ? error.error : 'Bad Request');
              toastr.error(errorMessage, error.status.toString());
            }
            break;
          case 401:
            // Show an Unauthorized error message
            toastr.error('Unauthorized', error.status.toString());
            break;
          case 404:
            // Avoid redirecting for domain-specific fetches; let components handle
            const isUserLookup = req.url.includes('/users/') || req.url.includes('/api/users/');
            const isMessageLookup = req.url.includes('/messages');
            const isLikesLookup = req.url.includes('/likes');
            const isBlockReportHide = req.url.includes('/block/') || req.url.includes('/report/') || req.url.includes('/hide/');
            const isMessageThread = req.url.includes('/messages/thread/');

            // For message thread 404s, don't show error - might be new conversation
            if (isMessageThread) {
              // Silently handle - component will show empty state
              break;
            }

            if (isUserLookup || isMessageLookup || isLikesLookup || isBlockReportHide) {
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
            
            if (isMemberLoadError) {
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

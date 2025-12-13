using API.DTOs;
using API.Entities;
using API.Interfaces;
using AutoMapper;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class UnsuspendRequestRepository : IUnsuspendRequestRepository
    {
        private readonly DataContext _context;
        private readonly IMapper _mapper;

        public UnsuspendRequestRepository(DataContext context, IMapper mapper)
        {
            _context = context;
            _mapper = mapper;
        }

        public async Task<UnsuspendRequest> CreateRequestAsync(int userId, string reason)
        {
            try
            {
                // Ensure the table exists by trying to query it first
                // If this fails, we know there's a database issue
                var existingRequest = await _context.UnsuspendRequests
                    .FirstOrDefaultAsync(ur => ur.UserId == userId && ur.Status == UnsuspendRequestStatus.Pending);

                if (existingRequest != null)
                {
                    // Request already exists and is pending
                    return existingRequest;
                }

                var request = new UnsuspendRequest
                {
                    UserId = userId,
                    Reason = reason ?? string.Empty,
                    RequestedAt = DateTime.UtcNow,
                    Status = UnsuspendRequestStatus.Pending
                };

                // Add and save immediately
                _context.UnsuspendRequests.Add(request);
                
                try
                {
                    var saveResult = await _context.SaveChangesAsync();
                    
                    if (saveResult <= 0)
                    {
                        throw new Exception("No rows were saved. Database might have rejected the insert.");
                    }
                    
                    return request;
                }
                catch (Microsoft.EntityFrameworkCore.DbUpdateException dbEx)
                {
                    // Database-specific error
                    var innerMessage = dbEx.InnerException?.Message ?? dbEx.Message;
                    throw new Exception($"Database error: {innerMessage}", dbEx);
                }
            }
            catch (Microsoft.Data.Sqlite.SqliteException sqliteEx)
            {
                // SQLite-specific error (table might not exist)
                throw new Exception($"SQLite error: {sqliteEx.Message}. The UnsuspendRequests table may not exist. Please restart the API.", sqliteEx);
            }
        }

        public async Task<UnsuspendRequest> GetRequestByIdAsync(int requestId)
        {
            return await _context.UnsuspendRequests
                .Include(ur => ur.User)
                .Include(ur => ur.ReviewedBy)
                .FirstOrDefaultAsync(ur => ur.Id == requestId);
        }

        public async Task<UnsuspendRequest> GetPendingRequestByUserIdAsync(int userId)
        {
            return await _context.UnsuspendRequests
                .Include(ur => ur.User)
                .FirstOrDefaultAsync(ur => ur.UserId == userId && ur.Status == UnsuspendRequestStatus.Pending);
        }

        public async Task<List<UnsuspendRequestDto>> GetPendingRequestsAsync()
        {
            var requests = await _context.UnsuspendRequests
                .Include(ur => ur.User)
                .Include(ur => ur.ReviewedBy)
                .Where(ur => ur.Status == UnsuspendRequestStatus.Pending)
                .OrderByDescending(ur => ur.RequestedAt)
                .ToListAsync();

            return requests.Select(ur => new UnsuspendRequestDto
            {
                Id = ur.Id,
                UserId = ur.UserId,
                Username = ur.User.UserName,
                KnownAs = ur.User.KnownAs,
                Reason = ur.Reason,
                RequestedAt = ur.RequestedAt,
                Status = ur.Status.ToString(),
                ReviewedById = ur.ReviewedById,
                ReviewedByUsername = ur.ReviewedBy?.UserName,
                ReviewedAt = ur.ReviewedAt,
                ReviewNotes = ur.ReviewNotes,
                SuspendedUntil = ur.User.SuspendedUntil,
                SuspensionReason = ur.User.SuspensionReason
            }).ToList();
        }

        public async Task<List<UnsuspendRequestDto>> GetAllRequestsAsync()
        {
            var requests = await _context.UnsuspendRequests
                .Include(ur => ur.User)
                .Include(ur => ur.ReviewedBy)
                .OrderByDescending(ur => ur.RequestedAt)
                .ToListAsync();

            return requests.Select(ur => new UnsuspendRequestDto
            {
                Id = ur.Id,
                UserId = ur.UserId,
                Username = ur.User.UserName,
                KnownAs = ur.User.KnownAs,
                Reason = ur.Reason,
                RequestedAt = ur.RequestedAt,
                Status = ur.Status.ToString(),
                ReviewedById = ur.ReviewedById,
                ReviewedByUsername = ur.ReviewedBy?.UserName,
                ReviewedAt = ur.ReviewedAt,
                ReviewNotes = ur.ReviewNotes,
                SuspendedUntil = ur.User.SuspendedUntil,
                SuspensionReason = ur.User.SuspensionReason
            }).ToList();
        }

        public async Task<bool> ApproveRequestAsync(int requestId, int reviewedById, string reviewNotes)
        {
            var request = await _context.UnsuspendRequests
                .Include(ur => ur.User)
                .FirstOrDefaultAsync(ur => ur.Id == requestId);

            if (request == null || request.Status != UnsuspendRequestStatus.Pending)
                return false;

            // Update request status
            request.Status = UnsuspendRequestStatus.Approved;
            request.ReviewedById = reviewedById;
            request.ReviewedAt = DateTime.UtcNow;
            request.ReviewNotes = reviewNotes;

            // Reactivate user
            request.User.Status = UserStatus.Active;
            request.User.SuspendedUntil = null;
            request.User.SuspensionReason = null;

            return true; // Let UnitOfWork handle saving
        }

        public async Task<bool> RejectRequestAsync(int requestId, int reviewedById, string reviewNotes)
        {
            var request = await _context.UnsuspendRequests
                .FirstOrDefaultAsync(ur => ur.Id == requestId);

            if (request == null || request.Status != UnsuspendRequestStatus.Pending)
                return false;

            request.Status = UnsuspendRequestStatus.Rejected;
            request.ReviewedById = reviewedById;
            request.ReviewedAt = DateTime.UtcNow;
            request.ReviewNotes = reviewNotes;

            return true; // Let UnitOfWork handle saving
        }
    }
}


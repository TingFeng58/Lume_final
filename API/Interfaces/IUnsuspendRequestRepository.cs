using API.DTOs;
using API.Entities;

namespace API.Interfaces
{
    public interface IUnsuspendRequestRepository
    {
        Task<UnsuspendRequest> CreateRequestAsync(int userId, string reason);
        Task<UnsuspendRequest> GetRequestByIdAsync(int requestId);
        Task<UnsuspendRequest> GetPendingRequestByUserIdAsync(int userId);
        Task<List<UnsuspendRequestDto>> GetPendingRequestsAsync();
        Task<List<UnsuspendRequestDto>> GetAllRequestsAsync();
        Task<bool> ApproveRequestAsync(int requestId, int reviewedById, string reviewNotes);
        Task<bool> RejectRequestAsync(int requestId, int reviewedById, string reviewNotes);
    }
}


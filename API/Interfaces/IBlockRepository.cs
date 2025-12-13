using API.Entities;

namespace API.Interfaces
{
    public interface IBlockRepository
    {
        Task<bool> BlockUserAsync(int blockerId, int blockedUserId);
        Task<bool> UnblockUserAsync(int blockerId, int blockedUserId);
        Task<bool> IsBlockedAsync(int userId1, int userId2);
        Task<List<int>> GetBlockedUserIdsAsync(int userId);
        Task<List<int>> GetBlockerUserIdsAsync(int userId);
        Task<bool> HideUserAsync(int userId, int hiddenUserId);
        Task<bool> UnhideUserAsync(int userId, int hiddenUserId);
        Task<bool> IsHiddenAsync(int userId, int hiddenUserId);
        Task<List<int>> GetHiddenUserIdsAsync(int userId);
        Task<List<UserBlock>> GetBlockedUsersAsync(int userId);
    }
}

